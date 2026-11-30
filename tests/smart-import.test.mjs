import test from 'node:test';
import assert from 'node:assert/strict';
import {answerChoices} from '../src/study-methods.js';
import {SmartImport} from '../src/smart-import.js';

test('reviewed choices and true/false use exactly the approved answers',()=>{
  const card={id:'a',unit_id:'unit',answer:'Water',accepted_answers:['H2O'],smart_distractors:['Salt','Protein','Glucose']};
  assert.deepEqual(answerChoices(card,[],'stable').sort(),['Glucose','Protein','Salt','Water']);
  assert.deepEqual(answerChoices({...card,smart_distractors:['Salt','H2O','Protein']},[]),[]);
  assert.deepEqual(answerChoices({...card,answer:'True',smart_distractors:['False']},[]).sort(),['False','True']);
  assert.deepEqual(answerChoices({...card,smart_distractors:[]},[]),[]);
});
test('changing the workspace invalidates open Smart Import callbacks',()=>{
  const portal={studentId:'first'};
  const workspace=new SmartImport({portal,isActive:()=>true});
  assert.equal(workspace.active(),true);
  portal.studentId='second';
  assert.equal(workspace.active(),false);
  workspace.dispose();
  portal.studentId='first';
  assert.equal(workspace.active(),false);
});
