const COOKIE = "aas_session";
const DAY = 86400;
const MAX_BODY = 8192;
const DISCOVERY_CACHE_TTL_MS = 5000;
const discoveryCache = new Map();
const discoveryInflight = new Map();
let lastCleanupAt = 0;

function invalidateDiscovery(id){
  discoveryCache.delete(id);
}
async function discoverQuestion(env,id){
  const now=Date.now();
  const cached=discoveryCache.get(id);
  if(cached && cached.expiresAt>now) return cached.question;
  if(cached) discoveryCache.delete(id);
  if(discoveryInflight.has(id)) return discoveryInflight.get(id);
  const pending=(async()=>{
    const pivot=uuid();
    const query=(operator)=>env.DB.prepare(`SELECT q.id,q.text FROM questions q
      WHERE q.status='active' AND q.owner_id<>?
      AND NOT EXISTS(SELECT 1 FROM answers a WHERE a.question_id=q.id AND a.answerer_id=?)
      AND NOT EXISTS(SELECT 1 FROM skips sk WHERE sk.question_id=q.id AND sk.participant_id=?)
      AND q.id ${operator} ?
      ORDER BY q.id LIMIT 1`).bind(id,id,id,pivot);
    // Keep the indexed fast path and only scan the wrap-around range if needed.
    return await query(">=").first() || await query("<").first() || null;
  })();
  discoveryInflight.set(id,pending);
  try{
    const question=await pending;
    const expiresAt=Date.now()+DISCOVERY_CACHE_TTL_MS;
    if(discoveryCache.size>=1000){
      for(const [key,value] of discoveryCache){
        if(value.expiresAt<=Date.now()) discoveryCache.delete(key);
      }
      while(discoveryCache.size>=1500) discoveryCache.delete(discoveryCache.keys().next().value);
    }
    discoveryCache.set(id,{question,expiresAt});
    return question;
  }finally{
    if(discoveryInflight.get(id)===pending) discoveryInflight.delete(id);
  }
}

