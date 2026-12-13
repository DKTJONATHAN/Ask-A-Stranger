const $ = (id) => document.getElementById(id);
const state = { session:null, question:null, history:[], loading:false };
const views = ["discover", "ask", "mine"];
const toast = (message) => { const el=$("toast"); el.textContent=message; el.classList.add("show"); clearTimeout(toast.timer); toast.timer=setTimeout(()=>el.classList.remove("show"),2800); };
async function api(path, options={}) {
  const response=await fetch("/api"+path,{credentials:"same-origin",...options,headers:{"content-type":"application/json",...(options.headers||{})}});
  const data=await response.json().catch(()=>({error:"Something went wrong."}));
  if(!response.ok)throw new Error(data.error||"Something went wrong.");
  return data;
}
function showView(name){
  views.forEach(v=>{$(v+"View").classList.toggle("active",v===name);document.querySelector('[data-view="'+v+'"]').classList.toggle("active",v===name);});
  if(name==="discover"&&!state.question)loadQuestion();
  if(name==="mine")loadMine();
}
document.querySelectorAll(".tab").forEach(btn=>btn.addEventListener("click",()=>showView(btn.dataset.view)));
$("askFromMine").addEventListener("click",()=>showView("ask"));
$("privacyButton").addEventListener("click",()=>$("infoDialog").showModal());

$("ageConfirm").addEventListener("change",e=>{$("ageContinue").disabled=!e.target.checked;});
$("ageContinue").addEventListener("click",async()=>{try{await api("/age-verification",{method:"POST",body:JSON.stringify({confirmed:true})});$("ageDialog").close();await loadQuestion();}catch(e){$("ageError").textContent=e.message;}});
document.querySelectorAll(".close-dialog").forEach(btn=>btn.addEventListener("click",()=>btn.closest("dialog").close()));
$("answerInput").addEventListener("input",e=>$("answerCount").textContent=e.target.value.length+" / 1,200");
$("questionInput").addEventListener("input",e=>$("questionCount").textContent=e.target.value.length+" / 280");
function renderQuestion(q){
  state.question=q;
  $("shareQuestionButton").disabled=false;
  $("questionText").textContent=q.text;
  $("questionCounter").textContent="A question at a time";
  $("answerArea").classList.remove("hidden");
  $("emptyDiscover").classList.add("hidden");
  $("answerInput").value="";
  $("answerCount").textContent="0 / 1,200";
  $("previousButton").disabled=state.history.length===0;
  $("emptyPreviousButton").hidden=true;
}
async function loadQuestion(){
  if(state.loading)return;
  state.loading=true;
  $("questionText").textContent="Finding a question for you…";
  $("shareQuestionButton").disabled=true;
  $("answerArea").classList.remove("hidden");
  $("emptyDiscover").classList.add("hidden");
  try{
    const data=await api("/questions/next");
    if(!data.question){
      state.question=null;
      $("shareQuestionButton").disabled=true;
      $("answerArea").classList.add("hidden");
      $("emptyDiscover").classList.remove("hidden");
      $("questionText").textContent="";
      $("questionCounter").textContent="No more questions";
      $("previousButton").disabled=state.history.length===0;
      $("emptyPreviousButton").hidden=state.history.length===0;
    }else renderQuestion(data.question);
  }catch(e){$("questionText").textContent="We couldn't load a question.";toast(e.message);}
  finally{state.loading=false;}
}
$("skipButton").addEventListener("click",async()=>{
  if(!state.question||state.loading)return;
  const current=state.question;
  $("skipButton").disabled=true;
  try{
    await api("/questions/skip",{method:"POST",body:JSON.stringify({questionId:current.id})});
    state.history.push(current);
    state.question=null;
    await loadQuestion();
  }catch(e){toast(e.message);}
  finally{$("skipButton").disabled=false;}
});
$("previousButton").addEventListener("click",()=>{
  if(!state.history.length||state.loading)return;
  renderQuestion(state.history.pop());
});
$("emptyPreviousButton").addEventListener("click",()=>{
  if(!state.history.length||state.loading)return;
  $("emptyDiscover").classList.add("hidden");
  $("answerArea").classList.remove("hidden");
  renderQuestion(state.history.pop());
});
$("answerButton").addEventListener("click",async()=>{
  if(!state.question)return;
  const answer=$("answerInput").value.trim();
  if(answer.length<2){toast("Write a little more before sending.");return;}
  $("answerButton").disabled=true;
  try{await api("/answers",{method:"POST",body:JSON.stringify({questionId:state.question.id,text:answer})});toast("Your answer has been sent. Thank you.");state.question=null;await loadQuestion();}
  catch(e){toast(e.message);}
  finally{$("answerButton").disabled=false;}
});
$("refreshButton").addEventListener("click",()=>{state.question=null;loadQuestion();});
$("publishButton").addEventListener("click",async()=>{
  const text=$("questionInput").value.trim();
  if(text.length<10){toast("Your question needs at least 10 characters.");return;}
  $("publishButton").disabled=true;
  try{await api("/questions",{method:"POST",body:JSON.stringify({text})});$("questionInput").value="";$("questionCount").textContent="0 / 280";toast("Your question is out there.");showView("mine");}
  catch(e){toast(e.message);}
  finally{$("publishButton").disabled=false;}
});

