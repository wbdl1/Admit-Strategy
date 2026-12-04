import test from 'node:test';
import assert from 'node:assert/strict';
import {assessmentSuggestion,assessmentProposal,confirmAssessment} from '../src/desk-assessment-setup.js';

const subject={id:'biology',name:'Biology'};
const suggest=(goal,ctx={subject})=>assessmentSuggestion(goal,ctx,'2026-12-04');
const draft=suggest('I have a Biology summative on cell transport next Friday.');

test('a described assessment proposes its stated topic, class and upcoming Qatar date',()=>{
  assert.deepEqual(draft,{name:'Cell transport summative',kind:'summative',class_id:'biology',due_date:'2026-12-11'});
  assert.equal(suggest('Biology test tomorrow').due_date,'2026-12-05');
  assert.equal(suggest('Biology quiz today').due_date,'2026-12-04');
  assert.equal(suggest('A quiz on 2026-12-22',{}).class_id,'');
  assert.equal(suggest('A quiz on 2026-12-22',{}).due_date,'2026-12-22');
});
test('ambiguous dates need input and named saved assessments do not generate new proposals',()=>{
  for(const goal of ['Biology test Friday or Monday','Biology quiz maybe tomorrow','Biology exam 2026-02-31','Biology test last term','Biology test 2026-12-01'])assert.equal(suggest(goal).due_date,'');
  for(const goal of ['I have notes for Biology','The Biology test was cancelled','I have a quiz and an exam'])assert.equal(suggest(goal),null);
  assert.equal(suggest('Biology test tomorrow',{subject,assessment:{id:'existing'}}),null);
});
test('the proposal escapes text and offers matching calendar alternatives in the specified class',()=>{
  const e={...draft,id:'exam',name:'Cell <transport>',status:'upcoming',classification_status:'confirmed'};
  const html=assessmentProposal(draft,[subject],[e,{...e,id:'other',class_id:'math',name:'Wrong class'}]);
  assert.match(html,/Use Cell &lt;transport&gt;/);assert.doesNotMatch(html,/Wrong class/);
  assert.match(html,/Confirm assessment/);assert.match(html,/Just prepare practice/);
});
test('retry after a dropped receipt reuses the saved assessment and concurrent submissions target one ID',async()=>{
  const rows=[],ids=[];
  let fail=true;
  const store={student:{id:'a'},canEdit:true,assertOpen(){},invalidate(){},rows:async()=>[...rows],mutation:()=>({args:{}}),async save(job){
    ids.push(job.args.p_record_id);
    if(rows.length)throw Object.assign(new Error('Conflict'),{code:'23505'});
    const record={id:job.args.p_record_id,...draft,status:'upcoming',classification_status:'confirmed'};
    rows.push(record);if(fail)throw Error('interrupted');return {record};
  }};
  await assert.rejects(confirmAssessment(store,draft),/interrupted/);
  assert.equal((await confirmAssessment(store,draft)).id,rows[0].id);
  rows.length=0;fail=false;
  const [a,b]=await Promise.all([confirmAssessment(store,draft),confirmAssessment(store,draft)]);
  assert.equal(a.id,b.id);assert.equal(rows.length,1);assert.equal(new Set(ids).size,1);
  store.canEdit=false;await assert.rejects(confirmAssessment(store,draft),/read-only/);
});
