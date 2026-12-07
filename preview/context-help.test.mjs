import test from 'node:test';
import assert from 'node:assert/strict';
import {PreviewService} from './demo-service.js';
import {helpContext,unitInvitation} from './context-help.js';

test('assessment opens on a review question from its unit and uses only that unit’s materials',()=>{
  const service=new PreviewService();
  const ctx=helpContext(service,null,'assessment','geo-exam','bio-unit');
  assert.equal(ctx.unit,'River landscapes');
  assert.equal(ctx.activities[0].card.term,'Outer bend erosion');
  assert.match(unitInvitation(ctx),/meander/);
  assert.ok(ctx.activities.every(a=>a.card.unit_id==='geo-unit'));
  service.units.push({id:'dry',class_id:'geo',name:'Desert landscapes'});
  const empty=helpContext(service,null,'class','geo','dry');
  assert.equal(empty.activities.length,0);assert.equal(empty.source,undefined);assert.equal(empty.exam,undefined);
  assert.equal(unitInvitation(empty),'');
});
test('active learning follows the current question and switches away from hint-only mode after feedback',()=>{
  const service=new PreviewService(),run=service.start({p_class_id:'bio',p_method:'learn'});
  run.method='learn';run.index=1;
  const active=helpContext(service,run,'learn');
  assert.equal(active.activities[0].card.id,run.items[1].review_card_id);
  assert.equal(active.recalling,true);run.feedback={rating:'knew'};
  assert.equal(helpContext(service,run,'learn').recalling,false);
});