let shareBlobPromise=null;
function buildQuestionImage(question){
  const canvas=document.createElement("canvas");
  canvas.width=1080;canvas.height=1350;
  const ctx=canvas.getContext("2d");
  ctx.fillStyle="#f6f5f1";ctx.fillRect(0,0,1080,1350);
  ctx.fillStyle="#426c59";ctx.fillRect(86,88,5,38);
  ctx.fillStyle="#20231f";ctx.font="700 38px Inter, Arial, sans-serif";ctx.fillText("ask a stranger.",110,120);
  ctx.fillStyle="#426c59";ctx.font="700 19px Inter, Arial, sans-serif";ctx.letterSpacing="4px";ctx.fillText("A QUESTION FROM A STRANGER",90,260);
  ctx.fillStyle="#e7e5dc";ctx.fillRect(90,300,900,2);
  ctx.fillStyle="#fffefa";ctx.strokeStyle="#e7e5dc";ctx.lineWidth=2;
  ctx.beginPath();ctx.roundRect(72,360,936,650,18);ctx.fill();ctx.stroke();
  ctx.strokeStyle="#e9eee8";ctx.lineWidth=2;
  for(let y=480;y<940;y+=66){ctx.beginPath();ctx.moveTo(125,y);ctx.lineTo(955,y);ctx.stroke();}
  ctx.fillStyle="#426c59";ctx.fillRect(150,420,3,510);
  ctx.fillStyle="#20231f";ctx.font="48px Georgia, 'Times New Roman', serif";
  const words=question.trim().split(/\s+/);let line="",lines=[];
  const maxWidth=740;
  for(const word of words){const test=line?line+" "+word:word;if(ctx.measureText(test).width>maxWidth&&line){lines.push(line);line=word;}else line=test;}
  if(line)lines.push(line);
  const visible=lines.slice(0,8);
  const lineHeight=62;const startY=590-(visible.length*lineHeight)/2+lineHeight/2;
  visible.forEach((value,i)=>ctx.fillText(value,190,startY+i*lineHeight));
  if(lines.length>8){ctx.font="italic 26px Georgia, serif";ctx.fillStyle="#777b73";ctx.fillText("…",190,startY+8*lineHeight);}
  ctx.fillStyle="#777b73";ctx.font="24px Inter, Arial, sans-serif";ctx.letterSpacing="1px";
  ctx.fillText("NO NAMES. NO PROFILES. JUST HUMAN PERSPECTIVES.",90,1110);
  ctx.fillStyle="#426c59";ctx.font="600 26px Inter, Arial, sans-serif";ctx.fillText("ask-a-stranger.pages.dev",90,1240);
  ctx.fillStyle="#e9b99f";ctx.beginPath();ctx.arc(962,1230,14,0,Math.PI*2);ctx.fill();
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("Could not create the share image.")),"image/png"));
}
async function getQuestionImage(){
  if(!state.question)throw new Error("There isn't a question to share.");
  if(!shareBlobPromise)shareBlobPromise=buildQuestionImage(state.question.text);
  try{return await shareBlobPromise;}catch(e){shareBlobPromise=null;throw e;}
}
async function saveQuestionImage(){
  const blob=await getQuestionImage();
  const url=URL.createObjectURL(blob);
  const link=document.createElement("a");link.href=url;link.download="ask-a-stranger-question.png";document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
  return blob;
}
$("supportButton").addEventListener("click",()=>$("supportDialog").showModal());
document.querySelectorAll("[data-open-support]").forEach(button=>button.addEventListener("click",()=>$("supportDialog").showModal()));
document.querySelectorAll("[data-copy-donation]").forEach(button=>button.addEventListener("click",async()=>{
  const value=button.dataset.copyDonation;
  try{
    if(navigator.clipboard&&window.isSecureContext) await navigator.clipboard.writeText(value);
    else{
      const field=document.createElement("textarea");field.value=value;field.setAttribute("readonly","");field.style.position="fixed";field.style.opacity="0";document.body.append(field);field.select();
      const copied=document.execCommand("copy");field.remove();if(!copied)throw new Error("Copy is unavailable in this browser.");
    }
    toast("Copied to clipboard.");
  }catch(e){toast("Copy failed. Press and hold the address to copy it.");}
}));
$("shareQuestionButton").addEventListener("click",()=>{
  if(!state.question)return;
  shareBlobPromise=null;
  $("shareDialog").showModal();
});
$("downloadShareButton").addEventListener("click",async()=>{
  const button=$("downloadShareButton");button.disabled=true;
  try{await saveQuestionImage();toast("Question image saved.");}
  catch(e){toast(e.message);}
  finally{button.disabled=false;}
});
$("nativeShareButton").addEventListener("click",async()=>{
  const button=$("nativeShareButton");button.disabled=true;
  try{
    const blob=await getQuestionImage();
    const file=new File([blob],"ask-a-stranger-question.png",{type:"image/png"});
    if(navigator.share&&navigator.canShare&&navigator.canShare({files:[file]})){
      await navigator.share({files:[file],title:"A question from Ask A Stranger",text:"What do you think?"});
    }else{
      await saveQuestionImage();
      $("shareNote").textContent="Your image has been saved. Open your preferred social app and attach it to your post.";
      toast("Image saved. Choose a social app to post it.");
    }
  }catch(e){if(e.name!=="AbortError")toast(e.message||"Sharing isn't available in this browser.");}
  finally{button.disabled=false;}
});
document.querySelectorAll("[data-share-platform]").forEach(button=>button.addEventListener("click",async()=>{
  const platform=button.dataset.sharePlatform;
  button.disabled=true;
  const popup=(platform==="instagram"||platform==="x"||platform==="facebook"||platform==="reddit")?window.open("about:blank","_blank"):null;
  try{
    if(platform==="instagram"){
      const blob=await getQuestionImage();
      const file=new File([blob],"ask-a-stranger-question.png",{type:"image/png"});
      if(navigator.share&&navigator.canShare&&navigator.canShare({files:[file]})){
        await navigator.share({files:[file],title:"Ask A Stranger",text:"What do you think?"});
      }else{
        await saveQuestionImage();
        $("shareNote").textContent="Your image is saved. Open Instagram, create a post or story, and select the saved image.";
        if(popup)popup.location.href="https://www.instagram.com/";
      }
      return;
    }
    await saveQuestionImage();
    const text=encodeURIComponent(state.question.text+" — Ask A Stranger");
    const url=encodeURIComponent("https://ask-a-stranger.pages.dev/");
    const targets={
      x:"https://twitter.com/intent/tweet?text="+text+"&url="+url,
      facebook:"https://www.facebook.com/sharer/sharer.php?u="+url,
      reddit:"https://www.reddit.com/submit?url="+url+"&title="+text
    };
    if(popup)popup.location.href=targets[platform];
    $("shareNote").textContent="The image has been saved. Attach ask-a-stranger-question.png to your "+(platform==="x"?"X":platform==="facebook"?"Facebook":"Reddit")+" post.";
    toast("Image saved. Attach it to your post.");
  }catch(e){if(popup)popup.close();if(e.name!=="AbortError")toast(e.message||"Could not prepare your share.");}
  finally{button.disabled=false;}
}));

