import {nextReviewLabel} from './study-loop.js';
export const escapeStudy=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const e=escapeStudy;
export {strengthLabel,resultLabel} from './study-state.js';
import {strengthLabel,resultLabel} from './study-state.js';
export const studyModes=[
 ['flashcard','Flashcards','Recall terms quickly.','▤','vocabulary','Start Flashcards'],
 ['quiz','Quiz','Test yourself with written or multiple-choice questions.','?','checking what you know','Take a Quiz'],
 ['learn','Learn','Keep practicing until weak material improves.','↗','learning a whole unit','Start Learn'],
 ['blurting','Blurting','Write what you remember before seeing the material.','✎','deep recall','Start Blurting'],
 ['diagram','Models','Practice labeling diagrams and visual material.','◎','visual subjects','Practice a Model'],
 ['feynman','Feynman / Teach','Explain the topic as if you’re teaching a class.','♟','understanding difficult ideas','Teach the Class']
];
export const boxDescriptions=['Needs work','Learning','Improving','Strong','Strong'];
export function modesMarkup(){return `<section class="study-mode-section" aria-labelledby="study-methods-title"><h3 id="study-methods-title">Choose how to study</h3><div class="study-mode-grid">${studyModes.map(([id,title,description,icon,best,action])=>`<article class="study-mode-card"><span class="study-mode-icon" aria-hidden="true">${icon}</span><h4>${title}</h4><p>${description}</p><p class="study-best">Best for: ${best}</p><button type="button" class="btn secondary" data-study-action="mode" data-mode="${id}">${action}</button></article>`).join('')}</div></section><section class="study-learning-system" aria-label="Your learning system"><h3>Your learning system</h3><div class="study-system-links"><button type="button" data-study-action="mode" data-mode="boxes"><strong>Boxes</strong><span>When material comes back →</span></button><button type="button" data-study-action="mode" data-mode="weak"><strong>Weak Points</strong><span>What needs more practice →</span></button></div></section>`;}
export function studyHubMarkup(data,classId){const classes=(data.classes||[]).filter(c=>!c.archivedAt),suggested=data.studyOverview?.groups?.[0]?.class_id,chosen=classes.find(c=>c.id===(classId||suggested))||classes[0];return `<section class="portal-section study-hub"><div class="section-head"><h2>Study</h2><p>Learn and practice.</p></div>${chosen?`<div id="hub-study-${chosen.id}" data-study-workspace data-study-class="${chosen.id}"></div>`:`<div class="card"><h3>Choose what you’re learning</h3><p>Add a class, then terms or concepts to practice.</p><button class="btn" data-app-view="classes">Add my first class</button></div>`}</section>`;}
export function boxesMarkup(cards,units,today,readOnly=false){const groups=[1,2,3,4,5].map(box=>{
 const rows=cards.filter(c=>Number(c.box)===box&&!c.archived_at);
 return `<section class="study-box" data-box-drop="${box}" aria-label="Box ${box}"><h4>Box ${box} <span aria-label="${rows.length} concepts">${rows.length}</span></h4><p class="box-stage">${boxDescriptions[box-1]}${box<5?'<span aria-hidden="true"> →</span>':''}</p>${rows.map(c=>`<article class="box-concept" draggable="${!readOnly}" data-drag-card="${c.id}"><strong>${e(c.term)}</strong><p>${e(units.find(u=>u.id===c.unit_id)?.name||'Unfiled')}</p><span class="study-strength strength-${Number(c.box)}">${strengthLabel(c)}</span><p>Box ${box} · ${e(nextReviewLabel(c.next_review,today))}<br><time>${e(c.next_review||'First review')}</time></p><p class="muted">Last result: ${resultLabel(c.last_rating)}</p><button class="btn secondary" type="button" data-study-action="schedule" data-id="${c.id}" aria-label="Move ${e(c.term)} to Box or change review date" ${readOnly?'disabled':''}>Move to Box…</button></article>`).join('')||'<p class="empty">No concepts here yet</p>'}</section>`;
 });return `<section aria-label="Boxes and spaced repetition"><h3>Boxes</h3><p>Things you struggle with come back sooner. Things you remember move forward and return later.</p><p class="muted">Drag a concept or choose Move to Box… to change its Box or review date.</p><div class="study-boxes">${groups.join('')}</div></section>`;}
export function outcomeMarkup(before,after,today){return `<div class="study-effect" role="status"><strong>Saved ✓ · ${resultLabel(after.last_rating)}</strong><p>Box ${Number(before.box)} → Box ${Number(after.box)} · ${strengthLabel(after)}</p><p>${e(nextReviewLabel(after.next_review,today))} · ${e(after.next_review)}</p></div>`;}
export function classroomQuestion(prompt){
 const question=prompt.question;
 if(prompt.source!=='template')return question;
 const direct=/^What does (.+[?？]) mean\? Can you explain it simply\?$/su.exec(question);
 if(direct)return direct[1];
 const followUp=/^Why is (.+[?？]) important\? Show an example or explain how it connects to the next step\.$/su.exec(question);
 return followUp?followUp[1]+' Give an example or explain the reasoning behind your answer.':question;
}
export function classroomMarkup(prompts,selected,questions=true){const waiting=prompts.filter(p=>!p.answered_at).slice(0,5),students=waiting.length?waiting:prompts.slice(0,5);return `<div class="teaching-classroom"><div class="classroom-board"><span>You’re teaching the class</span><strong>Explain it simply. Use an example.</strong></div><div class="classroom-students">${students.map((p,i)=>`<button type="button" class="classroom-student student-${i} ${p.id===selected?'selected':''} ${questions&&!p.answered_at?'hand-raised':''}" ${questions?`data-study-action="ask-question" data-id="${p.id}"`:'disabled'} aria-label="Student ${i+1}${!questions?' is listening':p.answered_at?' — revisit question':' has a question'}"><span class="student-figure" aria-hidden="true"><i class="head"></i><i class="body"></i><i class="arm"></i><i class="legs"></i></span><span>${!questions?'Listening':p.answered_at?'Answered':'Hand raised'}</span></button>`).join('')}</div></div>`;}
export function conceptDebrief(state,before=[]){
 const last=new Map();for(const i of state.items)if(i.answered_at)last.set(i.review_card_id,i);
 const groups=[['knew','What you covered'],['partly','Partly covered'],['missed','What needs another explanation']];
 const questions=(state.prompts||[]).filter(p=>p.self_rating&&p.self_rating!=='knew');
 return `<div class="study-debrief">${groups.filter(([rating])=>[...last.values()].some(i=>i.rating===rating)).map(([rating,title])=>`<section><h5>${title}</h5><ul>${[...last.values()].filter(i=>i.rating===rating).map(i=>{const previous=before.find(c=>c.id===i.review_card_id);return `<li>${e(state.cards.find(c=>c.id===i.review_card_id)?.term||'Archived concept')} · Box ${previous?Number(previous.box)+' → ':''}${i.resulting_box} · Next review ${e(i.next_review)}</li>`;}).join('')}</ul></section>`).join('')}${questions.length?`<section><h5>Questions you struggled with</h5><ul>${questions.map(p=>`<li>${e(classroomQuestion(p))}<p>${e(p.response||'Could not explain yet')}</p></li>`).join('')}</ul></section>`:''}</div>`;
}
