import test from 'node:test';
import assert from 'node:assert/strict';
import {findSetupContext} from '../src/today-setup.js';

const bio={id:'bio',name:'Biology'},history={id:'hist',name:'History'};
const assessment={id:'exam',name:'Cell transport',classId:bio.id,date:'2026-12-08',status:'Upcoming',classificationStatus:'Confirmed'};
const data={classes:[bio,history],assessments:[assessment]};
const match=(goal,workspace=data)=>findSetupContext(goal,workspace,'2026-12-03');

test('a named upcoming assessment supplies its class without assigning a guessed date',()=>{
  assert.deepEqual(match('CELL TRANSPORT exam next Friday.'),{subject:bio,assessment});
  assert.equal(match('Biology summative next Friday').assessment,null);
  assert.equal(match('Biology summative next Friday').subject,bio);
});
test('ambiguous names, partial words and mismatched, historical or unconfirmed assessments do not link',()=>{
  assert.equal(match('microbiology review').subject,null);
  assert.equal(match('History and Biology').subject,null);
  assert.equal(match('History cell transport').assessment,null);
  for(const change of [{date:'2026-12-01'},{classificationStatus:'Pending'},{archivedAt:'2026-12-01'}])
    assert.equal(match('cell transport',{...data,assessments:[{...assessment,...change}]}).assessment,null);
  assert.equal(match('cell transport',{...data,assessments:[assessment,{...assessment,id:'second'}]}).assessment,null);
});
