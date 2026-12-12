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
  $("answerArea").classList.remove("hidden");
  $("emptyDiscover").classList.add("hidden");
  try{
    const data=await api("/questions/next");
    if(!data.question){
      state.question=null;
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
async function loadMine(){
  $("myQuestions").innerHTML='<div class="loading-line">Loading your questions and answers…</div>';
  try{
    const data=await api("/my/questions");
    if(!data.questions.length){
      $("myQuestions").innerHTML='<div class="answers-empty"><span class="empty-icon">✳</span><h3>Your answers will appear here.</h3><p>When strangers respond to a question you have asked, you can read their anonymous replies here.</p><button class="button button-outline" id="askFirstQuestion">＋ Ask your first question</button></div>';
      $("askFirstQuestion").addEventListener("click",()=>showView("ask"));return;
    }
    $("myQuestions").replaceChildren(...data.questions.map(q=>{
      const button=document.createElement("button");button.className="my-question";button.type="button";
      const left=document.createElement("span");left.className="my-question-copy";
      const text=document.createElement("span");text.className="my-question-text";text.textContent=q.text;
      const meta=document.createElement("span");meta.className="my-question-meta";meta.textContent=q.answer_count+" "+(q.answer_count===1?"answer":"answers");
      left.append(text,meta);
      const arrow=document.createElement("span");arrow.className="my-question-arrow";arrow.textContent="→";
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
      $("answerList").innerHTML='<div class="answers-empty compact"><span class="empty-icon">✳</span><h3>No answers just yet</h3><p>Your question is waiting for a stranger. Check back soon.</p></div>';return;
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
