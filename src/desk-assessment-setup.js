import {attrs,btn,esc} from '../preview/ui.js';

const weekdays=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
const dateWords=/\b(?:\d{4}-\d{2}-\d{2}|today|tomorrow|(?:(?:next|this)\s+)?(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday))\b/gi;
const kindWords=/\b(summative|formative|exam|quiz|test|presentation|project|assessment)\b/gi;
const normalized=s=>s.trim().normalize('NFKC').toLowerCase().replace(/\s+/g,' ');
const day=(today,n)=>new Date(Date.parse(today+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);

function suggestedDate(token,today){
  if(!token)return '';
  if(/^\d/.test(token)){
    const d=new Date(token+'T12:00:00Z');
    return !isNaN(d)&&d.toISOString().startsWith(token)&&token>=today?token:'';
  }
  if(token==='today'||token==='tomorrow')return day(today,token==='today'?0:1);
  const weekday=weekdays.indexOf(token.split(/\s+/).at(-1));
  const offset=(weekday-new Date(today+'T12:00:00Z').getUTCDay()+7)%7;
  return day(today,offset||(token.startsWith('next ')?7:0));
}

export function assessmentSuggestion(goal,{subject,assessment},today){
  const kinds=[...goal.matchAll(kindWords)];
  if(assessment||kinds.length!==1||/\b(?:cancel(?:led|ed)?|already (?:took|finished)|didn.t|no longer|don.t have|not (?:having|taking|an?|the))\b/i.test(goal))return null;
  const word=kinds[0][0].toLowerCase(),kind=word==='assessment'?'other':word;
  const dates=[...goal.matchAll(dateWords)];
  const date=dates.length===1&&!/\b(?:not|maybe|possibly|or|rescheduled|postponed)\b/i.test(goal)?suggestedDate(dates[0][0].toLowerCase(),today):'';
  const remainder=goal.slice(kinds[0].index+word.length,dates[0]?.index>kinds[0].index?dates[0].index:undefined);
  const topic=remainder.match(/^\s+(?:on|about|covering)\s+(.+?)\s*[.!?]*$/i)?.[1]?.replace(/(?:\s+(?:on|due|for))?\s*[,.;!?]*$/,'').trim();
  const title=topic&&!/\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|next week|today|due|december|january|february|march|april|may|june|july|august|september|october|november)\b|\d{1,2}\/\d{1,2}/i.test(topic)?topic:subject?.name;
  return {name:((title?title[0].toUpperCase()+title.slice(1)+' ':'')+word).slice(0,160),kind,class_id:subject?.id||'',due_date:date};
}

export function calendarOptions(draft,exams){
  const matches=exams.filter(e=>e.class_id===draft.class_id&&e.due_date===draft.due_date&&e.kind===draft.kind&&e.status==='upcoming'&&e.classification_status==='confirmed'&&!e.archived_at);
  if(!matches.length)return '';
  return '<details class="desk-calendar-matches"><summary>Already on your calendar ('+matches.length+')</summary>'+matches.map(e=>btn('use-assessment','Use '+e.name,'link','calendar',attrs({id:e.id}))).join('')+'</details>';
}

export function assessmentProposal(draft,classes,exams){
  const options=classes.map(c=>'<option value="'+esc(c.id)+'"'+(c.id===draft.class_id?' selected':'')+'>'+esc(c.name)+'</option>').join('');
  return '<form class="desk-form desk-proposal" data-assessment-proposal><h3 tabindex="-1">Plan your assessment</h3><fieldset><label>Assessment name<input name="name" required maxlength="160" value="'+esc(draft.name)+'"></label><div class="desk-proposal-context"><label>Class<select name="class_id" required><option value="">Choose a class</option>'+options+'</select></label><label>Date<input name="due_date" type="date" required value="'+esc(draft.due_date)+'"></label></div></fieldset><div data-calendar-options>' + calendarOptions(draft,exams) +'</div><div class="actions"><button type="submit" class="button primary">Confirm assessment</button>'+btn('skip-assessment','Just prepare practice','link')+'</div><p role="status"></p></form>';
}

export function sameAssessment(a,v){
  return !a.archived_at&&a.status==='upcoming'&&a.classification_status==='confirmed'&&a.class_id===v.class_id&&a.kind===v.kind&&a.due_date===v.due_date&&normalized(a.name)===normalized(v.name);
}

async function recordId(student,v){
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(['desk-assessment',student,v.class_id,v.kind,v.due_date,normalized(v.name)]))));
  bytes[6]=(bytes[6]&15)|128;bytes[8]=(bytes[8]&63)|128;
  const hex=Array.from(bytes.slice(0,16),b=>b.toString(16).padStart(2,'0')).join('');
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}

export async function confirmAssessment(store,v){
  store.assertOpen();
  if(!store.canEdit)throw Error('This workspace is read-only.');
  const read=async()=>{
    store.invalidate('assessments');
    const matches=(await store.rows('assessments',v.class_id)).filter(e=>sameAssessment(e,v));
    if(matches.length>1)throw Error('Several saved assessments match. Open Assessments to choose the right one.');
    return matches[0];
  };
  const existing=await read();
  if(existing)return existing;
  const job=store.mutation('assessments',null,v);
  job.args.p_record_id=await recordId(store.student.id,v);
  try{
    const result=await store.save(job);
    if(!result?.record?.id)throw Error('Could not confirm the assessment. Retry to check the saved record.');
    return result.record;
  }catch(error){
    if(!['P0409','23505'].includes(error.code))throw error;
    const saved=await read();
    if(saved)return saved;
    throw error;
  }
}
