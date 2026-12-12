const $ = (id) => document.getElementById(id);
const state = { session: null, question: null, viewed: 0, loading: false };
const views = ["discover", "ask", "mine"];
const toast = (message) => { const el=$("toast"); el.textContent=message; el.classList.add("show"); clearTimeout(toast.timer); toast.timer=setTimeout(()=>el.classList.remove("show"),2800); };
async function api(path, options={}) {
  const response = await fetch("/api"+path, {credentials:"same-origin", ...options, headers:{"content-type":"application/json", ...(options.headers||{})}});
  const data = await response.json().catch(()=>({error:"Something went wrong."}));
  if (!response.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}
function showView(name) {
  views.forEach(v=>{ $(v+"View").classList.toggle("active",v===name); document.querySelector('[data-view="'+v+'"]').classList.toggle("active",v===name); });
  if(name==="discover" && !state.question) loadQuestion();
  if(name==="mine") loadMine();
}
document.querySelectorAll(".tab").forEach(btn=>btn.addEventListener("click",()=>showView(btn.dataset.view)));
$("askFromMine").addEventListener("click",()=>showView("ask"));
$("privacyButton").addEventListener("click",()=>$("infoDialog").showModal());
$("reportLink").addEventListener("click",()=>{$("infoDialog").showModal();});
$("ageConfirm").addEventListener("change",e=>{$("ageContinue").disabled=!e.target.checked;});
$("ageContinue").addEventListener("click",async()=>{try{await api("/age-verification",{method:"POST",body:JSON.stringify({confirmed:true})});$("ageDialog").close();await loadQuestion();}catch(e){$("ageError").textContent=e.message;}});
document.querySelectorAll(".close-dialog").forEach(btn=>btn.addEventListener("click",()=>btn.closest("dialog").close()));
$("answerInput").addEventListener("input",e=>$("answerCount").textContent=e.target.value.length+" / 1,200");
$("questionInput").addEventListener("input",e=>$("questionCount").textContent=e.target.value.length+" / 280");
async function loadQuestion() {
  if(state.loading)return; state.loading=true;
  $("questionText").textContent="Finding a question for you…"; $("answerArea").classList.remove("hidden"); $("emptyDiscover").classList.add("hidden");
  try {
    const data=await api("/questions/next");
    state.question=data.question; state.viewed++;
    if(!state.question){ $("answerArea").classList.add("hidden"); $("emptyDiscover").classList.remove("hidden"); $("questionText").textContent=""; $("questionCounter").textContent="No more questions"; }
    else { $("questionText").textContent=state.question.text; $("cardNumber").textContent="NO. "+String(state.viewed).padStart(2,"0"); $("questionCounter").textContent="A question at a time"; $("answerInput").value=""; $("answerCount").textContent="0 / 1,200"; }
  } catch(e){ $("questionText").textContent="We couldn't load a question."; toast(e.message); }
  finally{state.loading=false;}
}
$("skipButton").addEventListener("click",async()=>{if(!state.question)return;try{await api("/questions/skip",{method:"POST",body:JSON.stringify({questionId:state.question.id})});state.question=null;loadQuestion();}catch(e){toast(e.message);}});
$("answerButton").addEventListener("click",async()=>{
  if(!state.question)return; const answer=$("answerInput").value.trim(); if(answer.length<2){toast("Write a little more before sending.");return;}
  $("answerButton").disabled=true;
  try{await api("/answers",{method:"POST",body:JSON.stringify({questionId:state.question.id,text:answer})});toast("Your answer has been sent. Thank you.");state.question=null;loadQuestion();}
  catch(e){toast(e.message);}finally{$("answerButton").disabled=false;}
});
$("refreshButton").addEventListener("click",()=>{state.question=null;loadQuestion();});
$("publishButton").addEventListener("click",async()=>{
  const text=$("questionInput").value.trim(); if(text.length<10){toast("Your question needs at least 10 characters.");return;}
  $("publishButton").disabled=true;
  try{await api("/questions",{method:"POST",body:JSON.stringify({text})});$("questionInput").value="";$("questionCount").textContent="0 / 280";toast("Your question is out there.");showView("mine");}
  catch(e){toast(e.message);}finally{$("publishButton").disabled=false;}
});
async function loadMine(){
  $("myQuestions").innerHTML='<div class="loading-line">Loading your questions…</div>';
  try{
    const data=await api("/my/questions");
    if(!data.questions.length){$("myQuestions").innerHTML='<div class="no-questions">You haven’t asked anything yet.<br><br>Your first question could start a good conversation — without becoming one.</div>';return;}
    $("myQuestions").replaceChildren(...data.questions.map(q=>{
      const button=document.createElement("button");button.className="my-question";button.type="button";
      const left=document.createElement("span");const text=document.createElement("span");text.className="my-question-text";text.textContent=q.text;const meta=document.createElement("span");meta.className="my-question-meta";meta.textContent=q.answer_count+" "+(q.answer_count===1?"answer":"answers");left.append(text,meta);
      const arrow=document.createElement("span");arrow.className="my-question-arrow";arrow.textContent="→";button.append(left,arrow);button.addEventListener("click",()=>openAnswers(q));return button;
    }));
  }catch(e){$("myQuestions").innerHTML='<div class="no-questions">Could not load your questions. Please try again.</div>';toast(e.message);}
}
async function openAnswers(q){
  $("modalQuestion").textContent=q.text;$("answerList").innerHTML='<div class="loading-line">Loading answers…</div>';$("answersDialog").showModal();
  try{const data=await api("/my/questions/"+encodeURIComponent(q.id)+"/answers");$("answerList").replaceChildren();
    if(!data.answers.length){$("answerList").innerHTML='<div class="no-questions">No answers yet. Your question is waiting for a stranger.</div>';return;}
    data.answers.forEach(a=>{const item=document.createElement("div");item.className="answer-item";item.textContent=a.text;const small=document.createElement("small");small.textContent="ANONYMOUS ANSWER";item.append(small);$("answerList").append(item);});
  }catch(e){$("answerList").textContent=e.message;}
}
(async()=>{try{state.session=await api("/session");if(!state.session.ageVerified){$("ageDialog").showModal();return;}await loadQuestion();}catch(e){$("questionText").textContent="The app is not connected yet.";toast(e.message);}})();