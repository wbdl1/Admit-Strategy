import test from 'node:test';
import assert from 'node:assert/strict';
import {StudySessionDrafts,clearOtherStudyDrafts} from '../src/study-session-draft.js';

const storage=()=>{const data=new Map();return {get length(){return data.size;},key:i=>[...data.keys()][i],setItem:(k,v)=>data.set(k,v),getItem:k=>data.get(k)||null,removeItem:k=>data.delete(k)};};
function study(method='quiz_written'){
 return {drafts:new Map(),session:{session:{id:'session',status:'active',method,row_version:1},cards:[{id:'card',row_version:2}],items:[{id:'item',review_card_id:'card'}],prompts:[{id:'question',row_version:3}]}};
}
test('written draft survives a reload for the same authorized item without restoring consent or answered items',()=>{
 const tab=storage(),drafts=new StudySessionDrafts('owner','student',tab),s=study();s.drafts.set('response-item',{response:'My wording',meaning:'on'});drafts.write(s);
 const again=study();drafts.restore(again);assert.deepEqual(again.drafts.get('response-item'),{response:'My wording'});
 const foreign=study();new StudySessionDrafts('owner','different',tab).restore(foreign);assert.equal(foreign.drafts.size,0);
 again.drafts.clear();again.session.items[0].answered_at='now';drafts.restore(again);assert.equal(again.drafts.size,0);
 again.session.session.status='completed';drafts.write(again);assert.equal(tab.length,0);
});
test('Teach It resumes an unfinished hand-raise, protects a newer explanation and clears prior actor drafts',()=>{
 const tab=storage(),drafts=new StudySessionDrafts('owner','student',tab),s=study('feynman');s.questionId='question';
 s.drafts.set('reflection-session',{reflection:'My lesson'});s.drafts.set('teaching-response-question',{response:'An example',rating:'partly'});drafts.write(s);
 const again=study('feynman');again.session.session.row_version=2;drafts.restore(again);
 assert.equal(again.recoveredText,'My lesson');assert.equal(again.drafts.has('reflection-session'),false);
 assert.equal(again.questionId,'question');assert.equal(again.teachingStep,'questions');assert.equal(again.drafts.get('teaching-response-question').response,'An example');
 clearOtherStudyDrafts('other',tab);assert.equal(tab.length,0);
});