function json(data, status=200, headers={}) {
  return new Response(JSON.stringify(data), {status, headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store",...headers}});
}
function uuid(){return crypto.randomUUID();}
function b64(bytes){return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");}
async function hmac(value, secret){
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign","verify"]);
  return b64(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(value)));
}
async function signedSessionCookie(id,ageVerified,secret){
  const payload=ageVerified?id+"~adult-v1":id;
  return COOKIE+"="+encodeURIComponent(payload+"."+await hmac(payload,secret))+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age="+(DAY*365);
}
async function sessionId(request, env){
  const cookie=request.headers.get("Cookie")||"";
  const match=cookie.match(new RegExp("(?:^|;\\s*)"+COOKIE+"=([^;]+)"));
  if(match && env.SESSION_SECRET){
    const token=decodeURIComponent(match[1]);
    const separator=token.lastIndexOf(".");
    const payload=token.slice(0,separator), sig=token.slice(separator+1);
    const id=payload.split("~",1)[0];
    if(id && sig && await hmac(payload,env.SESSION_SECRET)===sig){
      return {id,fresh:false,ageVerified:payload===id+"~adult-v1"};
    }
  }
  const id=uuid();
  if(!env.SESSION_SECRET) throw new Error("SESSION_SECRET is not configured.");
  return {id,fresh:true,ageVerified:false,cookie:await signedSessionCookie(id,false,env.SESSION_SECRET)};
}
async function participant(request,env){
  const session=await sessionId(request,env);
  if(session.fresh){
    await env.DB.prepare("INSERT OR IGNORE INTO participants (id, created_at) VALUES (?, datetime('now'))").bind(session.id).run();
  }
  return session;
}
async function body(request){
  const raw=await request.text();
  if(new TextEncoder().encode(raw).byteLength>MAX_BODY) throw new Error("Request is too large.");
  try{return JSON.parse(raw) || {};}catch{return {};}
}
function checkOrigin(request){
  const origin=request.headers.get("Origin");
  if(origin && new URL(origin).host!==new URL(request.url).host) return false;
  return true;
}
async function rateLimit(env, id, action, limit, windowSeconds=3600){
  const now=Math.floor(Date.now()/1000), bucket=Math.floor(now/windowSeconds);
  const key=id+":"+action+":"+bucket;
  const row=await env.DB.prepare("INSERT INTO rate_limits (rate_key,hits,expires_at) VALUES (?,1,?) ON CONFLICT(rate_key) DO UPDATE SET hits=hits+1 RETURNING hits").bind(key,(bucket+1)*windowSeconds).first();
  return !!row && row.hits<=limit;
}
async function turnstile(request,env){
  if(!env.TURNSTILE_SECRET) return true;
  const data=await body(request);
  if(!data.turnstileToken) return false;
  const verify=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({secret:env.TURNSTILE_SECRET,response:data.turnstileToken})});
  const result=await verify.json(); return result.success===true;
}
function withCookie(response,session){
  if(!session.cookie)return response;
  const headers=new Headers(response.headers);headers.append("Set-Cookie",session.cookie);
  return new Response(response.body,{status:response.status,headers});
}
async function handleApi(request,env){
  if(!env.DB) return json({error:"Database is not configured yet."},503);
  if(!checkOrigin(request)) return json({error:"Request origin not allowed."},403);
  const url=new URL(request.url), path=url.pathname, method=request.method;
  try{
    if(path==="/api/session" && method==="GET"){
      const s=await participant(request,env);
      if(!s.ageVerified){
        const row=await env.DB.prepare("SELECT age_verified_at FROM participants WHERE id=?").bind(s.id).first();
        s.ageVerified=!!row?.age_verified_at;
        if(s.ageVerified) s.cookie=await signedSessionCookie(s.id,true,env.SESSION_SECRET);
      }
      return withCookie(json({ok:true,anonymous:true,ageVerified:s.ageVerified}),s);
    }
    const s=await participant(request,env), id=s.id;
    if(path==="/api/age-verification" && method==="POST"){
      const data=await body(request);
      if(data.confirmed!==true) return json({error:"You must confirm that you are at least 18."},400);
      await env.DB.prepare("UPDATE participants SET age_verified_at=datetime('now') WHERE id=?").bind(id).run();
      s.ageVerified=true;
      s.cookie=await signedSessionCookie(id,true,env.SESSION_SECRET);
      return withCookie(json({ok:true,ageVerified:true}),s);
    }
    if(!s.ageVerified){
      const age=await env.DB.prepare("SELECT age_verified_at FROM participants WHERE id=?").bind(id).first();
      if(!age?.age_verified_at) return withCookie(json({error:"Please confirm that you are at least 18 to use Ask A Stranger.",code:"AGE_VERIFICATION_REQUIRED"},403),s);
      s.ageVerified=true;
      s.cookie=await signedSessionCookie(id,true,env.SESSION_SECRET);
    }
    if(path==="/api/questions/next" && method==="GET"){
      // A tiny isolate-local cache collapses refresh bursts for the same session.
      // The short TTL keeps the feed fresh; SQL indexes do the heavy lifting.
      const q=await discoverQuestion(env,id);
      return withCookie(json({question:q}),s);
    }
    if(path==="/api/questions" && method==="POST"){
      const data=await body(request), text=String(data.text||"").trim();
      if(text.length<10||text.length>280)return json({error:"Questions must be between 10 and 280 characters."},400);
      if(!await rateLimit(env,id,"ask_short",3,600) || !await rateLimit(env,id,"ask",10))return json({error:"Question limit reached. Please wait before asking again."},429);
      const qid=uuid();await env.DB.prepare("INSERT INTO questions (id,owner_id,text,status,created_at) VALUES (?,?,?,'active',datetime('now'))").bind(qid,id,text).run();
      return withCookie(json({ok:true,id:qid}),s);
    }
    if(path==="/api/questions/skip" && method==="POST"){
      const data=await body(request);if(!data.questionId)return json({error:"Question is required."},400);if(!await rateLimit(env,id,"skip",120))return json({error:"Please slow down before skipping more questions."},429);
      await env.DB.prepare("INSERT OR IGNORE INTO skips (participant_id,question_id,skipped_at) VALUES (?,?,datetime('now'))").bind(id,data.questionId).run();
      invalidateDiscovery(id);
      return withCookie(json({ok:true}),s);
    }
    if(path==="/api/answers" && method==="POST"){
      const data=await body(request), text=String(data.text||"").trim(), qid=String(data.questionId||"");
      if(text.length<2||text.length>1200)return json({error:"Answers must be between 2 and 1,200 characters."},400);
      const q=await env.DB.prepare("SELECT id,owner_id,status FROM questions WHERE id=?").bind(qid).first();
      if(!q||q.status!=="active")return json({error:"That question is no longer available."},404);
      if(q.owner_id===id)return json({error:"You cannot answer your own question."},403);
      if(!await rateLimit(env,id,"answer_short",10,600) || !await rateLimit(env,id,"answer",40))return json({error:"Answer limit reached. Please wait before answering again."},429);
      try{await env.DB.prepare("INSERT INTO answers (id,question_id,answerer_id,text,created_at) VALUES (?,?,?,?,datetime('now'))").bind(uuid(),qid,id,text).run();}
      catch(e){if(String(e).includes("UNIQUE"))return json({error:"You've already answered this question."},409);throw e;}
      invalidateDiscovery(id);
      return withCookie(json({ok:true}),s);
    }
    if(path==="/api/my/questions" && method==="GET"){
      const rows=await env.DB.prepare(`SELECT q.id,q.text,q.created_at,(SELECT COUNT(*) FROM answers a WHERE a.question_id=q.id) AS answer_count
        FROM questions q WHERE q.owner_id=? ORDER BY q.created_at DESC LIMIT 100`).bind(id).all();
      return withCookie(json({questions:rows.results||[]}),s);
    }
    const answerMatch=path.match(/^\/api\/my\/questions\/([a-f0-9-]+)\/answers$/i);
    if(answerMatch && method==="GET"){
      const q=await env.DB.prepare("SELECT id,text FROM questions WHERE id=? AND owner_id=?").bind(answerMatch[1],id).first();
      if(!q)return json({error:"Question not found."},404);
      const rows=await env.DB.prepare("SELECT text,created_at FROM answers WHERE question_id=? ORDER BY created_at DESC LIMIT 200").bind(q.id).all();
      return withCookie(json({answers:rows.results||[]}),s);
    }
    if(path==="/api/reports" && method==="POST"){
      const data=await body(request), kind=data.kind==="answer"?"answer":"question", target=String(data.targetId||""), reason=String(data.reason||"other").slice(0,40);
      if(!target)return json({error:"Content to report is required."},400);if(!await rateLimit(env,id,"report",10))return json({error:"Report limit reached. Please try again later."},429);
      await env.DB.prepare("INSERT INTO reports (id,reporter_id,target_kind,target_id,reason,created_at) VALUES (?,?,?,?,?,datetime('now'))").bind(uuid(),id,kind,target,reason).run();
      return withCookie(json({ok:true}),s);
    }
    return json({error:"Not found."},404);
  }catch(error){
    if(error?.message==="Request is too large.") return json({error:"Request is too large."},413);
    console.error("Ask A Stranger API failure:",error);
    return json({error:"Something went wrong. Please try again."},500);
  }
}
function maybeCleanup(env,ctx){
  const now=Date.now();
  if(!env.DB || now-lastCleanupAt<60*60*1000) return;
  lastCleanupAt=now;
  ctx.waitUntil(Promise.all([
    env.DB.prepare("DELETE FROM rate_limits WHERE expires_at < ?").bind(Math.floor(now/1000)).run()
  ]).catch(()=>{}));
}
export default {
  async fetch(request,env,ctx){
    maybeCleanup(env,ctx);
    const url=new URL(request.url);
    if(url.pathname.startsWith("/api/"))return handleApi(request,env);
    return env.ASSETS.fetch(request);
  }
};
