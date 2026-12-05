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

import {excerptSections,suggestedAssessment,MAX_SOURCE_BYTES} from '../src/import-context.js';
import {materialTitle} from '../src/material-picker.js';

test('large school files have a separate byte limit from excerpts',()=>{
  assert.equal(MAX_SOURCE_BYTES,20971520);
  const pages=Array.from({length:30},(_,i)=>({locator:'Page '+(i+1),text:'é'.repeat(14000)}));
  const excerpt=excerptSections(pages,4);
  assert.equal(excerpt[0].locator,'Page 5');
  assert.ok(new TextEncoder().encode(JSON.stringify(excerpt)).length<=19500);
  assert.equal(pages[4].text.length,14000);
});
test('suggest only an unambiguous topic match and keep internal file IDs out of headings',()=>{
  const tests=[{id:'a',name:'Study guide',topics:'membranes'},{id:'b',name:'Quiz',topics:'respiration'}];
  assert.equal(suggestedAssessment(tests,'Membranes','study guide'),'a');
  assert.equal(suggestedAssessment(tests,'Study guide','Quiz'),'');
  assert.equal(suggestedAssessment(tests,'Membranes and respiration',''),'');
  assert.equal(materialTitle('00112233-0000-4000-a555-123456781234.pdf'),'Study document');
  assert.equal(materialTitle('Cell transport.pdf'),'Cell transport.pdf');
});
