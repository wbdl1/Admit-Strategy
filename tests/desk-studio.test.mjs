import test from 'node:test';
import assert from 'node:assert/strict';
import {studioCards,studioView} from '../src/desk-studio.js';
import {classView} from '../src/desk-views.js';
test('all six approved methods are visible on a notebook and on the studio',()=>{
 const ctx={course:{id:'a1',name:'Biology'},units:[{id:'u',name:'Cells'}],unitId:'u',cards:[{unit_id:'u',term:'Cell',answer:'Basic living unit'}],materials:[],exams:[],write:true,eligible:true};
 const scoped=classView(ctx);
 for(const label of ['Quiz','Learn','Flashcards','Teach It','Guided Recall','Models']){
  for(const html of [scoped,studioCards()])assert.ok(html.includes('<h2>'+label+'</h2>'));
 }
 assert.doesNotMatch(scoped,/summary>Study mode/);
 assert.match(scoped,/Study this unit/);
});
test('studio keeps unavailable methods and empty material honest',()=>{
 const ctx={classes:[],write:true,eligible:false};
 assert.match(studioView('teach',ctx),/AI feedback is unavailable/);
 assert.match(studioView('learn',ctx),/Add your first study material/);
 assert.match(studioView('models',{...ctx,course:{id:'a',name:'Math'}}),/No saved models/);
});
