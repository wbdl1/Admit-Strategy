import {askButton} from './context-help.js';
import {esc,icon,btn,art,attrs,tag,bar,empty,route} from './ui.js';
import {evaluate,recallFeedback} from './demo-service.js';

export function createPractice(service,draw,navigate){
 const runs=new Map();let current;
 const course=()=>service.classes.find(c=>c.id===current?.session.class_id);
 const cards=()=>current.items.map(i=>service.cards.find(c=>c.id===i.review_card_id));
 const unitName=()=>service.units.find(u=>u.id===cards()[0]?.unit_id)?.name||course()?.unit||'';
 function start(method,cid,ids){
  const c=service.classes.find(c=>c.id===cid)||service.classes[0];if(!c)return;
  const data=service.start({p_method:method,p_class_id:c.id,p_card_ids:ids});Object.assign(data,{method,feedback:null,choice:null,text:'',flipped:false,correcting:false,turn:0,transcript:'',dialogue:[],voice:false,modelPin:0,covered:[]});
  current=data;runs.set(method,current);navigate(method);
 }
 function reset(){runs.clear();current=null;}
 function active(method){current=runs.get(method);if(!current&&service.classes.length){start(method,service.classes[0].id);}return current;}
 function finished(){return current?.session.status==='completed';}
 function persist(rating){
  if(!current?.items[current.index])return;
  service.submit(current.session,current.items[current.index],cards()[current.index],rating);
 }
 function finish(){current.session.status='completed';current.voice=false;draw();}
 function advance(){
  if(current.index+1>=current.items.length){finish();return;}
  current.index++;Object.assign(current,{feedback:null,choice:null,text:'',flipped:false,correcting:false});draw();
 }
 const correction=()=>`<div class="correction">${current.correcting?`<span>Count this answer as</span>${['knew','partly','missed'].map((r,i)=>btn('correct',['Correct','Partly correct','Incorrect'][i],'subtle','',attrs({rating:r}))).join('')}`:btn('correction','Correct this result','link')}</div>`;
 function feedback(card){
  const f=current.feedback,label={knew:'Correct',partly:'Partly correct',missed:'Let’s revisit this',uncertain:'Compare your answer'}[f.rating];
  return `<div class="feedback ${f.rating}" role="status"><div class="feedback-heading">${icon(f.rating==='knew'?'check':'spark')}<h3>${label}</h3><small class="feedback-origin">Preview feedback</small></div><p>${esc(f.message)}</p>${f.rating!=='knew'?`<p class="reference"><strong>Source answer</strong> ${esc(card.answer)}</p>`:''}${f.present?.length?'<p><strong>Recalled</strong> · '+esc(f.present.join(' · '))+'</p>':''}${f.missing?.length?'<p><strong>To revisit</strong> · '+esc(f.missing.join(' · '))+'</p>':''}${correction()}</div>`;
 }
 const foot=(label,disabled=false)=>`<footer class="question-foot"><span>${icon('file',15)} ${esc(course().source)}</span>${btn('advance',label,'primary','arrow',disabled?'disabled':'')}</footer>`;
 function summary(){
  const s=service.summary(current),t=current.method==='teach';
  return `<div class="finish-panel"><div class="finish-icon">${icon(t?'people':'check',35)}</div><p class="eyebrow">${t?'Class dismissed':'Session complete'}</p><h1>${t?'A lesson well taught.':'Practice complete.'}</h1><p>${t?esc(current.teachSummary||'Your teaching session is saved in this preview.'):'Your demo review schedule now reflects this session.'}</p><div class="summary-nums"><div><b>${s.reviewed}</b>Reviewed</div><div><b>${s.knew}</b>Recalled</div><div><b>${s.partly+s.missed}</b>To revisit</div></div>${route('weak','See weak points')}${btn('restart','Practice again','secondary','flip')}${route('today','Back to Today')}</div>`;
 }
 function chrome(title,inner,section){
  const progress=service.summary(current).reviewed;
  return `<div class="practice-wrap"><div class="focus-top">${route('study','Study studio','left')}<span>${tag(course().name,course().color)} <span class="scope">${esc(unitName())}</span></span>${askButton()}</div><div class="practice-title"><div><p class="eyebrow">${esc(section||'Practice session')}</p><h1>${esc(title)}</h1></div>${current.method==='teach'?btn('fullscreen',document.fullscreenElement||document.body.classList.contains('cinema')?'Exit fullscreen':'Fullscreen','subtle','full'):''}</div>${inner}${current.method!=='teach'&&!finished()?`<div class="save-note">${icon('check',14)} ${progress} ${progress===1?'answer':'answers'} saved in this preview</div>`:''}</div>`;
 }
 function quiz(mode){
  const card=cards()[current.index],f=current.feedback;
  const order=[card.wrong[0],card.answer,card.wrong[1],card.wrong[2]];
  const shift=current.index%4,choices=order.slice(shift).concat(order.slice(0,shift));
  const title=mode==='quiz'?'Quiz':'Learn';
  return chrome(title,`<section class="question-panel"><header class="progress-head"><span>Question ${current.index+1} of ${current.items.length}</span><span>${mode==='quiz'?'Multiple choice':'Written response'}</span></header>${bar(current.index,current.items.length)}
   <h2 class="question">${esc(card.prompt)}</h2>${mode==='quiz'?`<div class="choices">${choices.map((a,i)=>`<button class="choice ${current.choice===i?'chosen':''} ${f&&a===card.answer?'right':''} ${f&&current.choice===i&&a!==card.answer?'wrong':''}" data-do="choice" data-i="${i}" aria-pressed="${current.choice===i}" ${f?'disabled':''}><span>${'ABCD'[i]}</span>${esc(a)}${f&&a===card.answer?icon('check',18):''}</button>`).join('')}</div>`:`<label class="field-label" for="learn-answer">Your answer</label><textarea id="learn-answer" data-text="text" rows="3" placeholder="Explain it in your own words…" ${f?'readonly':''}>${esc(current.text)}</textarea>`}
   ${f?feedback(card)+foot(current.index+1===current.items.length?'See summary':'Next question',f.rating==='uncertain'):`<footer class="question-foot"><span>${icon('book',16)} ${esc(unitName())}</span>${btn('check','Check answer','primary','arrow',mode==='quiz'&&current.choice===null?'disabled':'')}</footer>`}</section>`,mode==='learn'?'Adaptive practice · simulated feedback':'Knowledge check');
 }
 function flash(){
  const c=cards()[current.index];return chrome('Flashcards',`<article class="question-panel"><header class="progress-head"><span>Card ${current.index+1} of ${current.items.length}</span><span>Active recall</span></header>${bar(current.index,current.items.length)}
  <button class="flashcard ${current.flipped?'flipped':''}" data-do="flip" aria-pressed="${current.flipped}"><span class="eyebrow">${current.flipped?'Answer':'Question'}</span><strong>${esc(current.flipped?c.answer:c.prompt)}</strong><small>${icon('flip',16)} Flip card</small></button>
  ${current.flipped?`<div class="rate"><span>How did you do?</span>${['missed','partly','knew'].map((r,i)=>btn('rate',['Again','Almost','Got it'][i],r==='knew'?'primary':'secondary','',attrs({rating:r}))).join('')}</div>`:'<p class="hint">Recall the answer, then flip the card.</p>'}</article>`);
 }
 function recall(){
  const c=cards()[current.index];
  return chrome('Guided Recall',`<section class="question-panel"><header class="progress-head"><span>Prompt ${current.index+1} of ${current.items.length}</span><span>From memory</span></header>${bar(current.index,current.items.length)}<p class="eyebrow prompt-label">${esc(c.term)}</p><h2 class="question">${esc(c.prompt)}</h2><label class="field-label" for="recall-text">What do you remember?</label><textarea id="recall-text" rows="4" data-text="text" placeholder="Start with what you know…" ${current.feedback?'readonly':''}>${esc(current.text)}</textarea>
   ${current.feedback?feedback(c)+foot('Continue',current.feedback.rating==='uncertain'):`<div class="question-foot"><span>${icon('spark',15)} Simulated recall feedback</span>${btn('check','Review recall','primary','arrow')}</div>`}</section>`);
 }
 const diagram=[
  {name:'Cell membrane',x:66,y:37,why:'The outer boundary controls which substances enter or leave the cell.'},
  {name:'Nucleus',x:52,y:52,why:'The nucleus contains genetic material and is shown inside the cell.'},
  {name:'Water moving in',x:21,y:54,why:'The arrow points into the cell, showing the direction of net water movement.'}
 ];
 function models(){
  if(course().color!=='fern')return empty('No diagram in this class','The Biology sample includes an interactive cell model.',route('classes','Browse classes'));
  const d=diagram[current.modelPin];if(!d)return `<div class="finish-panel">${icon('check',40)}<h1>Model complete.</h1><p>You identified all three features of the cell diagram.</p>${btn('restart','Explore again','primary','flip')}${route('study','Study studio')}</div>`;
  return chrome('Models',`<section class="question-panel"><header class="progress-head"><span>Label ${current.modelPin+1} of 3</span><span>Cell diagram</span></header>${bar(current.modelPin,3)}<div class="diagram">${art('cell','Animal cell with a membrane, nucleus and inward water arrow')}${diagram.map((p,i)=>`<button class="pin ${i===current.modelPin?'selected':''}" style="left:${p.x}%;top:${p.y}%" data-do="pin" data-i="${i}" aria-label="Inspect label ${i+1}">${i+1}</button>`).join('')}</div><h2 class="question compact">What does label ${current.modelPin+1} identify?</h2><div class="model-choices">${diagram.map(p=>btn('label',p.name,'secondary','',attrs({label:p.name}))).join('')}</div>${current.modelMessage?`<div role="status" class="feedback ${current.modelRight?'knew':'partly'}"><p>${esc(current.modelMessage)}</p>${current.modelRight?btn('next-label','Next label','primary','arrow'):''}</div>`:''}</section>`,'Visual practice');
 }
 const classroomRubric={
  bio:{topic:'osmosis',example:'Water moves into the cell because the solution inside has a higher solute concentration. Water passes through the selectively permeable membrane without using ATP.',missing:'Explain how a difference in solute concentration affects the direction water moves.',question:'What changes if the solution outside becomes more concentrated than the cell?',good:'You connected the direction of water movement to the difference in concentration.',re:/osmosis|water/i,depth:/concentrat|solute/i,bad:/needs ATP|requires (energy|ATP)|water moves into the (less|lower)/i,fix:'Osmosis is passive. What drives the movement of water without an ATP-powered pump?',follow:/out|leave|lose|shrink/i},
  geo:{topic:'river meanders',example:'The faster current on an outer bend erodes the bank. Slower water deposits sediment on the inner bend.',missing:'Explain how flow speed changes what happens to sediment.',question:'Where would you expect a sand bar to grow, and why?',good:'You connected erosion and deposition to differences in flow speed.',re:/river|erosion|bend/i,depth:/slow|fast|speed/i,bad:/inner bend erodes|outer bend deposits/i,fix:'Which bank has the faster current, and what does that current do?',follow:/inner|inside|outer.*fast/i},
  spa:{topic:'ordering in a café',example:'Quisiera un café, por favor means I would like a coffee, please. To ask for the bill, I would say la cuenta, por favor.',missing:'Give a Spanish phrase a customer could actually use.',question:'How would you ask for the bill after your coffee?',good:'You gave a polite request that works in a real café.',re:/caf|cuenta|mesa/i,depth:/quisiera|favor|gustaría/i,bad:/cuenta means coffee/i,fix:'Does la cuenta refer to coffee or the bill? Use it in a request.',follow:/cuenta/i}
 };
 function rubric(){return classroomRubric[course().color==='clay'?'geo':course().color==='iris'?'spa':'bio'];}
 function teach(){
  const r=rubric(),t=current.turn,student=current.student||'Amira';
  const heading=t===0?'Teach the class':t===1?`${student} has a question`:'Teaching summary';
  return chrome('Teach It',`<section class="classroom" id="classroom-stage"><div class="scene"><div class="scene-caption">${icon('people',16)} Virtual classroom</div>${art('classroom','Five illustrated students seated at desks in a classroom',attrs({raised:t===1?current.seat:-1,topic:unitName()}))}${t===1?`<div class="raised-hand">${icon('hand',14)} ${esc(student)}</div>`:''}</div>
  <div class="classroom-body"><div class="section-line"><span class="eyebrow">Simulated classroom</span><span class="scope">${t===0?'Your turn':t===1?'Class discussion':'Lesson complete'}</span></div><h2>${heading}</h2>
  ${t===0?`<p>Explain ${esc(r.topic)} as if your classmates were learning it for the first time.</p>`:t===1?`<div class="student-speech"><span class="avatar small">A</span><div><strong>${esc(student)}</strong><p>${esc(current.followup)}</p></div></div><p>${esc(current.teacherFeedback)}</p>`:`<p>${esc(current.teachSummary)}</p><div class="feedback knew"><h3>What the class understood</h3><p>${esc(current.firstStrong?r.good:current.teacherFeedback)}</p><h3>What to review</h3><p>${esc(current.reviewPoint)}</p></div>${route('weak','View weak points')}${btn('restart','Teach again','secondary','flip')}`}
  ${t<2?`<label class="field-label" for="teach-text">${t?'Your reply':'Your explanation'}</label><textarea data-text="transcript" id="teach-text" rows="3" placeholder="Explain in your own words…">${esc(current.transcript)}</textarea><div class="teach-tools">${btn('voice',current.voice?'Stop simulation':'Simulate microphone',current.voice?'mic recording':'mic','mic')}${btn('sample','Try a sample','link')}${btn('teach-send',t?'Answer student':'Invite questions','primary','arrow')}</div><small class="hint">${current.voice?'Microphone simulation running. Stop to insert an editable sample transcript.':'Preview voices and responses are simulated. Your microphone stays off.'}</small>`:''}</div></section>`,'Explain to learn');
 }
 function render(method){
  if(!service.cards.length)return empty('Your study studio is ready','Prepare a sample lesson on Today to start practicing.',route('today','Go to Today'));
  active(method);
  if(!current?.items.length)return empty('No questions in this set','Choose another unit or add material.',route('classes','Browse classes'));
  if(finished()&&method!=='teach')return summary();
  return method==='flash'?flash():method==='teach'?teach():method==='recall'?recall():method==='models'?models():quiz(method);
 }
 function action(a,d){
  if(!current)return false;const c=cards()[current.index];
  if(a==='choice'){current.choice=Number(d.i);draw();return true;}
  if(a==='check'){
   if(current.method!=='quiz'&&!current.text.trim())return 'Write an answer first.';
   let f;if(current.method==='quiz'){const right=(1-current.index%4+4)%4;f={rating:current.choice===right?'knew':'missed',message:c.reason};}
   else f=current.method==='recall'?recallFeedback(c,current.text):evaluate(c,current.text);
   current.feedback=f;if(f.rating!=='uncertain')persist(f.rating);else current.correcting=true;draw();return true;
  }
  if(a==='correction'){current.correcting=true;draw();return true;}
  if(a==='correct'){persist(d.rating);current.feedback={rating:d.rating,message:'Your correction is saved. '+c.reason};current.correcting=false;draw();return true;}
  if(a==='advance'){advance();return true;}
  if(a==='restart'){start(current.method,current.session.class_id);draw();return true;}
  if(a==='flip'){current.flipped=!current.flipped;draw();return true;}
  if(a==='rate'){persist(d.rating);advance();return true;}
  if(a==='pin'){current.modelPin=Number(d.i);current.modelMessage='';draw();return true;}
  if(a==='label'){const label=diagram[current.modelPin];current.modelRight=d.label===label.name;current.modelMessage=current.modelRight?'Correct. '+label.why:'Look again. '+label.why;if(current.modelRight&&!current.covered.includes(current.modelPin))current.covered.push(current.modelPin);draw();return true;}
  if(a==='next-label'){current.modelPin=diagram.findIndex((_,i)=>!current.covered.includes(i));if(current.modelPin<0)current.modelPin=3;current.modelMessage='';draw();return true;}
  if(a==='fullscreen'){const el=document.documentElement;if(document.fullscreenElement)document.exitFullscreen?.();else if(el.requestFullscreen)el.requestFullscreen().catch(()=>document.body.classList.toggle('cinema'));else document.body.classList.toggle('cinema');return true;}
  if(a==='voice'){current.voice=!current.voice;if(!current.voice)current.transcript=current.turn?sampleReply():rubric().example;draw();return true;}
  if(a==='sample'){current.voice=false;current.transcript=current.turn?sampleReply():rubric().example;draw();return true;}
  if(a==='teach-send'){
   const text=current.transcript.trim(),r=rubric();if(!text)return 'Add an explanation or try a sample first.';
   current.voice=false;
   if(!current.turn){
    current.firstStrong=r.re.test(text)&&r.depth.test(text)&&!r.bad.test(text);
    current.followup=r.bad.test(text)?r.fix:current.firstStrong?r.question:r.missing;
    current.teacherFeedback=current.firstStrong?r.good:r.bad.test(text)?'Your explanation includes a misconception to revisit.':'Your classmates need a little more detail.';
    current.seat=r.bad.test(text)?1:current.firstStrong?2:0;current.student=['Milo','Amira','Jules'][current.seat];current.turn=1;current.transcript='';draw();return true;
   }
   const addressed=r.follow.test(text)||(!current.firstStrong&&r.depth.test(text)&&!r.bad.test(text));
   const rating=addressed&&current.firstStrong?'knew':addressed||current.firstStrong?'partly':'missed';
   persist(rating);current.teachSummary=addressed?'You answered the follow-up and gave the class a clearer explanation.':'Your reply still leaves part of the question open.';
   current.reviewPoint=addressed&&current.firstStrong?'Try applying the same idea in a different example.':r.missing;current.turn=2;finish();return true;
  }
  return false;
 }
 function sampleReply(){return {fern:'Water leaves the cell when the outside solution is more concentrated, so the cell shrinks.',clay:'A sand bar grows on the inner bend where water slows down.',iris:'La cuenta, por favor.'}[course().color];}
 return {start,render,action,reset,input:(name,value)=>{if(current&&['text','transcript'].includes(name))current[name]=value;},get current(){return current;}};
}
