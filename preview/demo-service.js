import {checkAnswer} from '../src/study-checking.js';
import {needsPractice} from '../src/study-state.js';
import {sessionSummary} from '../src/study-loop.js';

export const TODAY='2026-10-14';
export const courses=[
  {id:'bio',name:'Biology',unit:'Cell transport',color:'fern',icon:'leaf',teacher:'Ms. Chen',source:'Cell transport study guide.pdf'},
  {id:'geo',name:'Geography',unit:'River landscapes',color:'clay',icon:'mountain',teacher:'Mr. Reyes',source:'River landscapes field notes.pdf'},
  {id:'spa',name:'Spanish',unit:'En el café',color:'iris',icon:'chat',teacher:'Sra. Vidal',source:'En el café vocabulary.docx'}
];
export const modes=[
  ['quiz','Quiz','Check what you know','checklist'],['learn','Learn','Practice your weak points','sprout'],
  ['flash','Flashcards','Flip, recall and rate','cards'],['teach','Teach It','Explain it to a class','people'],
  ['recall','Guided Recall','Rebuild from memory','pencil'],['models','Models','Explore a diagram','model']
];
const lessons={
 bio:[
  ['Osmosis','A red blood cell is placed in pure water. What happens to the cell?','It swells as water moves into it.',['It shrinks as water leaves it.','It stays the same size.','It pumps water out using ATP.'],'The cell has a higher solute concentration than the surrounding pure water. Water moves into the cell by osmosis.','water enters the cell','swells|expands|gets bigger|gains water|water (enters|flows in|moves in)','shrink|water (leaves|moves out)|pumps water'],
  ['Diffusion','What drives the net movement of particles during diffusion?','A concentration gradient.',['A continuous supply of ATP.','Movement from low to high concentration.','A difference in cell size.'],'Particles move randomly in both directions. More move from the region of higher concentration to the region of lower concentration.','a difference in concentration','gradient|high(er)? to low(er)?','requires (ATP|energy)|low to high'],
  ['Active transport','How can a cell move ions against their concentration gradient?','By using energy and transport proteins.',['By simple diffusion.','By moving only water.','By removing the cell membrane.'],'Moving ions against their gradient requires energy and a transport protein.','using ATP and carrier proteins','(energy|atp).*(protein|pump)|(protein|pump).*(energy|atp)','without energy|no energy'],
  ['Selective permeability','Why can some substances cross a cell membrane more easily than others?','The membrane is selectively permeable.',['All substances cross at the same rate.','The membrane is a solid wall.','Only large charged molecules cross freely.'],'The lipid bilayer and its transport proteins allow some substances through more readily than others.','selective permeability','selective|some.*(pass|cross)','everything.*equally']
 ],
 geo:[
  ['Outer bend erosion','Where does erosion usually occur in a river meander?','On the outer bend.',['On the inner bend.','Only on the floodplain.','Only in the river mouth.'],'The fastest flow generally follows the outer bend, where it erodes the bank.','outside bend','outer|outside','inner|inside'],
  ['Deposition','Why does sediment accumulate on the inner bend?','Slower water loses the energy to carry sediment.',['Faster water picks up more sediment.','The river flows uphill.','More rain always falls there.'],'Slower flow transports less material. Sediment is deposited on the inside of the bend.','slower flow deposits material','slow|less energy','faster'],
  ['Floodplain','What is a floodplain?','Flat land beside a river that can flood.',['A steep valley wall.','The deepest part of a channel.','A bend that has been cut off.'],'Floodwater spreads beyond the channel onto relatively flat land beside the river.','flat land next to a river','flat.*river|river.*flood','steep']
 ],
 spa:[
  ['Ordering politely','How would you politely ask for a coffee?','Quisiera un café, por favor.',['La cuenta, por favor.','No tengo una mesa.','El café está cerrado.'],'Quisiera means “I would like.” Adding por favor makes the request polite.','me gustaría un café, por favor','quisiera.*caf|gustaría.*caf','cuenta'],
  ['The bill','Which phrase asks for the bill?','La cuenta, por favor.',['Una mesa para dos.','Quisiera agua.','Hasta mañana.'],'La cuenta is the bill in a café or restaurant.','la cuenta','cuenta','mesa'],
  ['A table for two','How do you request a table for two?','Una mesa para dos, por favor.',['Dos cafés con leche.','Un vaso de agua.','Me llamo Ana.'],'Mesa means table. Para dos specifies that two people will sit there.','una mesa para dos','mesa.*dos','cafés']
 ]
};
const seedCards=()=>courses.flatMap(c=>lessons[c.id].map(([term,prompt,answer,wrong,reason,alias,positive,misconception],i)=>({
 id:c.id+'-'+i,class_id:c.id,unit_id:c.id+'-unit',term,prompt,answer,wrong,reason,accepted_answers:[alias],positive,misconception,
 box:[1,2,3,4][i],last_rating:i===0?'missed':i===1?'partly':'knew',next_review:i<2?TODAY:'2026-10-17'
})));
export const displayDate=date=>new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));
const assessment=(id,course,name,date)=>({id,class_id:course,unit_id:course+'-unit',name,due_date:date,status:'upcoming',kind:'summative'});
export function courseHint(text){
 if(/spanish|café|cafe|español/i.test(text))return 'spa';
 if(/geography|river|meander|landscape/i.test(text))return 'geo';
 if(/bio(logy)?\b|osmosis|cell|membrane|diffusion/i.test(text))return 'bio';
 return null;
}
export function evaluate(card,answer){
 const text=answer.trim();
 if(checkAnswer({expected:card.answer,aliases:card.accepted_answers,response:text})==='knew')return {rating:'knew',message:card.reason};
 if(new RegExp(card.misconception,'i').test(text)||/does(n.t| not) swell|does not enter/i.test(text))return {rating:'missed',message:card.reason};
 if(new RegExp(card.positive,'i').test(text))return {rating:'knew',message:card.reason};
 if(text.length<5)return {rating:'missed',message:card.reason};
 return {rating:'uncertain',message:'This sample grader could not reliably match your explanation. Compare it with the source answer and choose the result.'};
}
// These bounded classroom examples describe the intended feedback UI.
const recallRubrics={
 'bio-0':[['Water moves into the cell',/water (enters|flows in|moves in)|takes in water/],['The cell swells',/swell|expand|get(s)? bigger/],['A concentration difference drives osmosis',/concentration|solute|osmosis/]],
 'bio-1':[['A concentration gradient exists',/gradient|concentrat/],['Net movement is from higher to lower concentration',/high(er)?.*low(er)?/]],
 'bio-2':[['Energy is required',/energy|atp/],['Transport proteins move the ions',/protein|pump|carrier/]],
 'bio-3':[['Some substances pass more easily',/some|selective/],['Membrane structure controls movement',/bilayer|protein|lipid/]],
 'geo-0':[['The outer bend erodes',/outer|outside/],['The current flows fastest there',/fast|speed/]],
 'geo-1':[['The current slows down',/slow/],['Sediment is deposited',/deposit|sediment|drops/]],
 'geo-2':[['Flat land borders the river',/flat/],['The land can flood',/flood/]],
 'spa-0':[['A polite request',/quisiera|gustaría/],['Coffee is requested',/caf[eé]/]],
 'spa-1':[['The bill is la cuenta',/cuenta/],['The request is polite',/por favor/]],
 'spa-2':[['A table is requested',/mesa/],['Two people are specified',/para dos/]]
};
export function recallFeedback(card,response){
 const base=evaluate(card,response);
 const template=seedCards().find(c=>c.term===card.term),checks=recallRubrics[template?.id]||[];
 const text=response.toLocaleLowerCase(),present=checks.filter(([,pattern])=>pattern.test(text)).map(([idea])=>idea);
 const missing=checks.filter(([,pattern])=>!pattern.test(text)).map(([idea])=>idea);
 const wrong=new RegExp(card.misconception,'i').test(text)||/does(n.t| not) swell|not (a )?gradient/.test(text);
 const rating=wrong?'missed':present.length===checks.length&&checks.length?'knew':present.length?'partly':base.rating;
 return {rating,message:wrong?'One claim conflicts with the sample source. '+card.reason:rating==='partly'?'You recalled part of the explanation. Use the missing idea to complete it.':base.message,present:wrong?[]:present,missing};
}
export class PreviewService{
 constructor(){this.reset();}
 reset(empty=false){
  this.classes=empty?[]:structuredClone(courses);
  this.units=this.classes.map(c=>({id:c.id+'-unit',class_id:c.id,name:c.unit}));
  this.cards=empty?[]:seedCards();
  this.assessments=empty?[]:[assessment('bio-exam','bio','Cell transport summative','2026-10-16'),assessment('geo-exam','geo','River landscapes quiz','2026-10-20'),assessment('spa-exam','spa','Café conversation','2026-10-22')];
  this.materials=this.classes.map(c=>({id:c.id+'-file',class_id:c.id,title:c.source}));
  this.attempts=[];this.sessions=[];this.proposals=new Map();this.receipts=new Map();
  this.history=empty?[0,0,0,0,0,0,0]:[3,0,5,2,4,0,0];
 }
 get weak(){return this.cards.filter(needsPractice);}
 prepare({courseId,fileName,assessmentName,dueDate}){
  const course=courses.find(c=>c.id===courseId)||courses[0];
  const items=seedCards().filter(c=>c.class_id===course.id);
  const existing=this.assessments.find(a=>a.class_id===course.id&&a.name.toLowerCase()===assessmentName.toLowerCase()&&a.due_date===dueDate);
  const draft={id:crypto.randomUUID(),fileName,courseId:course.id,assessmentId:existing?.id,
   proposal:{subject:course.name,unit:course.unit,summary:items[0].reason,method:'quiz_choice',assessmentName,dueDate,
    items:items.map(c=>({term:c.prompt,answer:c.answer,target:c.term,basis:'source',evidence:c.reason,cardId:c.id}))}};
  this.proposals.set(draft.id,draft);return draft;
 }
 confirm({p_job,p_class,p_unit,p_items,p_assessment_name,p_due_date}){
  if(this.receipts.has(p_job))return this.receipts.get(p_job);
  const draft=this.proposals.get(p_job),template=courses.find(c=>c.id===draft?.courseId);
  if(!draft||!p_class.trim()||!p_unit.trim()||!p_assessment_name.trim()||!p_items.length||!/^\d{4}-\d{2}-\d{2}$/.test(p_due_date))throw Error('Choose a class, unit, assessment date and at least one question.');
  let course=this.classes.find(c=>c.name.toLowerCase()===p_class.trim().toLowerCase());
  if(!course){course={...template,id:crypto.randomUUID(),name:p_class.trim(),unit:p_unit.trim()};this.classes.push(course);}
  let unit=this.units.find(u=>u.class_id===course.id&&u.name.toLowerCase()===p_unit.trim().toLowerCase());
  if(!unit){unit={id:crypto.randomUUID(),class_id:course.id,name:p_unit.trim()};this.units.push(unit);}
  let exam=this.assessments.find(a=>a.class_id===course.id&&a.name.toLowerCase()===p_assessment_name.trim().toLowerCase()&&a.due_date===p_due_date);
  if(!exam){exam={...assessment(crypto.randomUUID(),course.id,p_assessment_name.trim(),p_due_date),unit_id:unit.id};this.assessments.push(exam);}
  const origin=seedCards(),ids=[];
  for(const i of p_items){
   const item=draft.proposal.items[i];if(!item)continue;
   let card=this.cards.find(c=>c.class_id===course.id&&c.unit_id===unit.id&&c.prompt===item.term);
   if(!card){card={...origin.find(c=>c.id===item.cardId),id:crypto.randomUUID(),class_id:course.id,unit_id:unit.id,last_rating:null,box:1};this.cards.push(card);}
   ids.push(card.id);
  }
  let material=this.materials.find(m=>m.class_id===course.id&&m.title===draft.fileName);
  if(!material){material={id:crypto.randomUUID(),class_id:course.id,title:draft.fileName};this.materials.push(material);}
  const result={class:course,unit_id:unit.id,assessment_id:exam.id,material,cards:ids};this.receipts.set(p_job,result);return result;
 }
 start({p_class_id,p_method,p_card_ids}){
  let cards=this.cards.filter(c=>c.class_id===p_class_id&&(!p_card_ids||p_card_ids.includes(c.id)));
  if(p_method==='learn')cards=[...cards].sort((a,b)=>Number(needsPractice(b))-Number(needsPractice(a))||a.box-b.box);
  const session={id:crypto.randomUUID(),method:p_method,class_id:p_class_id,planned_count:cards.length,status:'active'};
  const state={session,items:cards.map(c=>({id:crypto.randomUUID(),review_card_id:c.id,rating:null})),index:0};this.sessions.push(state);return state;
 }
 submit(session,item,card,rating){
  if(!['knew','partly','missed'].includes(rating))return;
  let attempt=this.attempts.find(a=>a.item_id===item.id);
  if(!attempt){attempt={item_id:item.id,session_id:session.id,originalBox:card.box};this.attempts.push(attempt);}
  Object.assign(item,{rating,answered_at:TODAY+'T09:00:00Z'});attempt.rating=rating;
  card.box=rating==='knew'?Math.min(5,attempt.originalBox+1):rating==='missed'?1:Math.min(2,attempt.originalBox);
  card.last_rating=rating;card.next_review=['','2026-10-15','2026-10-16','2026-10-18','2026-10-21','2026-10-28'][card.box];item.next_review=card.next_review;
 }
 summary(state){return sessionSummary(state.items,TODAY);}
}
