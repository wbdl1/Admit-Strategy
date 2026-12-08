import {art,attrs,btn,esc,icon} from '../preview/ui.js';

import {checkAnswer} from './study-checking.js';

const ratingFor={correct:'knew',partly_correct:'partly',incorrect:'missed'};
export const lessonNames={feynman:'Teach It',blurting:'Guided Recall'};
export class DeskLesson{
  constructor(practice){this.practice=practice;this.token=0;}
  leave(){
    this.token++;this.focused=false;globalThis.document?.body.classList.remove('desk-classroom-full');this.recorder?.stop(true);this.recorder=null;this.clip=null;this.working='';
  }
  render(eligible,done,total){
    const p=this.practice,teach=p.session.session.method==='feynman',item=p.item;
    if(!eligible)return '<section class="question-panel"><h2>AI practice is unavailable</h2><p>Your saved session is available in the classic portal.</p><a href="portal.html?classic=1" class="button secondary">Open classic portal</a></section>';
    const turn=this.turn(),next=turn?.advice,answer=p.drafts.get('response-'+item.id)?.response||'';
    const locked=p.busy||!!p.pending||!!this.working;
    const field='<label class="field-label" for="desk-answer">'+(next?'Your reply':teach?'Your explanation':'What do you remember?')+'</label><textarea id="desk-answer" rows="3" maxlength="3200" '+(locked||p.advice?'readonly':'')+'>'+esc(answer)+'</textarea>';
    const controls=p.advice?`<div class="feedback"><h3>Compare your answer</h3><p>${esc(p.advice.advice.feedback)}</p><p>${esc(p.card.answer)}</p><div class="actions">${[['missed','Review again'],['partly','Partly correct'],['knew','I was correct']].map(([rating,label])=>btn('practice-lesson-rate',label,'secondary','',attrs({rating}))).join('')}</div></div>`:
      `<div class="teach-tools">${teach&&p.voiceEnabled?btn('practice-lesson-record',this.recorder?'Stop recording':'Record',this.recorder?'mic recording':'mic','mic',locked?'disabled':''):''}${btn('practice-lesson-send',next?'Answer student':teach?'Invite a question':'Check recall','primary','arrow',locked||this.recorder?'disabled':'')}</div>`;
    const voice=teach&&p.voiceEnabled&&!p.advice?`<details><summary>Voice options</summary><label class="field-label">Choose a recording <input type="file" accept="audio/*" data-lesson-audio ${locked?'disabled':''}></label><small>Up to 30 seconds. You can edit the transcript before teaching.</small></details>`:'';
    const clip=this.clip?`<div class="actions">${btn('practice-lesson-transcribe','Transcribe recording','secondary','mic',locked?'disabled':'')}${btn('practice-lesson-discard','Discard','link','',locked?'disabled':'')}</div>`:'';
    const status=this.working|| (this.recorder?'Recording · stops at 30 seconds':this.clip?'Recording ready. Transcribe to send it to OpenAI.':'');
    const body=`<div class="section-line"><span class="eyebrow">${teach?'Virtual classroom':'Recall practice'}</span><span class="scope">${done+1} of ${total}</span></div><h2>${teach?(next?'A classmate has a question':'Teach the class'):esc(p.card.prompt||p.card.term)}</h2>
      ${next?`<div class="student-speech"><span class="avatar small">${icon('hand',16)}</span><div><strong>Classmate</strong><p>${esc(next.followup)}</p></div></div><p>${esc(next.feedback)}</p>`:teach?`<p>Explain in your own words · ${esc(p.card.prompt||p.card.term)}</p>`:''}${field}${controls}${clip}<p role="status">${esc(status)}</p>${voice}<small class="hint">Owner beta · Send only de-identified schoolwork and explanations to OpenAI.</small>`;
    if(!teach)return '<section class="question-panel">'+body+'</section>';
    return `<section class="classroom" id="classroom-stage"><div class="scene"><div class="scene-caption">${icon('people',16)} Virtual classroom</div>${art('classroom','Classmates seated at their desks',attrs({raised:next?2:-1,topic:p.card.term.length<=24?p.card.term:'Teach the class'}))}</div><div class="classroom-body">${btn('practice-lesson-full',this.focused?'Exit fullscreen':'Fullscreen','link','full')}${body}</div></section>`;
  }
  turn(){const value=this.practice.drafts.get('lesson-'+this.practice.item?.id)?.turn;try{return JSON.parse(value||'null');}catch{return null;}}
  choose(blob){this.clip=blob;this.practice.draw();}
  async action(action,d){
    const p=this.practice,item=p.item,card=p.card;
    const token=this.token,valid=()=>this.token===token&&p.active()&&p.item?.id===item.id;
    if(action==='full'){
      const target=document.querySelector('main');this.focused=!this.focused;
      document.body.classList.toggle('desk-classroom-full',this.focused);
      if(document.fullscreenElement)await document.exitFullscreen();
      else if(this.focused&&target.requestFullscreen)await target.requestFullscreen().catch(()=>{});
      p.draw();return;
    }
    if(this.working)return;
    if(['record','transcribe'].includes(action)&&!p.voiceEnabled){this.working='';return;}
    if(action==='discard'){this.choose(null);return;}
    if(action==='record'&&this.recorder){this.recorder.stop();return;}
    const invoke=async(kind,fields)=>{
      const {data,error}=await p.store.portal.client.functions.invoke('smart-import'+(kind==='voice'?'?voice=1':''),{body:{action:kind,student:p.store.student.id,item:item.id,version:card.row_version,deidentified:true,...fields},signal:AbortSignal.timeout(50000)});
      if(!valid())return;
      if(error){let message;try{message=(await error.context?.json()).error;}catch{}throw Error(message||'The request could not be completed. Your draft is saved.');}
      if(data?.status!=='ready')throw Error('This request has no completed result. Your draft is saved.');
      return data;
    };
    try{
      p.problem='';
      if(action==='record'){
        this.working='Waiting for microphone access…';p.draw();
        const {startRecording}=await import('./desk-recorder.js');
        if(valid())this.recorder=await startRecording(blob=>{this.recorder=null;if(!blob)p.problem='Recording failed. Try again or type.';this.choose(blob);},valid);
      }else if(action==='transcribe'&&this.clip){
        this.working='Transcribing…';p.draw();
        const {recordingPayload}=await import('./desk-recorder.js');
        const audio=await recordingPayload(this.clip);if(!valid())return;
        const result=await invoke('voice',{audio});if(!result)return;
        const previous=p.drafts.get('response-'+item.id)?.response||'';
        const combined=[previous,result.advice.transcript].filter(Boolean).join(' ');
        if(new TextEncoder().encode(combined).length>3200)throw Error('Make room in your explanation before adding the transcript.');
        p.input(combined);this.clip=null;p.problem='Transcript added. You can edit it.';
      }else if(action==='send'||action==='rate'){
        const response=p.drafts.get('response-'+item.id)?.response?.trim();
        if(!response||new TextEncoder().encode(response).length>3200)throw Error('Enter a short explanation first (up to 3,200 bytes).');
        const turn=this.turn(),kind=p.session.session.method==='blurting'?'recall':turn?'reply':'teach';
        const elapsed=Math.min(300000,Math.round(performance.now()-p.started));
        if(kind==='recall'&&!p.advice&&checkAnswer({expected:card.answer,aliases:card.accepted_answers||[],response})==='knew'){
          p.pending={rpc:'submit_exact_recall',args:{p_session_id:p.session.session.id,p_item_id:item.id,p_response:response,p_elapsed_ms:elapsed,p_expected_version:card.row_version,p_request_key:crypto.randomUUID()},id:item.id,question:card.prompt||card.term,answer:card.answer};
          await p.save();return;
        }
        this.working='Reading your explanation…';p.draw();
        const result=p.advice||await invoke(kind,{response,...(turn?{parent:turn.id}:{})});if(!result||!valid())return;
        if(kind==='teach'){
          p.drafts.set('lesson-'+item.id,{turn:JSON.stringify({id:result.id,advice:{followup:result.advice.followup,feedback:result.advice.feedback}})});
          p.input('');this.clip=null;
        }else{
          const rating=action==='rate'?d.rating:ratingFor[result.advice.verdict];
          if(!rating){p.advice=result;p.problem='The evidence is inconclusive. Choose how this answer should count.';return;}
          p.pending={rpc:'confirm_written_feedback',args:{p_job:result.id,p_rating:rating,p_response:response,p_elapsed_ms:elapsed,p_expected_version:card.row_version,p_request_key:crypto.randomUUID()},id:item.id,question:turn?.advice.followup||card.prompt||card.term,answer:card.answer,advice:result.advice};
          this.working='';await p.save();
        }
      }
    }catch(e){if(valid())p.problem=e.name==='NotAllowedError'?'Microphone access was declined. You can type or choose a recording.':e.message;}
    finally{if(this.token===token){this.working='';if(p.active())p.draw();}}
  }
}
