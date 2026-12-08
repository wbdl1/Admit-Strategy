import {art,attrs,btn,empty,esc,icon,route} from '../preview/ui.js';
import {studioCards} from './desk-studio.js';
import {materialTitle} from './material-picker.js';

export const count=(n,word)=>`${n} ${word}${n===1?'':'s'}`;
const date=s=>new Intl.DateTimeFormat('en',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(s+'T12:00:00Z'));
const byName=(a,b)=>a.name.localeCompare(b.name);
const upcoming=e=>e.status==='upcoming'&&e.classification_status==='confirmed';
export const cover=c=>/bio|environment|science/i.test(c.name)?'fern':/history|geography|earth/i.test(c.name)?'clay':/spanish|language|french/i.test(c.name)?'iris':['fern','clay','iris'][parseInt(c.id.slice(-2),16)%3];
const editButton=(table,id,label)=>btn('edit',label,'link','pencil',attrs({table,id}));
const add=(table,label,style='secondary')=>btn('edit',label,style,'plus',attrs({table}));
const title=(k,h,action='')=>`<header class="page-title"><p class="eyebrow">${esc(k)}</p><div class="section-line"><h1>${esc(h)}</h1>${action}</div></header>`;
const examRow=(e,c)=>`<a href="#assessment/${esc(e.id)}" class="exam-row"><time datetime="${esc(e.due_date)}"><small>${esc(date(e.due_date).replace(/\d/g,'').trim())}</small><b>${Number(e.due_date.slice(-2))}</b></time><span><strong>${esc(e.name)}</strong><small>${esc(c?.name||'Class')}</small></span>${icon('arrow',16)}</a>`;
const materialsList=(rows,write,eligible)=>rows.map(m=>`<div class="desk-row"><button data-do="material" data-id="${esc(m.id)}" class="material-row">${icon('file')} ${esc(materialTitle(m.title))}</button>${write&&eligible&&m.file_id&&(/\.jpe?g$/i.test(m.title)||m.file_type==='image/jpeg')?btn('saved-board','Read board photo','link','image',`data-id="${esc(m.id)}"`):''}${write?editButton('study_materials',m.id,'Edit'):''}</div>`).join('')||'<p class="hint">No materials added yet.</p>';
export function classesView({classes,units,exams,write}){
  return title('Your workspace','Classes',write?add('classes','Add class','primary'):'')+(classes.length?`<div class="course-grid">${[...classes].sort(byName).map(c=>{
    const members=units.filter(u=>u.class_id===c.id),next=exams.find(e=>e.class_id===c.id&&upcoming(e));
    return `<a class="course-card" href="#class/${esc(c.id)}"><div class="course-cover">${art(cover(c),c.name+' notebook cover')}</div><div><span class="eyebrow">${count(members.length,'unit')}</span><h2>${esc(c.name)}</h2><p>${esc(next?next.name+' · '+date(next.due_date):members[0]?.name||'Class notebook')}</p></div>${icon('arrow',19)}</a>`;
  }).join('')}</div>`:empty('Your first class','Add a class to keep its units, schoolwork and assessments together.'));
}
export function examsView({classes,exams,write}){
  const groups=[['Upcoming',exams.filter(upcoming)],['Other assessments',exams.filter(e=>!upcoming(e)&&e.classification_status!=='dismissed')]];
  return title('Your calendar','Assessments',write&&classes.length?add('assessments','Add assessment','primary'):'')+(groups.some(([,rows])=>rows.length)?groups.filter(([,rows])=>rows.length).map(([label,rows])=>`<section><div class="section-title"><h2>${label}</h2></div><div class="list-panel">${rows.map(e=>examRow(e,classes.find(c=>c.id===e.class_id))).join('')}</div></section>`).join(''):empty('No assessments yet',classes.length?'Add your next test or summative.':'Create a class to add its first assessment.',classes.length?'':route('classes','Open classes')));
}
export function materialsView({materials,write,eligible}){
  return title('Your library','Materials',write?btn('upload','Add file','primary','plus'):'')+`<div class="list-panel">${materialsList(materials,write,eligible)}</div>`;
}
export function classView({course,exam,units,cards,exams,materials,links,unitId,write,eligible,diagrams=[]}){
  const visible=exam?units.filter(u=>links.some(l=>l.unit_id===u.id&&l.assessment_id===exam.id)):units;
  const unfiled=!exam&&cards.some(c=>!c.unit_id),selected=visible.find(u=>u.id===unitId)||(unitId==='unfiled'&&unfiled?null:visible[0]);
  const items=cards.filter(c=>selected?c.unit_id===selected.id:!exam&&!c.unit_id);
  const study=items.length&&write?btn('start-unit',exam?'Practice for this assessment':'Study this unit','primary','arrow'):'';
  const actions=write?study+btn('upload','Add study material',study?'secondary':'primary','plus')+editButton(exam?'assessments':'classes',(exam||course).id,exam?'Edit assessment':'Edit class'):'';
  const focus=items.find(c=>['missed','partly'].includes(c.last_rating))||items[0];
  const invitation=eligible&&selected?'<button type="button" class="unit-invitation" data-do="ask-ai" aria-haspopup="dialog" aria-controls="ask-panel"><span class="ask-emblem">'+icon('spark',18)+'</span><span><small>Ask AI · '+esc(selected.name)+'</small><strong>'+esc(focus?.prompt||((focus?.term||'').endsWith('?')?focus.term:focus?'How would you explain '+focus.term+'?':'What would you like to learn in this unit?'))+'</strong></span>'+icon('arrow',17)+'</button>':'';
  return `<div class="focus-top">${route(exam?'assessments':'classes',exam?'Assessments':'Classes','left')}</div><header class="class-header"><div><span class="eyebrow">${exam?esc(course.name)+' · '+date(exam.due_date):'Class notebook'}</span><h1>${esc((exam||course).name)}</h1><p>${esc(exam?.topics||selected?.name||(unfiled?'Unfiled concepts':'Study material'))} · ${count(items.length,'concept')}</p><div class="actions">${actions}</div></div><div class="course-sign">${art(cover(course),course.name+' illustration')}</div></header>${invitation}
  ${write?'<section aria-label="Study studio"><div class="section-title"><h2>Study studio</h2></div>'+studioCards(true)+'</section>':''}<div class="detail-grid"><section><div class="section-title"><h2>Units</h2>${write&&!exam?add('study_units','Add unit','link'):''}</div><div class="unit-tabs">${visible.map(u=>btn('unit',u.name,u.id===selected?.id?'selected subtle':'subtle','book',attrs({id:u.id}))).join('')}${unfiled?btn('unit','Unfiled',!selected?'selected subtle':'subtle','folder',attrs({id:'unfiled'})):''}</div>${selected&&write?editButton('study_units',selected.id,'Edit unit'):''}
  <div class="list-panel">${items.map(c=>`<details class="concept"><summary>${esc(c.term)}${icon('down',15)}</summary><p>${esc(c.answer)}</p>${write?editButton('review_cards',c.id,'Edit term'):''}</details>`).join('')||`<p class="hint">${exam&&!visible.length?'No units linked to this assessment.':'No concepts in this unit yet.'}</p>`}</div>${write&&(!exam||selected)?add('review_cards','Add term','link'):''}</section>
  <section><div class="section-title"><h2>${exam?'Class materials':'Materials'}</h2></div>${materialsList(materials,write,eligible)}${!exam?`<div class="section-title"><h2>Upcoming</h2>${write?add('assessments','Add assessment','link'):''}</div>${exams.filter(e=>e.class_id===course.id&&upcoming(e)).map(e=>examRow(e,course)).join('')||'<p class="hint">No upcoming assessments.</p>'}`:''}</section></div>`;
}
