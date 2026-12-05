import test from 'node:test';
import assert from 'node:assert/strict';
import {PreviewService,recallFeedback} from './demo-service.js';

test('empty workspace writes only on confirmation and reuses its confirmation receipt',()=>{
 const service=new PreviewService();service.reset(true);
 const draft=service.prepare({courseId:'bio',fileName:'Cell notes.pdf',assessmentName:'Cell transport summative',dueDate:'2026-10-16'});
 assert.equal(service.classes.length,0);assert.equal(service.cards.length,0);
 const request={p_job:draft.id,p_class:'Biology',p_unit:'Cell transport',p_items:[0,1],p_assessment_name:'Cell transport summative',p_due_date:'2026-10-16'};
 const approved=service.confirm(request);assert.deepEqual(service.confirm(request),approved);
 assert.deepEqual([service.classes.length,service.units.length,service.assessments.length,service.cards.length,service.materials.length],[1,1,1,2,1]);
});
test('correcting an answer updates the same attempt and the corresponding review box',()=>{
 const service=new PreviewService(),s=service.start({p_class_id:'bio',p_method:'quiz'}),c=service.cards[0];
 service.submit(s.session,s.items[0],c,'missed');assert.ok(service.weak.includes(c));
 service.submit(s.session,s.items[0],c,'knew');assert.equal(service.attempts.length,1);assert.equal(c.box,2);assert.ok(!service.weak.includes(c));assert.equal(service.summary(s).knew,1);
});
test('sample recall separates missing ideas from misconceptions',()=>{
 const card=new PreviewService().cards[0];
 const partial=recallFeedback(card,'The cell swells.');assert.equal(partial.rating,'partly');assert.ok(partial.missing.length);
 assert.equal(recallFeedback(card,'It shrinks when the water leaves.').rating,'missed');
 assert.equal(recallFeedback(card,'Water enters the cell by osmosis and the cell swells.').rating,'knew');
});
