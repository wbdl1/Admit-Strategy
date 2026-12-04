import test from 'node:test';
import assert from 'node:assert/strict';
import {DeskPractice} from '../src/desk-practice.js';
import {setupContext,todayView} from '../src/desk-today.js';

function fixture(){
  const session={id:'s',student_id:'student',actor_profile_id:'profile',class_id:'class',method:'quiz_written',status:'active',checking_mode:'normal'};
  const item={id:'i',review_card_id:'card',presentation:'written',position:1};
  const card={id:'card',term:'Diffusion',answer:'Movement down a concentration gradient.',row_version:2};
  const initial={session,items:[item],cards:[card]};
  const calls=[],store={student:{id:'student',profile_id:'profile'},canEdit:true,active:()=>true,invalidate(){},portal:{client:{functions:{invoke(){throw Error('Unexpected paid operation');}}},rpc:async(name,args)=>{
    calls.push([name,args]);
    return {session:{...session,status:'completed'},items:[{...item,answered_at:'today',rating:args.p_rating||'knew',next_review:'2026-12-08'}],cards:[card],record:{...card,row_version:3},answer_check:{automatic_rating:args.p_rating||'knew'}};
  }}};
  const p=new DeskPractice(store,'actor',{},()=>{});p.adopt(initial);
  return {p,store,initial,calls};
}
test('an exact answer uses the canonical checker even with meaning feedback enabled',async()=>{
  const {p,calls}=fixture();p.optIn=true;p.input(p.card.answer);await p.action('practice-check',{});
  assert.equal(calls[0][0],'submit_typed_study_attempt');assert.equal(p.feedback.rating,'knew');
});
test('an ambiguous grade waits for the student; a supported grade is saved once',async()=>{
  for(const verdict of ['uncertain','correct']){
    const {p,store,calls}=fixture();let paid=0;
    store.portal.client.functions.invoke=async()=>{paid++;return {data:{status:'ready',id:'job',advice:{verdict,feedback:'Compare the direction.',evidence:'Source sentence.'}}};};
    p.optIn=true;p.input('Particles spread out from a crowded area.');await p.action('practice-check',{});
    if(verdict==='uncertain'){assert.equal(calls.length,0);p.input('Changed after grading');await p.action('practice-rate',{rating:'partly'});}
    assert.equal(calls.length,1);assert.equal(calls[0][0],'confirm_written_feedback');assert.equal(calls[0][1].p_response,'Particles spread out from a crowded area.');
    assert.equal(paid,1);assert.equal(p.feedback.rating,verdict==='correct'?'knew':'partly');
  }
});
test('a lost save response retries the same operation and never advances unconfirmed work',async()=>{
  const {p,store,calls}=fixture();const save=store.portal.rpc;let first;
  store.portal.rpc=async(name,args)=>{if(!first){first=args;throw Error('Connection interrupted.');}return save(name,args);};
  p.input(p.card.answer);await p.action('practice-check',{});assert.ok(p.pending);assert.equal(p.item.id,'i');assert.equal(p.feedback,null);
  await p.action('practice-retry',{});assert.deepEqual(calls[0][1],first);assert.equal(p.pending,null);
});
test('a direct session URL cannot adopt another workspace or actor',()=>{
  const {p,initial}=fixture();
  for(const changed of [{student_id:'other'},{actor_profile_id:'another'}])assert.throws(()=>p.adopt({...initial,session:{...initial.session,...changed}}),/another workspace/);
});
test('Today uses actual assessment relationships and safe data when AI is unavailable',()=>{
  const cls=[{id:'aa',name:'Biology'}],exam={id:'e',class_id:'aa',name:'Transport test',due_date:'2099-01-15',status:'upcoming',classification_status:'confirmed'};
  assert.equal(setupContext('Biology Transport test',cls,[exam]).assessment.id,'e');
  const html=todayView({classes:cls,exams:[exam],write:true,eligible:false,overview:{activity:{answers_7d:7,concepts_7d:4,days_7d:2}},identity:'Synthetic'}, {});
  assert.match(html,/7 <span>answers/);assert.match(html,/4 concepts · 2 study days/);assert.doesNotMatch(html,/Send study request|sample guide/i);
});
