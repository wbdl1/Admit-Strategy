import {btn,esc} from '../preview/ui.js';

export async function requestStudyPlan(store,config,turns){
  store.assertOpen();
  const {data}=await store.portal.client.auth.getSession();
  store.assertOpen();
  if(!data.session)throw Error('Sign in to prepare your plan.');
  const res=await fetch(config.supabaseUrl+'/functions/v1/smart-import',{method:'POST',signal:AbortSignal.timeout(55000),
    headers:{apikey:config.publishableKey,Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},
    body:JSON.stringify({action:'plan_setup',student:store.student.id,turns,deidentified:true})});
  const out=await res.json();
  store.assertOpen();
  if(!res.ok||!out.proposal)throw Error(out.error||'Your plan is unavailable. Try again or use basic setup.');
  return out;
}

export function planForm(plan,classes,exams){
  const p=plan.proposal;
  const candidates=exams.filter(e=>e.status==='upcoming'&&e.classification_status==='confirmed'&&e.due_date===p.due_date&&classes.some(c=>c.id===e.class_id&&c.name.toLowerCase()===p.subject.toLowerCase()));
  const options=rows=>rows.map(row=>'<option value="'+esc(row.name)+'"></option>').join('');
  return '<form class="desk-form desk-proposal" data-study-plan><h3 tabindex="-1">Your study plan</h3><p>Check the details. Matching records will be reused.</p><fieldset>'+
    '<label>Class<input name="subject" list="plan-classes" required maxlength="80" value="'+esc(p.subject)+'"></label><datalist id="plan-classes">'+options(classes)+'</datalist>'+
    '<label>Unit (optional)<input name="unit" maxlength="160" value="'+esc(p.unit)+'"></label>'+
    '<div class="desk-proposal-context"><label>Assessment (optional)<input name="assessment" list="plan-exams" maxlength="160" value="'+esc(p.assessment)+'"></label><datalist id="plan-exams">'+options(candidates)+'</datalist>'+
    '<label>Date<input name="due_date" type="date" value="'+esc(p.due_date)+'"></label></div></fieldset>'+
    (candidates.some(e=>e.name.toLowerCase()!==p.assessment.toLowerCase())?'<details class="desk-calendar-matches"><summary>On your calendar that day</summary>'+candidates.map(e=>btn('choose-plan-exam',e.name,'link','calendar','data-id="'+esc(e.id)+'"')).join('')+'</details>':'')+
    '<div class="actions"><button class="button primary">Confirm plan</button></div><p role="status"></p></form>';
}

export function planConversation(flow,ctx,attach){
  if(flow.planning)return '<div role="status" class="message assistant-msg">Preparing your study plan…</div>';
  if(flow.planError)return '<p role="alert">'+esc(flow.planError)+'</p><div class="actions">'+btn('retry-plan','Retry plan','primary')+btn('basic-plan','Use basic setup','link')+'</div>';
  if(!flow.plan)return '';
  if(flow.plan.proposal.question&&flow.turns.length<4&&!flow.editPlan)return '<div class="message assistant-msg"><p>'+esc(flow.plan.proposal.question)+'</p></div><form class="desk-form" data-plan-reply><label>Your reply<input name="reply" maxlength="1200" required></label><div class="actions"><button class="button primary">Reply</button>'+btn('edit-plan','Edit plan myself','link')+attach()+'</div></form>';
  return planForm(flow.plan,ctx.classes,ctx.exams);
}
