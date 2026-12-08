import {helpContext,unitInvitation} from './context-help.js';
import {esc,icon,btn,art,tag,attrs,route,empty} from './ui.js';
import {courses,modes,courseHint,displayDate,TODAY} from './demo-service.js';
import {materialTypes,materialTitle} from '../src/material-picker.js';

export function createWorkspace(service,draw,navigate,start,scenario){
 let flow=null,box=1,unitId=null,selectedMaterial=null,generation=0;
 function clear(){generation++;flow=null;box=1;unitId=null;selectedMaterial=null;}
 const fresh=cid=>({step:'goal',goal:'',notes:'',classId:cid||'',fileName:'',thread:[],draft:null,sample:false,details:false,picks:null,edited:{}});
 const newFlow=cid=>{generation++;flow=fresh(cid);navigate('today');draw();};
 const startButton=(method,cid,label,style='primary',ids='')=>btn('start',label,style,'arrow',attrs({method,cid,ids}));
 const name=id=>service.classes.find(c=>c.id===id)?.name||'Class';
 const type=id=>service.classes.find(c=>c.id===id)?.color||'fern';
 const examRow=e=>`<a href="#assessment/${esc(e.id)}" class="exam-row"><time><small>${displayDate(e.due_date).split(' ')[0]}</small><b>${Number(e.due_date.slice(-2))}</b></time><span><strong>${esc(e.name)}</strong><small>${esc(name(e.class_id))}</small></span>${icon('arrow',16)}</a>`;
 const inputFile=`<label class="attachment" title="Preview a file selection using a sample lesson">${icon('clip',17)}<span>Add file</span><input data-file type="file" accept="${materialTypes}" aria-label="Add schoolwork"></label>`;
 const sample=()=>btn('sample-guide','Use sample guide','mini','file');
 function userMessage(text){return `<div class="message user-msg">${esc(text)}</div>`;}
 function assistantMessage(text){return `<div class="message assistant-msg"><span class="tiny-brand">${icon('spark',15)}</span><p>${esc(text)}</p></div>`;}
 function assistant(){
  flow??=fresh('');const f=flow;
  if(f.step==='goal')return `<section class="assistant-hero"><div class="hero-grid"></div>${art('books','Illustrated stack of study books with an open field notebook')}<div class="hero-copy"><div class="hero-overline">${icon('spark',15)} Study assistant · Preview</div><h2>What are you<br><em>studying?</em></h2><p>Bring your schoolwork. We’ll shape it into practice.</p></div><div class="compose"><label class="sr" for="goal">Describe your assessment or paste notes</label><textarea id="goal" data-input="goal" rows="1" placeholder="I have a Biology summative on Friday…">${esc(f.goal)}</textarea><div class="compose-foot">${inputFile}<button class="send" aria-label="Send study request" data-do="describe">${icon('arrow',18)}</button></div></div><button class="demo-guide" data-do="sample-guide">${icon('file',14)} Try a sample study guide ${icon('arrow',13)}</button></section>`;
  const course=courses.find(c=>c.id===f.classId)||courses[0],p=f.draft?.proposal;
  const head=`<div class="section-line"><span class="eyebrow">${icon('spark',15)} Study assistant</span>${btn('reset-flow',f.host===location.hash?'Close':'Start over','link',f.host===location.hash?'close':'flip')}</div>`;
  let content='';
  if(f.step==='subject')content=assistantMessage('Which sample class should we use for this preview?')+`<div class="actions">${courses.map(c=>btn('choose-course',c.name,'secondary',c.icon,attrs({cid:c.id}))).join('')}</div>`;
  if(f.step==='source')content=assistantMessage('What material should we use for '+course.name+'? Add a guide or paste your notes.')+`<label class="field-label" for="notes">Class notes</label><textarea data-input="notes" id="notes" rows="2" placeholder="Paste notes or try the sample guide…">${esc(f.notes)}</textarea><div class="actions">${inputFile}${sample()}${btn('prepare','Prepare practice','primary','arrow')}</div>`;
  if(f.step==='loading')content=`<div class="pending" role="status"><span class="spinner"></span><div><h3>Preparing your study set</h3><p>Arranging the sample lesson into concepts and questions.</p></div></div>`;
  if(f.step==='error')content=`<div class="feedback missed" role="alert"><h3>Preparation paused</h3><p>Your material is still here. Retry to finish the sample preparation.</p>${btn('retry-prepare','Retry preparation','primary','flip')}</div>`;
  if(f.step==='preview'){
   const ed=f.edited,selected=f.picks.size,existing=service.classes.some(c=>c.name.toLowerCase()===ed.subject.toLowerCase()),existingExam=service.assessments.some(a=>a.name.toLowerCase()===ed.exam.toLowerCase()&&a.due_date===ed.date&&name(a.class_id).toLowerCase()===ed.subject.toLowerCase());
   content=`<div class="proposal"><span class="eyebrow"><span class="status-dot"></span> Ready for review</span><h2>Your practice is ready.</h2><p data-summary-context>${esc(ed.subject)} <span> / </span> ${esc(ed.unit)}</p><div class="proposal-rows"><div><span>Class</span><b data-summary-subject>${esc(ed.subject)}</b><small data-summary-class-mode>${existing?'Reuse':'Create'}</small></div><div><span>Assessment</span><b data-summary-exam>${esc(ed.exam)}</b><small data-summary-exam-mode>${existingExam?'Reuse':'Create'} · ${esc(displayDate(ed.date))}</small></div><div><span>Practice</span><b data-summary-count>${selected} source-based questions</b></div></div><div class="actions">${btn('confirm','Confirm & start studying','primary','arrow')}${btn('edit-proposal',f.details?'Hide details':'Review & edit','subtle','pencil')}</div>
    ${f.details?`<div class="edit-grid">${[['subject','Class'],['unit','Unit'],['exam','Assessment'],['date','Assessment date']].map(([key,label])=>`<label>${label}<input data-edit="${key}" type="${key==='date'?'date':'text'}" value="${esc(ed[key])}"></label>`).join('')}</div><div class="review-list">${p.items.map((v,i)=>`<label><input type="checkbox" data-pick="${i}" ${f.picks.has(i)?'checked':''}><span>${esc(v.term)}<small>${esc(v.answer)}</small></span></label>`).join('')}</div>`:''}</div>`;
  }
  return `<section class="conversation">${head}${f.thread.map(userMessage).join('')}${content}<p class="hint preview-hint">${icon('spark',13)} Simulated preparation uses the sample lesson. Selected files stay on this device.</p></section>`;
 }
 function prepare(){
  if(!flow.fileName&&!flow.notes.trim()&&!flow.sample)return 'Add notes, choose a file or use the sample guide.';
  flow.classId=flow.classId||courseHint(flow.goal+' '+flow.notes+' '+flow.fileName);
  if(!flow.classId){flow.step='subject';draw();return;}
  const c=courses.find(c=>c.id===flow.classId)||courses[0],f=flow;
  f.step='loading';draw();const seq=++generation;
  setTimeout(()=>{
   if(seq!==generation||f!==flow)return;
   if(scenario.failNext){scenario.failNext=false;f.step='error';draw();return;}
   const existing=service.assessments.find(e=>e.id===f.examId)||service.assessments.find(e=>e.class_id===c.id);
   const exam=existing?.name||c.unit+' summative',date=/friday/i.test(f.goal)?'2026-10-16':existing?.due_date||'2026-10-16';
   f.draft=service.prepare({courseId:c.id,fileName:f.fileName||(f.notes?'Pasted class notes':c.source),assessmentName:exam,dueDate:date});
   const p=f.draft.proposal;f.edited={subject:f.contextSubject||p.subject,unit:f.contextUnit||p.unit,exam,date};f.picks=new Set(p.items.map((_,i)=>i));f.step='preview';draw();
  },scenario.slow?3200:850);
 }
 function today(){
  const c=service.classes[0],weak=c?service.weak.filter(w=>w.class_id===c.id):[];
  const history=[...service.history];history[history.length-1]+=service.attempts.length;
  return `<div class="greeting"><div><p class="eyebrow date-line"><span class="status-dot"></span> Wednesday, October 14</p><h1>Good morning, <em>Maya.</em></h1></div></div>
  <div class="today-grid"><div class="today-main">${assistant()}<div class="section-title"><h2>Pick up your practice</h2>${route('study','Study studio')}</div>${c?`<div class="next-practice"><div class="cover">${art(c.color,'Botanical study illustration')}</div><div><span class="eyebrow">${esc(c.name)}</span><h3>${esc(c.unit)}</h3><p>${weak.length} concepts to revisit · ${service.cards.filter(k=>k.class_id===c.id).length} questions</p>${startButton('learn',c.id,'Start learning','text-button')}</div></div>`:empty('Your first practice set','Add a sample guide above to start.')}</div>
  <aside class="today-aside"><section class="side-section"><div class="section-title"><h2>Coming up</h2>${route('assessments','View all')}</div>${service.assessments.slice().sort((a,b)=>a.due_date.localeCompare(b.due_date)).slice(0,3).map(examRow).join('')||'<p class="hint">No upcoming assessments.</p>'}</section>
  <section class="activity"><div class="section-line"><span class="eyebrow">Practice activity</span>${icon('weak',17)}</div><h3>${history.reduce((a,b)=>a+b,0)} <span>answers</span></h3><div class="bars">${history.map((n,i)=>`<div title="${n} answers"><i style="height:${Math.max(3,Math.round(n/Math.max(...history,1)*48))}px"></i><small>${['T','F','S','S','M','T','W'][i]}</small></div>`).join('')}</div><small>Last 7 days · demo history</small></section></aside></div>`;
 }
 function courseCards(){return service.classes.map(c=>`<a class="course-card" href="#class/${esc(c.id)}"><div class="course-cover">${art(c.color,c.name+' notebook cover')}</div><div><span class="eyebrow">${service.units.filter(u=>u.class_id===c.id).length} unit · ${service.cards.filter(k=>k.class_id===c.id).length} concepts</span><h2>${esc(c.name)}</h2><p>${esc(c.unit)}</p></div>${icon('arrow',19)}</a>`).join('');}
 function classes(){return `<header class="page-title"><p class="eyebrow">Your workspace</p><h1>Classes</h1></header>${service.classes.length?`<div class="course-grid">${courseCards()}</div>`:empty('A fresh workspace','Your confirmed classes and units will appear here.',btn('new-flow','Add schoolwork','primary','plus'))}`;}
 function assessments(){return `<header class="page-title"><p class="eyebrow">Your calendar</p><h1>Assessments</h1></header><section class="list-panel">${service.assessments.length?service.assessments.slice().sort((a,b)=>a.due_date.localeCompare(b.due_date)).map(examRow).join(''):empty('No assessments yet','Describe one on Today to prepare a study plan.',route('today','Open Today'))}</section>`;}
 function classPage(id,examId){
  const exam=service.assessments.find(a=>a.id===examId),course=service.classes.find(c=>c.id===(exam?.class_id||id));if(!course)return empty('Class unavailable','Choose a class in this demo workspace.',route('classes','Browse classes'));
  const units=service.units.filter(u=>u.class_id===course.id),unit=units.find(u=>u.id===(exam?.unit_id||unitId))||units[0];const cards=service.cards.filter(c=>c.unit_id===unit?.id);
  return `<div class="focus-top">${route(exam?'assessments':'classes',exam?'Assessments':'Classes','left')}</div><header class="class-header"><div><span class="eyebrow">${exam?esc(course.name)+' · '+displayDate(exam.due_date):'Class notebook'}</span><h1>${esc(exam?.name||course.name)}</h1><p>${esc(unit?.name||'New unit')} · ${cards.length} study concepts</p><div class="actions">${cards.length?startButton('learn',course.id,exam?'Practice for this assessment':'Study this unit','primary',cards.map(c=>c.id).join(',')):''}${btn('class-add','Add study material','secondary','plus',attrs({cid:course.id,exam:exam?.id||''}))}</div></div><div class="course-sign">${art(course.color,course.name+' illustration')}</div></header>
  ${flow?.host===location.hash?assistant():''}${unitInvitation(helpContext(service,null,exam?'assessment':'class',exam?.id||course.id,unit?.id))}<div class="detail-grid"><section><div class="section-title"><h2>Units</h2></div><div class="unit-tabs">${units.map(u=>btn('unit',u.name,u.id===unit?.id?'selected subtle':'subtle','book',attrs({id:u.id}))).join('')}</div><div class="list-panel">${cards.map(c=>`<details class="concept"><summary>${esc(c.term)}${icon('down',15)}</summary><p>${esc(c.reason)}</p></details>`).join('')||'<p class="hint">Add a guide to prepare this unit.</p>'}</div></section><section><div class="section-title"><h2>Materials</h2></div>${service.materials.filter(m=>m.class_id===course.id&&m.unit_id===unit?.id).map(m=>`<button data-do="material" data-id="${esc(m.id)}" class="material-row">${icon('file')} ${esc(m.title)}</button>`).join('')}${selectedMaterial&&service.materials.some(m=>m.id===selectedMaterial&&m.class_id===course.id&&m.unit_id===unit?.id)?`<p class="sample-excerpt">${esc(cards[0]?.reason||'Sample study guide')}</p>`:''}${!exam?`<div class="section-title"><h2>Upcoming</h2></div>${service.assessments.filter(a=>a.class_id===course.id).map(examRow).join('')}`:''}</section></div>`;
 }
 function study(){return `<header class="page-title"><p class="eyebrow">Practice, your way</p><h1>Study studio</h1></header><div class="mode-grid">${[...modes,['tutor','Tutor','Work through a concept and choose your next practice.','spark']].map(([id,title,desc,g],i)=>`<a href="#${id}" class="mode-card"><span class="mode-icon ${['fern','clay','iris'][i%3]}">${icon(g,26)}</span><h2>${title}</h2><p>${desc}</p>${icon('arrow',17)}</a>`).join('')}</div>`;}
 function weak(){return `<header class="page-title"><p class="eyebrow">Based on your answers</p><h1>Weak points</h1><p>Revisit concepts you missed or partly recalled.</p></header><div class="list-panel">${service.weak.length?service.weak.map(c=>`<div class="evidence-row"><span class="mode-icon ${type(c.class_id)}">${icon('sprout')}</span><div><strong>${esc(c.term)}</strong><small>${esc(name(c.class_id))} · ${c.last_rating==='partly'?'Partly recalled':'Missed last time'}</small></div>${startButton('learn',c.class_id,'Practice','subtle',c.id)}</div>`).join(''):empty('Nothing to revisit yet','Concepts will appear here after a difficult answer.')}</div>`;}
 function boxes(){const filtered=service.cards.filter(c=>c.box===box);return `<header class="page-title"><p class="eyebrow">Spaced review</p><h1>Review boxes</h1><p>See when each concept returns for practice.</p></header><div class="box-tabs">${[1,2,3,4,5].map((n,i)=>`<button data-do="box" data-i="${n}" class="${box===n?'on':''}" aria-pressed="${box===n}">${icon('boxes',22)}<strong>Box ${n}</strong><small>${['Learn','Revisit','Build','Retain','Refresh'][i]}</small><b>${service.cards.filter(c=>c.box===n).length}</b></button>`).join('')}</div><div class="section-title"><h2>In Box ${box}</h2></div><div class="list-panel">${filtered.map(c=>`<div class="evidence-row"><div><strong>${esc(c.term)}</strong><small>${esc(name(c.class_id))} · Review ${displayDate(c.next_review)}</small></div>${startButton('flash',c.class_id,'Review','subtle',c.id)}</div>`).join('')||empty('This box is empty','Cards move here as you practice.')}</div>`;}
 function action(a,d){
  if(a==='start'){start(d.method,d.cid,d.ids?d.ids.split(','):null);return true;}
  if(a==='new-flow'){newFlow('');return true;}
  if(a==='class-add'){
   const cls=service.classes.find(c=>c.id===d.cid),exam=service.assessments.find(e=>e.id===d.exam);
   const template=courses.find(c=>c.color===cls.color)||courses[0],unit=service.units.find(u=>u.class_id===cls.id&&u.id===(exam?.unit_id||unitId))||service.units.find(u=>u.class_id===cls.id);
   generation++;flow=fresh(template.id);Object.assign(flow,{host:location.hash,contextSubject:cls.name,contextUnit:unit?.name,examId:exam?.id,step:'source',goal:exam?.name||'',thread:[exam?'Add material for '+exam.name:'Add material to '+cls.name]});draw();document.querySelector('#notes')?.focus();return true;
  }
  if(a==='describe'){
   if(!flow.goal.trim())return 'Describe a subject or choose the sample guide.';
   flow.thread=[flow.goal.trim()];flow.classId=flow.classId||courseHint(flow.goal);
   const pasted=flow.goal.includes('\n')||flow.goal.length>200;if(pasted)flow.notes=flow.goal;
   flow.step=flow.classId?'source':'subject';if(pasted&&flow.classId)prepare();else draw();return true;
  }
  if(a==='choose-course'){flow.classId=d.cid;flow.step='source';if(flow.fileName||flow.notes)prepare();else draw();return true;}
  if(a==='sample-guide'){flow.classId=flow.classId||courseHint(flow.goal)||'bio';flow.sample=true;flow.fileName=courses.find(c=>c.id===flow.classId).source;flow.thread=[flow.goal.trim()||'Help me prepare for my upcoming assessment.',flow.fileName];prepare();return true;}
  if(a==='prepare'||a==='retry-prepare'){return prepare()||true;}
  if(a==='reset-flow'){if(flow?.host===location.hash){generation++;flow=null;draw();}else newFlow('');return true;}
  if(a==='edit-proposal'){flow.details=!flow.details;draw();return true;}
  if(a==='confirm'){
   try{const f=flow,e=f.edited,result=service.confirm({p_job:f.draft.id,p_class:e.subject,p_unit:e.unit,p_items:[...f.picks],p_assessment_name:e.exam,p_due_date:e.date});
    flow=fresh('');start('quiz',result.class.id,result.cards);return true;
   }catch(err){return err.message;}
  }
  if(a==='unit'){unitId=d.id;draw();return true;}
  if(a==='material'){selectedMaterial=selectedMaterial===d.id?null:d.id;draw();return true;}
  if(a==='box'){box=Number(d.i);draw();return true;}
  return false;
 }
 function refreshSummary(){
  const e=flow?.edited;if(flow?.step!=='preview')return;
  const root=document.querySelector('.proposal');if(!root)return;
  const put=(key,val)=>{const node=root.querySelector('[data-summary-'+key+']');if(node)node.textContent=val;};
  const course=service.classes.find(c=>c.name.toLowerCase()===e.subject.trim().toLowerCase());
  const exam=service.assessments.find(a=>a.class_id===course?.id&&a.name.toLowerCase()===e.exam.trim().toLowerCase()&&a.due_date===e.date);
  put('subject',e.subject);put('context',e.subject+' / '+e.unit);put('exam',e.exam);put('count',flow.picks.size+' source-based question'+(flow.picks.size===1?'':'s'));
  put('class-mode',course?'Reuse':'Create');put('exam-mode',(exam?'Reuse':'Create')+(e.date?' · '+displayDate(e.date):''));
  root.querySelector('[data-do=confirm]').disabled=!flow.picks.size||!e.subject.trim()||!e.unit.trim()||!e.exam.trim()||!e.date;
 }
 function file(selected){
  if(!selected)return;flow??=fresh('');flow.fileName=materialTitle(selected.name);flow.thread=[flow.goal||'Prepare this schoolwork.',flow.fileName];prepare();
 }
 return {get selectedUnit(){return unitId;},today,classes,assessments,classPage,study,weak,boxes,action,file,clear,
  input:(k,v)=>{if(flow&&['goal','notes'].includes(k))flow[k]=v;},
  edit:(k,v)=>{if(flow&&Object.hasOwn(flow.edited,k))flow.edited[k]=v;refreshSummary();},
  pick:(i,on)=>{if(on)flow.picks.add(i);else flow.picks.delete(i);refreshSummary();},
  scenarioError:()=>{flow=fresh('bio');flow.step='error';flow.fileName=courses[0].source;flow.thread=[flow.fileName];navigate('today');draw();},
  scenarioLoading:()=>{flow=fresh('bio');flow.fileName=courses[0].source;flow.thread=[flow.fileName];navigate('today');prepare();}
 };
}
