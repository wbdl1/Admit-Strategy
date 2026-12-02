import test from 'node:test';import assert from 'node:assert/strict';
import {studyModes,modesMarkup,boxesMarkup,studyHubMarkup,outcomeMarkup,classroomMarkup,classroomQuestion,conceptDebrief} from '../src/study-vision.js';
test('all owner-requested modes are visible named destinations, not dropdown options',()=>{const html=modesMarkup('boxes');for(const name of ['Flashcards','Quiz','Learn','Blurting','Models','Feynman / Teach','Boxes','Weak Points'])assert.ok(html.includes(name));assert.equal(studyModes.length,6);assert.ok(!html.includes('<select'));assert.match(html,/Choose how to study/);});
test('Boxes show all five stages, safe context and drag-equivalent schedule control',()=>{const html=boxesMarkup([{id:'a',term:'<ATP>',unit_id:'u',box:1,next_review:'2026-10-18',last_rating:'missed'}],[{id:'u',name:'Cells'}],'2026-10-17');for(let n=1;n<=5;n++)assert.ok(html.includes(`Box ${n}`));assert.match(html,/draggable="true"/);assert.match(html,/Move to Box/);assert.match(html,/Cells/);assert.match(html,/Last result: Didn’t know/);assert.ok(html.includes('&lt;ATP&gt;'));assert.match(html,/2026-10-18/);assert.match(boxesMarkup([{id:'a',box:2}],[],'2026-10-17',true),/draggable="false"/);});
test('hub has a real class chooser and scoped canonical workspace',()=>{const html=studyHubMarkup({classes:[{id:'c1',name:'Biology'},{id:'c2',name:'Math'}]},'c2');assert.match(html,/data-study-class="c2"/);assert.match(studyHubMarkup({classes:[]}),/Add my first class/);});
test('confirmed outcome visibly connects Boxes, weakness and schedule',()=>{const html=outcomeMarkup({box:4},{box:1,last_rating:'missed',next_review:'2026-10-18'},'2026-10-17');assert.match(html,/Box 4 → Box 1/);assert.match(html,/Weak/);assert.match(html,/Review tomorrow/);assert.match(html,/Saved ✓/);});
test('classroom questions are interactive and debrief shows real missed concepts',()=>{const html=classroomMarkup([{id:'q',question:'Why?',answered_at:null}],'q');assert.match(html,/hand-raised/);assert.match(html,/data-study-action="ask-question"/);assert.match(html,/class="legs"/);const debrief=conceptDebrief({cards:[{id:'a',term:'ATP'}],items:[{review_card_id:'a',answered_at:'now',rating:'missed',resulting_box:1,next_review:'2026-10-18'}],prompts:[{question:'Why ATP?',response:'Not sure',self_rating:'missed'}]});assert.match(debrief,/ATP/);assert.match(debrief,/Not sure/);});

test('the classroom asks saved questions directly and preserves authored prompts and terms',()=>{
 const term='What causes tidal motion?';
 const original='What does '+term+' mean? Can you explain it simply?';
 assert.equal(classroomQuestion({source:'template',question:original}),term);
 assert.equal(classroomQuestion({source:'student',question:original}),original);
 const follow='Why is '+term+' important? Show an example or explain how it connects to the next step.';
 assert.match(classroomQuestion({source:'template',question:follow}),/^What causes tidal motion\? Give an example/);
 const vocabulary='What does gravity mean? Can you explain it simply?';
 assert.equal(classroomQuestion({source:'template',question:vocabulary}),vocabulary);
});
