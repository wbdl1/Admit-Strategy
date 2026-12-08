import {askLauncher} from './desk-assistant.js';
import {visualFigure} from './desk-coordinate-plot.js';
import {mathResponse,missingContext,workedMath} from './question-quality.js';
import {bar,btn,empty,esc,icon,route,tag} from '../preview/ui.js';
import {answerChoices,latestConceptOutcomes,methodNames} from './study-methods.js';
import {StudySessionDrafts} from './study-session-draft.js';
import {checkStudyItem} from './study-checking.js';

import {DeskLesson,lessonNames} from './desk-lesson.js';

const supported=new Set(['quiz_written','quiz_choice','flashcard','learn','feynman','blurting','diagram']);
const ratings={knew:'Correct',partly:'Partly correct',missed:'Let’s revisit this'};
const fromVerdict={correct:'knew',partly_correct:'partly',incorrect:'missed'};
export class DeskPractice{
  constructor(store,actor,config,draw){
    Object.assign(this,{store,config,draw});this.sessionDrafts=new StudySessionDrafts(actor,store.student.id);
    this.lesson=new DeskLesson(this);this.drafts=new Map();this.loads=new Map();
  }
  active(){return this.store.active();}
  async run(rpc,args){
    if(!this.active())throw Error('Workspace closed.');
    const result=await this.store.portal.rpc(rpc,args);
    if(!this.active())throw Error('Workspace closed.');
    return result;
  }
  async start({classId,unitId,assessmentId,method='quiz_written',cards=null,jobId=null,diagramId=null},replace=false){
    if(this.busy||!this.store.canEdit||!supported.has(method))return;
    const params=method==='diagram'?{p_diagram_id:diagramId,p_replace_active:replace}:{p_class_id:classId,p_unit_id:unitId||null,p_assessment_id:assessmentId||null,p_focus:'practice',p_method:method,p_checking_mode:'normal',p_shuffle:false,p_card_ids:cards,p_replace_active:replace};
    const identity=JSON.stringify(params);
    if(this.startJob?.identity!==identity)this.startJob={identity,key:crypto.randomUUID()};
    this.busy=true;
    try{
      const result=await this.run(method==='diagram'?'start_model_experience':'start_study_experience',{...params,p_request_key:this.startJob.key});
      if(result.resume_required)return {active:result.active_session};
      this.startJob=null;this.adopt(result);this.jobId=jobId;
      location.hash='practice/'+result.session.id;
    }finally{this.busy=false;}
  }
  adopt(state){
    if(state?.session?.student_id!==this.store.student.id||state.session.actor_profile_id!==this.store.student.profile_id)
      throw Error('This session belongs to another workspace.');
    const changed=state.session.id!==this.session?.session.id;
    this.session=state;this.feedback=null;this.choice=null;this.flipped=false;
    this.advice=null;this.pending=null;this.problem='';
    this.started=performance.now();
    if(changed){this.lesson.leave();this.drafts.clear();this.optIn=false;this.jobId=null;}
    this.sessionDrafts.restore(this);
  }
  async open(id){
    if(this.session?.session.id===id)return;
    if(!this.loads.has(id)){
      const pending=this.run('desk_checked_session',{p_session_id:id}).finally(()=>this.loads.delete(id));
      this.loads.set(id,pending);
    }
    const state=await this.loads.get(id);if(location.hash==='#practice/'+id)this.adopt(state);
  }
  dispose(){this.lesson.leave();if(this.image)URL.revokeObjectURL(this.image);this.image=null;}
  async loadImage(){
    const file=this.session?.session.diagram_file_id;
    if(file===this.imageId&&this.image)return;
    if(this.image)URL.revokeObjectURL(this.image);
    this.image=null;this.imageId=file;if(!file)return;
    try{
      const {privateStudyImage}=await import('./study-diagrams.js');
      const url=await privateStudyImage(this.store.portal,file);
      if(this.active()&&this.session?.session.diagram_file_id===file)this.image=url;else URL.revokeObjectURL(url);
    }catch{this.problem='The diagram could not load. Retry to see its labels.';}
  }
  get item(){return this.session?.items.find(i=>!i.answered_at&&!i.skipped_at&&this.session.cards.some(c=>c.id===i.review_card_id));}
  get card(){return this.session?.cards.find(c=>c.id===this.item?.review_card_id);}
  input(value){if(this.item&&!this.advice&&!this.pending){this.drafts.set('response-'+this.item.id,{response:value});this.sessionDrafts.write(this);}}
  render(classes,eligible){
    const st=this.session;if(!st)return '';
    const session=st.session,course=classes.find(c=>c.id===session.class_id);
    const back=route('class/'+session.class_id,'Class notebook','left');
    if(!supported.has(session.method))return empty('Continue this session in the classic portal','Your saved session is available in Study.',`<a class="button secondary" href="portal.html?classic=1">Classic portal</a>`);
    const f=this.feedback,item=this.item,card=this.card,done=st.items.filter(i=>i.answered_at).length,total=st.items.filter(i=>!i.skipped_at).length;
    const disabled=this.busy||this.pending?'disabled':'';

    const compare=this.advice?`<div class="feedback"><h3>Compare your answer</h3><p>${esc(this.advice.advice.feedback)}</p><p><strong>Study answer</strong> ${esc(item?.presentation==='label'?card.term:card.answer)}</p><div class="actions">${Object.keys(ratings).map(r=>btn('practice-rate',r==='missed'?'Incorrect':ratings[r],'secondary','',`data-rating="${r}" ${disabled}`)).join('')}</div></div>`:'';
    let inner;
    if(f){
      const correctable=['partly','missed'].includes(f.check?.automatic_rating)&&!f.check.corrected_at;
      inner=`<section class="question-panel"><header class="progress-head"><span>Answer saved</span><span>${done} of ${total}</span></header>${bar(done,total)}<h2 class="question">${esc(f.question)}</h2><div class="feedback ${esc(f.rating)}"><div class="feedback-heading">${icon(f.rating==='knew'?'check':'sprout')}<h3>${esc(f.self?{knew:'Recalled',partly:'Almost',missed:'Review again'}[f.rating]:ratings[f.rating])}</h3></div>${f.message?`<p>${esc(f.message)}</p>`:''}<p class="reference"><strong>Study answer</strong> ${esc(f.answer)}</p>${f.evidence?`<blockquote>${esc(f.evidence)}</blockquote>`:''}${correctable?btn('practice-correct','I was correct','link'):''}</div><footer class="question-foot"><span>${f.date?'Next review · '+esc(f.date):'Review schedule saved'}</span>${btn('practice-next',item?'Next question':'View results','primary','arrow')}</footer></section>`;
    }else if(!item&&done===0){
      inner='<section class="question-panel"><h2>No questions ready for this set</h2><p>Check the source material or choose another set. Your review schedule was preserved.</p>'+back+'</section>';
    }else if(!item||session.status!=='active'){
      const summary=latestConceptOutcomes(st.items);
      inner=`<section class="finish-panel"><div class="finish-icon">${icon('check',32)}</div><p class="eyebrow">Session complete</p><h2>${session.method==='feynman'?'Teaching summary':session.method==='blurting'?'Recall complete':'Practice complete'}.</h2><div class="summary-nums"><div><b>${summary.concepts}</b>Reviewed</div><div><b>${summary.knew}</b>Recalled</div><div><b>${summary.missed+summary.partly}</b>To revisit</div></div>${back}</section>`;
    }else if(item.presentation!=='label'&&missingContext(card.prompt||card.term,card.answer)){
      inner='<section class="question-panel"><h2>This question needs more information.</h2><p>You can skip it without affecting your review schedule.</p>'+btn('practice-context','Continue practice','primary','arrow')+'</section>';
    }else if(session.method==='diagram'){
      const markers=st.items.map(i=>`<span class="desk-marker ${i.id===item.id?'current':''}" style="left:${Number(i.label_x)}%;top:${Number(i.label_y)}%">${Number(i.position)}</span>`).join('');
      inner=`<section class="question-panel"><header class="progress-head"><span>${esc(session.diagram_title)}</span><span>${done} of ${total}</span></header>${bar(done,total)}${this.image?`<div class="desk-model"><img src="${esc(this.image)}" alt="Private diagram with numbered locations">${markers}</div><h2 class="question">Label location ${Number(item.position)}</h2><label class="field-label" for="desk-answer">Your label</label><input id="desk-answer" maxlength="160" autocomplete="off" value="${esc(this.drafts.get('response-'+item.id)?.response||'')}" ${this.advice?'readonly':disabled}>${compare||`<footer class="question-foot">${btn('practice-check','Check label','primary','arrow',disabled)}</footer>`}`:btn('practice-image','Retry diagram','secondary','flip')}</section>`;
    }else if(lessonNames[session.method]){
      inner=this.lesson.render(eligible,done,total);
    }else{
      const choices=item.presentation==='choice'?answerChoices(card,st.cards,item.id):[];
      const flash=item.presentation==='flashcard',response=this.drafts.get('response-'+item.id)?.response||'';
      const exercise=workedMath(card.prompt||card.term);
      const answer=flash?`<button class="flashcard ${this.flipped?'flipped':''}" data-do="practice-flip" aria-pressed="${!!this.flipped}"><span class="eyebrow">${this.flipped?'Answer':'Question'}</span><strong>${esc(this.flipped?card.answer:card.prompt||card.term)}</strong><small>${icon('flip',16)} Flip card</small></button>${this.flipped?`<div class="rate"><span>How did you do?</span>${['missed','partly','knew'].map((r,i)=>btn('practice-rate',['Again','Almost','Got it'][i],i===2?'primary':'secondary','',`data-rating="${r}" ${disabled}`)).join('')}</div>`:'<p class="hint">Recall the answer, then flip the card.</p>'}`:
        `<h2 class="question">${esc(exercise?.question||card.prompt||card.term)}</h2>${visualFigure(exercise,esc)}${choices.length?`<div class="choices">${choices.map((c,i)=>`<button class="choice ${i===this.choice?'chosen':''}" data-do="practice-choice" data-index="${i}" aria-pressed="${i===this.choice}" ${disabled}><span>${'ABCD'[i]}</span>${esc(c)}</button>`).join('')}</div>`:`<label class="field-label" for="desk-answer">Your answer</label><textarea id="desk-answer" rows="3" maxlength="4000" ${this.advice?'readonly':disabled} placeholder="Explain it in your own words…">${esc(response)}</textarea>`}
        ${this.advice?compare:`<footer class="question-foot"><span>${icon('book',16)} ${esc(course?.name||'Class')}</span>${btn('practice-check','Check answer','primary','arrow',disabled||(choices.length&&this.choice==null?'disabled':''))}</footer>`}`;
      inner=`<section class="question-panel"><header class="progress-head"><span>${flash?'Card':'Question'} ${done+1} of ${total}</span><span>${flash?'Active recall':choices.length?'Multiple choice':'Written response'}</span></header>${bar(done,total)}${answer}</section>`;
    if(this.jobId){const job=this.jobId;this.jobId=null;void this.run('smart_import_question_seen',{p_job:job,p_session:session.id}).catch(()=>{});}
    }
    return `<div class="practice-wrap"><div class="focus-top">${back}${tag(course?.name||'Study')}${eligible?askLauncher():''}</div><header class="practice-title"><div><p class="eyebrow">Practice session</p><h1>${esc(session.method.startsWith('quiz')?'Quiz':lessonNames[session.method]||methodNames[session.method])}</h1></div></header>${inner}<div class="save-note" role="status">${esc(this.problem||(this.busy?'Saving…':done+' '+(done===1?'answer':'answers')+' saved'))}</div>${this.pending&&!this.busy?btn('practice-retry','Retry save','secondary','flip'):''}</div>`;
  }
  async action(action,d){
    if(!this.active()||this.busy)return;
    if(action==='practice-context'){
      this.busy=true;try{const result=await this.run('desk_checked_session',{p_session_id:this.session.session.id});if(this.active())this.adopt(result);}finally{this.busy=false;if(this.active())this.draw();}return;
    }
    if(action==='practice-image'){await this.loadImage();if(this.image)this.problem='';this.draw();return;}
    if(action==='practice-retry'){if(this.pending)await this.save();return;}
    if(this.pending)return;
    if(action==='practice-correct'&&this.feedback){
      this.pending={rpc:'correct_typed_study_answer',args:{p_item_id:this.feedback.id,p_expected_version:this.feedback.version,p_request_key:crypto.randomUUID()},correction:true};
      return this.save();
    }
    if(action==='practice-next'){this.feedback=null;this.started=performance.now();this.draw();return;}
    const item=this.item,card=this.card;if(!item||!card)return;
    if(action.startsWith('practice-lesson-'))return this.lesson.action(action.slice('practice-lesson-'.length),d);
    if(action==='practice-flip'){this.flipped=!this.flipped;this.draw();return;}
    if(action==='practice-choice'){this.choice=Number(d.index);this.draw();return;}
    if(action!=='practice-check'&&action!=='practice-rate')return;
    if(item.presentation!=='label'&&missingContext(card.prompt||card.term,card.answer)){this.problem='This question needs more information. Reopen practice to continue without a grade.';this.draw();return;}
    const flash=item.presentation==='flashcard';
    const choices=item.presentation==='choice'?answerChoices(card,this.session.cards,item.id):[];
    const response=flash?null:choices.length?choices[this.choice]:this.drafts.get('response-'+item.id)?.response?.trim();
    if(!flash&&!response){this.problem='Enter your answer first.';this.draw();return;}
    let advice=this.advice,rating=d.rating;
    if(!flash&&!choices.length&&!advice&&this.optIn&&!(workedMath(card.prompt||card.term)&&mathResponse(card.answer,card.accepted_answers,response)!==null)&&checkStudyItem(card,item,this.session.session,response)!=='knew'){
      this.busy=true;this.problem='Checking the meaning against your study material…';this.draw();
      try{
        const {data,error}=await this.store.portal.client.functions.invoke('smart-import',{body:{action:'grade_written',student:this.store.student.id,item:item.id,version:card.row_version,response,deidentified:true},signal:AbortSignal.timeout(50000)});
        if(!this.active()||this.item?.id!==item.id)return;
        if(error||!['local','ready'].includes(data?.status))throw Error('Meaning check unavailable. Your answer is still here. Retry the meaning check.');
        if(data.status==='ready'){
          advice=this.advice=data;rating=fromVerdict[data.advice.verdict];
          if(!rating){this.problem='Choose how the answer should count.';this.draw();return;}
        }
      }catch(e){if(this.active()){this.problem=e.message;this.draw();}return;}
      finally{this.busy=false;if(this.active())this.draw();}
    }
    const session=this.session.session;
    this.pending={rpc:advice?'confirm_written_feedback':flash?'submit_study_attempt':'submit_typed_study_attempt',
      args:{...(advice?{p_job:advice.id,p_rating:rating}:{p_session_id:session.id,p_item_id:item.id,...(flash?{p_rating:rating}:{})}),p_response:response,p_elapsed_ms:Math.min(300000,Math.max(0,Math.round(performance.now()-this.started))),p_expected_version:card.row_version,p_request_key:crypto.randomUUID()},
      id:item.id,question:item.presentation==='label'?'Location '+item.position:card.prompt||card.term,answer:item.presentation==='label'?card.term:card.answer,advice:advice?.advice,flash};
    await this.save();
  }
  async save(){
    const job=this.pending;if(!job||this.busy)return;
    this.busy=true;this.problem='Saving…';this.draw();
    try{
      const result=await this.run(job.rpc,job.args);
      if(this.pending!==job)return;
      if(!result.session)throw Error('Your save could not be confirmed.');
      this.session=result;this.drafts.delete('response-'+job.id);this.sessionDrafts.write(this);
      if(job.correction)Object.assign(this.feedback,{rating:'knew',check:result.answer_check,message:'You marked this answer correct.',date:result.record?.next_review});
      else{
        const saved=result.items.find(i=>i.id===job.id);
        this.feedback={id:job.id,question:job.question,answer:job.answer,self:job.flash,rating:saved.rating,date:saved.next_review,check:result.answer_check,version:result.record?.row_version||result.cards.find(c=>c.id===saved.review_card_id)?.row_version,message:workedMath(job.question)?.steps||job.advice?.feedback,evidence:job.advice?.evidence};
      }
      this.pending=null;this.advice=null;this.choice=null;this.flipped=false;this.problem='';
      this.store.invalidate('review_cards');
    }catch(e){if(this.active()){this.problem=e.message;if(e.rejected){this.pending=null;this.problem+=' Reopen the session to refresh.';}}}
    finally{this.busy=false;if(this.active())this.draw();}
  }
}