async function loadMine(){
  $("myQuestions").innerHTML='<div class="loading-line">Loading your questions and answers…</div>';
  try{
    const data=await api("/my/questions");
    if(!data.questions.length){
      $("myQuestions").innerHTML='<div class="answers-empty"><span class="empty-icon"><svg class="ui-icon" aria-hidden="true"><use href="/assets/icons.svg#sparkle"></use></svg></span><h3>Your answers will appear here.</h3><p>When strangers respond to a question you have asked, you can read their anonymous replies here.</p><button class="button button-outline" id="askFirstQuestion"><svg class="ui-icon" aria-hidden="true"><use href="/assets/icons.svg#plus"></use></svg> Ask your first question</button></div>';
      $("askFirstQuestion").addEventListener("click",()=>showView("ask"));return;
    }
    $("myQuestions").replaceChildren(...data.questions.map(q=>{
      const button=document.createElement("button");button.className="my-question";button.type="button";
      const left=document.createElement("span");left.className="my-question-copy";
      const text=document.createElement("span");text.className="my-question-text";text.textContent=q.text;
      const meta=document.createElement("span");meta.className="my-question-meta";meta.textContent=q.answer_count+" "+(q.answer_count===1?"answer":"answers");
      left.append(text,meta);
      const arrow=document.createElement("span");arrow.className="my-question-arrow";arrow.innerHTML='<svg class="ui-icon" aria-hidden="true"><use href="/assets/icons.svg#arrow-right"></use></svg>';
      button.append(left,arrow);button.addEventListener("click",()=>openAnswers(q));return button;
    }));
  }catch(e){$("myQuestions").innerHTML='<div class="no-questions">Could not load your questions. Please try again.</div>';toast(e.message);}
}
async function openAnswers(q){
  $("modalQuestion").textContent=q.text;
  $("answerList").innerHTML='<div class="loading-line">Gathering anonymous answers…</div>';
  $("answersDialog").showModal();
  try{
    const data=await api("/my/questions/"+encodeURIComponent(q.id)+"/answers");
    $("answerList").replaceChildren();
    if(!data.answers.length){
      $("answerList").innerHTML='<div class="answers-empty compact"><span class="empty-icon"><svg class="ui-icon" aria-hidden="true"><use href="/assets/icons.svg#sparkle"></use></svg></span><h3>No answers just yet</h3><p>Your question is waiting for a stranger. Check back soon.</p></div>';return;
    }
    const heading=document.createElement("p");heading.className="answers-count";heading.textContent=data.answers.length+" anonymous "+(data.answers.length===1?"response":"responses");$("answerList").append(heading);
    data.answers.forEach(a=>{
      const item=document.createElement("article");item.className="answer-item";
      const label=document.createElement("span");label.className="answer-label";label.textContent="ANONYMOUS RESPONSE";
      const content=document.createElement("p");content.textContent=a.text;
      item.append(label,content);$("answerList").append(item);
    });
  }catch(e){$("answerList").textContent=e.message;}
}
(async()=>{try{state.session=await api("/session");if(!state.session.ageVerified){$("ageDialog").showModal();return;}await loadQuestion();}catch(e){$("questionText").textContent="The app is not connected yet.";toast(e.message);}})();
