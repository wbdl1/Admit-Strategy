import {helpContext} from './context-help.js';
import {attrs,bar,btn,empty,esc,icon,route,tag} from './ui.js';

const applications={
 'bio-0':['A plant cell is placed in salty water. The solution outside has a higher solute concentration than the cell, and only water can cross. Which way does water move overall?',['Out of the cell.','Into the cell.','Equally in both directions overall.'],0,'Net water movement is toward the more concentrated external solution. The plant cell loses water.'],
 'geo-0':['At a river bend, the fastest current runs along the eastern bank. Where would you expect the most bank erosion?',['At the western bank.','At the eastern bank.','Equally at both banks.'],1,'Here the fastest current is along the eastern bank, so that is where erosion is most likely.'],
 'spa-0':['You are at a café. Which request politely orders tea?',['La cuenta, por favor.','Una mesa para dos.','Quisiera un té, por favor.'],2,'Quisiera introduces a polite request. Un té specifies tea, and por favor means please.']
};

export function createTutor(service,practice,draw){
 const lessons=new Map();let active;
 function render(id){
  const course=service.classes.find(c=>c.id===id)||service.classes[0];
  if(!course)return empty('Bring your first lesson','Add sample material on Today to start a tutorial.',route('today','Go to Today'));
  const scope=helpContext(service,null,'class',course.id);
  const activity=scope.activities.find(a=>applications[a.card.example_id]);
  if(!activity)return empty('Add a study guide','This preview needs a supported sample lesson.',route('study','Study studio'));
  let run=lessons.get(course.id);
  if(!run){run={course,scope,card:activity.card,stage:0,choice:null};lessons.set(course.id,run);}
  active=run;
  const {card,stage}=run,transfer=applications[card.example_id];
  const diagnostic=[card.wrong[0],card.answer,'I’m unsure'];
  const choices=stage===0?diagnostic:transfer[1];
  const solution=stage===0?1:transfer[2];
  const answered=run.choice!==null;
  const attempted=service.attempts.find(a=>a.session_id===run.session);
  const understood=attempted?attempted.rating==='knew':run.transferRight;
  let content;
  if(stage<2){
   const right=run.choice===solution;
   const feedback=stage===0?card.reason:transfer[3];
   content='<header class="progress-head"><span>'+['Start with what you know','Try a new situation'][stage]+'</span><span>'+esc(card.term)+'</span></header>'+bar(stage,2)+
     '<h2 class="question">'+esc(stage===0?card.prompt:transfer[0])+'</h2><div class="choices">'+choices.map((label,i)=>'<button class="choice '+(answered&&i===solution?'right':answered&&run.choice===i?'wrong':'')+'" data-do="tutor-answer" data-i="'+i+'" '+(answered?'disabled':'')+'><span>'+String.fromCharCode(65+i)+'</span>'+esc(label)+'</button>').join('')+'</div>'+
     (answered?'<div class="feedback '+(right?'knew':'partly')+'" role="status"><h3>'+ (right?'That’s right.':run.choice===2&&stage===0?'Let’s work it out.':'Here’s what changes the answer.')+'</h3><p>'+esc(feedback)+'</p></div>':'')+
     '<footer class="question-foot"><span>'+icon('file',15)+esc(scope.source)+'</span>'+(answered?btn('tutor-next',stage===0?'Try an application':'Choose next practice','primary','arrow'):'')+'</footer>';
  }else{
   const method=understood?'teach':'learn';
   const message=attempted?(understood?'You recalled the target in your last practice. Try explaining why it works.':'Your last practice marked this target for another look. Try it again with the source explanation.'):(run.transferRight?'You applied the idea in a new situation. Explain your reasoning to the classroom.':'This application needs another look. Practise this concept with a written question.');
   content='<p class="eyebrow">'+(attempted?'After your practice':'Your next step')+'</p><h2 class="question">'+(understood?'Teach it back.':'Practise '+esc(card.term.toLowerCase())+'.')+'</h2><p>'+esc(message)+'</p>'+
    '<div class="actions">'+btn('tutor-practice',understood?'Open Teach It':'Start targeted Learn','primary',understood?'people':'study',attrs({method}))+btn('tutor-practice',understood?'Try Learn':'Try Teach It','secondary','',attrs({method:understood?'learn':'teach'}))+'</div>'+ (attempted?'<p class="hint">Saved practice result · '+esc({knew:'Correct',partly:'Partly correct',missed:'Revisit'}[attempted.rating])+'</p>':'')+
    '<footer class="question-foot">'+btn('tutor-reset','Restart this tutorial','link','flip')+'</footer>';
  }
  return '<div class="practice-wrap tutor-wrap"><div class="focus-top">'+route('study','Study studio','left')+tag(scope.unit,course.color)+'</div><div class="practice-title"><div><p class="eyebrow">Simulated tutor · Design preview</p><h1>Study with Tutor</h1></div></div>'+
    '<nav class="tutor-courses" aria-label="Tutor subject">'+service.classes.filter(c=>applications[c.id+'-0']).map(c=>'<a href="#tutor/'+esc(c.id)+'" '+(c.id===course.id?'aria-current="page"':'')+'>'+esc(c.name)+'</a>').join('')+'</nav><section class="question-panel">'+content+'</section></div>';
 }
 function action(a,d){
  if(!active||!a.startsWith('tutor-'))return false;
  if(a==='tutor-answer'&&active.choice===null&&active.stage<2)active.choice=Number(d.i);
  if(a==='tutor-next'&&active.choice!==null){if(active.stage===1)active.transferRight=active.choice===applications[active.card.example_id][2];active.stage++;active.choice=null;}
  if(a==='tutor-reset')lessons.delete(active.course.id);
  if(a==='tutor-practice'&&['learn','teach'].includes(d.method)){
   practice.start(d.method,active.course.id,[active.card.id]);active.session=practice.current.session.id;
  }
  draw();return true;
 }
 return {render,action,reset(){lessons.clear();active=null;},returnLink(id){
   const lesson=[...lessons.values()].find(r=>id&&r.session===id);
   return lesson?'<div class="tutor-return">'+route('tutor/'+lesson.course.id,'Return to Tutor','left')+'</div>':'';
 }};
}
