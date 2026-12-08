import {esc,icon} from '../preview/ui.js';

export const askLauncher=()=>'<button type="button" class="ask-launch" data-do="ask-ai" aria-haspopup="dialog" aria-controls="ask-panel" aria-keyshortcuts="Alt+Shift+A">'+icon('spark',16)+' Ask AI</button>';
const localPages=new Set(['today','classes','assessments','study','weak','boxes','class','assessment','teach']);
const studyMethods=new Set(['learn','flashcard','quiz_written','quiz_choice','feynman','blurting','weak']);
const academic=new Set(['add_term','edit_term','practice_question','plan','link_assessment','move_term','link_material']);
function richText(text){
  return String(text).split(/\n+/).map(line=>'<p>'+esc(line).replace(/\*\*([^*\n]{1,240})\*\*/g,'<strong>$1</strong>').replace(/^[-*] /,'• ')+'</p>').join('');
}
const actionLabel={add_term:'Add term',edit_term:'Save explanation',practice_question:'Add practice question',plan:'Confirm plan',link_assessment:'Connect unit to assessment',link_material:'Connect source and unit',move_term:'Move term',study:'Start practice',navigate:'Open page'};

export function createDeskAssistant({current,request,confirm,launch,undo}){
  const panel=document.createElement('dialog');panel.id='ask-panel';panel.setAttribute('aria-labelledby','ask-title');
  panel.innerHTML='<header><span class="ask-emblem">'+icon('spark',22)+'</span><div><h2 id="ask-title">Ask AI</h2><small data-unit></small></div><button type="button" class="icon-button ask-expand" aria-label="Expand panel" aria-pressed="false">↔</button><button class="icon-button" type="button" data-close aria-label="Close assistant">'+icon('close',18)+'</button></header><label class="ask-size" hidden>Panel width <input type="range" min="320" max="560" step="20" value="440"></label><div class="ask-scroll"><div data-thread role="log" aria-live="polite"></div><div data-prompts></div><p role="status" data-status></p></div><form><label class="sr" for="ask-message">Message to Ask AI</label><textarea id="ask-message" rows="2" maxlength="1000" placeholder="Ask about this unit…"></textarea><button class="send" aria-label="Send message">'+icon('send',17)+'</button></form>';
  document.body.append(panel);
  const thread=panel.querySelector('[data-thread]'),status=panel.querySelector('[data-status]'),input=panel.querySelector('textarea');
  let scopeKey='',version=0,turns=[],busy=false,opener,retry=null;
  const alive=v=>panel.open&&v===version;
  const key=()=>JSON.stringify(current()?.scope||{});
  function lock(value){busy=value;input.disabled=false;panel.querySelector('.send').disabled=value;for(const b of thread.querySelectorAll('button'))b.disabled=value;}
  function show(){
    thread.innerHTML=turns.map(({id,proposal:p,result})=>{
      const a=p.action;
      const details=a?(a.kind==='plan'?[a.course,a.unit,a.assessment,a.date]:[a.unit,a.term,a.before?'Previous answer: '+a.before:'',a.answer,a.destination,a.material,a.assessment,a.method,a.page]).filter(Boolean):[];
      const action=a&&actionLabel[a.kind]?'<div class="ask-proposal">'+details.map(v=>'<p>'+esc(v)+'</p>').join('')+(result?'<span>Saved</span>'+(['add_term','edit_term','practice_question','move_term'].includes(a.kind)&&!result.undone?' <button type="button" class="button subtle" data-undo="'+esc(id)+'">Undo</button>':result.undone?' · Undone':''):'<button class="button primary" type="button" data-apply="'+esc(id)+'">'+esc(actionLabel[a.kind])+'</button>')+'</div>':'';
      return (p.student_message?'<section><strong>You</strong><p>'+esc(p.student_message)+'</p></section>':'')+'<section><strong>Ask AI</strong>'+richText(p.message)+action+'</section>';
    }).join('');
    const scroll=panel.querySelector('.ask-scroll');scroll.scrollTop=scroll.scrollHeight;
  }
  function switching(){
    if(!panel.open)return;
    version++;scopeKey='';turns=[];retry=null;thread.replaceChildren();input.value='';lock(true);
    panel.querySelector('[data-prompts]').replaceChildren();panel.querySelector('[data-unit]').textContent='';
    status.textContent='Opening your study context…';
  }
  function update(){if(panel.open&&key()!==scopeKey)void load(false);}
  async function send(message,proactive=false){
    const c=current();if(!c||busy||key()!==scopeKey)return;
    const v=version;const id=retry?.message===message&&retry?.scope===scopeKey?retry.id:crypto.randomUUID();
    retry={message,scope:scopeKey,id};lock(true);
    thread.querySelector('[data-pending]')?.remove();
    if(message){const pending=document.createElement('section');pending.dataset.pending='';pending.innerHTML='<strong>You</strong><p>'+esc(message)+'</p>';thread.append(pending);pending.scrollIntoView({block:'nearest'});}
    status.textContent=proactive?'Preparing a question from your study material…':'Thinking about your question…';
    try{
      const out=await request(c,'assistant_turn',message,id,proactive);
      if(!alive(v)||key()!==scopeKey)return;
      if(out.history)turns=out.history;
      else if(out.proposal?.type==='desk_assistant')turns=[...turns.filter(t=>t.id!==out.id),out];
      else throw Error('This turn is still pending. Try again in a moment.');
      if(input.value.trim()===message)input.value='';
      retry=null;status.textContent='';show();
    }catch(e){if(alive(v))status.textContent=e.message;}finally{if(alive(v))lock(false);}
  }
  async function open(){
    if(panel.open){close();return;}
    if(!current())return;
    opener=document.activeElement;
    if(matchMedia('(max-width: 860px)').matches)panel.showModal();else panel.show();
    document.body.classList.add('with-ask');input.focus({preventScroll:true});await load(true);
  }
  async function load(proactive){
    const c=current();if(!c){close();return;}
    scopeKey=key();const v=++version;turns=[];retry=null;input.value='';show();
    panel.querySelector('[data-unit]').textContent=c.label||'Study desk';
    const suggestions=c.scope.item?['Give me a hint','Try a similar example']:c.scope.unit?['Ask me a question','Practice a weak point']:[];
    panel.querySelector('[data-prompts]').innerHTML=suggestions.map(t=>'<button type="button" class="button secondary" data-suggest>'+esc(t)+'</button>').join('');
    lock(true);status.textContent='Opening your conversation…';
    try{
      const out=await request(c,'assistant_history','',crypto.randomUUID(),false);if(!alive(v)||key()!==scopeKey)return;
      turns=out.history||[];show();status.textContent='';lock(false);
      if(proactive&&!turns.length&&(c.scope.unit||c.scope.item))await send('',true);
      else if(!turns.length)status.textContent='What would you like to study or organize?';
    }catch(e){if(alive(v)){lock(false);status.textContent=e.message;}}
  }
  function close(){version++;if(panel.open)panel.close();busy=false;turns=[];retry=null;thread.replaceChildren();input.value='';document.body.classList.remove('with-ask','wide-ask');panel.classList.remove('expanded');panel.querySelector('.ask-size').hidden=true;panel.querySelector('.ask-expand').setAttribute('aria-pressed','false');panel.querySelector('.ask-expand').setAttribute('aria-label','Expand panel');}
  panel.addEventListener('close',()=>{document.body.classList.remove('with-ask');if(opener?.isConnected)opener.focus({preventScroll:true});});
  panel.addEventListener('click',async e=>{
    if(e.target.closest('[data-close]')){close();return;}
    const suggestion=e.target.closest('[data-suggest]');
    if(suggestion){if(!busy)await send(suggestion.textContent);return;}
    const expand=e.target.closest('.ask-expand');
    if(expand){const wide=panel.classList.toggle('expanded');document.body.classList.toggle('wide-ask',wide);panel.querySelector('.ask-size').hidden=!wide;document.body.style.setProperty('--ask-wide',panel.querySelector('[type=range]').value+'px');expand.setAttribute('aria-pressed',String(wide));expand.setAttribute('aria-label',wide?'Narrow panel':'Expand panel');return;}
    const button=e.target.closest('[data-apply],[data-undo]');if(!button||busy)return;
    const turn=turns.find(t=>t.id===(button.dataset.apply||button.dataset.undo)),a=turn?.proposal.action,c=current(),v=version;
    if(!c||!a||key()!==scopeKey)return;
    if(button.dataset.undo&&['add_term','practice_question'].includes(a.kind)&&button.dataset.checked!=='yes'){
      button.dataset.checked='yes';button.textContent='Confirm archive';status.textContent='Archive the term this action added? Its study history will be kept.';return;
    }
    if(a.kind==='navigate'&&localPages.has(a.page)){
      location.hash=a.page+(a.page==='class'?'/'+a.class_id+(a.unit_id?'/'+a.unit_id:''):a.page==='assessment'?'/'+a.assessment_id:'');return;
    }
    try{
      lock(true);status.textContent='Applying your choice…';
      if(a.kind==='study'&&studyMethods.has(a.method)){await launch(c,a);return;}
      if(!academic.has(a.kind))throw Error('This action is unavailable.');
      turn.result=await (button.dataset.undo?undo:confirm)(c,turn.id);
      if(alive(v)){status.textContent=turn.result.undone?'Change undone.':'Saved in your workspace.';show();}
    }catch(err){if(alive(v))status.textContent=err.message;}finally{if(alive(v))lock(false);}
  });
  panel.querySelector('[type=range]').addEventListener('input',e=>document.body.style.setProperty('--ask-wide',e.target.value+'px'));
  panel.querySelector('form').addEventListener('submit',e=>{e.preventDefault();const message=input.value.trim();if(message)send(message);});
  input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();panel.querySelector('form').requestSubmit();}});
  return {open,close,update,switching};
}
