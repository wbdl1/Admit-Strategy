import test from 'node:test';
import assert from 'node:assert/strict';
import {DeskData} from '../src/desk-data.js';
import {classesView,classView} from '../src/desk-views.js';

function desk(active=()=>true){
  return new DeskData({}, {id:'student'}, {can_edit:true},active,()=>{});
}
test('concurrent reads share one request; a save invalidates all projections of the table',async()=>{
  const store=desk(),reads=[];
  store.readPages=async(table,classId)=>{reads.push([table,classId]);return [];};
  await Promise.all([store.rows('study_units'),store.rows('study_units'),store.rows('study_units','class-a')]);
  assert.equal(reads.length,2);
  store.portal.rpc=async()=>({ok:true});
  await store.save(store.mutation('study_units',{id:'unit',row_version:7},{name:'Membranes'}));
  await Promise.all([store.rows('study_units'),store.rows('study_units','class-a')]);
  assert.equal(reads.length,4);
});
test('failed reads remain retryable; a closed workspace cannot deliver a pending page',async()=>{
  let open=true;
  const store=desk(()=>open),q={select(){return this;},eq(){return this;},is(){return this;},order(){return this;},limit(){return this;}};
  store.portal.client={from:()=>q};
  store.portal.result=async()=>{throw Error('offline');};
  await assert.rejects(store.rows('classes'),/offline/);
  store.portal.result=async()=>{open=false;return [{id:'class'}];};
  await assert.rejects(store.rows('classes'),/closed/);
});
test('retry replays the original request key, version and payload; unit terms use the canonical importer',async()=>{
  const store=desk(),calls=[];
  store.portal.rpc=async(...args)=>{calls.push(args);if(calls.length===1)throw Error('response interrupted');return {ok:true};};
  const job=store.mutation('classes',{id:'class',row_version:3},{name:'Biology'});
  await assert.rejects(store.save(job));await store.save(job);
  assert.deepEqual(calls[0],calls[1]);assert.equal(job.args.p_expected_version,3);
  const term=store.mutation('review_cards',null,{unit_id:'unit',term:'Osmosis',answer:'Net movement of water.'});
  assert.equal(term.rpc,'import_study_items');assert.equal(term.args.p_unit_id,'unit');
  assert.equal(store.mutation('study_materials',{id:'m',file_id:'f'},null,{archive:true}).rpc,'archive_file');
  store.canEdit=false;await assert.rejects(store.save(job),/read-only/);
});
test('renders escaped academic content and only lists actual assessment-linked units',()=>{
  const course={id:'aa',name:'Biology <1>'},exam={id:'e',class_id:'aa',name:'Summative',due_date:'2026-12-11'};
  const units=[{id:'first',name:'Cell transport',class_id:'aa'},{id:'other',name:'Unrelated unit',class_id:'aa'}];
  assert.match(classesView({classes:[course],units,exams:[],write:false}),/Biology &lt;1&gt;/);
  const html=classView({course,exam,units,cards:[{unit_id:'first',id:'c',term:'Osmosis',answer:'Water'}],exams:[exam],materials:[],links:[{assessment_id:'e',unit_id:'first'}],write:false});
  assert.match(html,/Osmosis/);assert.doesNotMatch(html,/Unrelated unit|data-do="edit"|data-do="upload"/);
});
