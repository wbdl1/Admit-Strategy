import test from 'node:test';
import assert from 'node:assert/strict';
import {rememberDeskRoute,takeDeskDestination,accountIntent} from '../src/desk-entry.js';
import {AccountExperience} from '../src/account.js';

const portal='https://example.invalid/portal.html';
test('personal sign-in opens the desk before loading the classic workspace',async t=>{
  const previous=globalThis.location; t.after(()=>{if(previous)globalThis.location=previous;else delete globalThis.location;});
  let destination;
  globalThis.location={href:portal,replace:value=>destination=value};
  const owner={user:{id:'actor'},account:{profile_id:'profile'},show(){assert.fail('classic workspace started');}};
  await AccountExperience.prototype.openStudent.call(owner,{profile_id:'profile'});
  assert.equal(destination,'desk.html');
});
test('classic, booking, diagnosis and shared packs keep their selected workflows',()=>{
  for(const intent of ['classic=1','book=1','diagnosis=draft'])assert.equal(accountIntent(portal+'?'+intent,null),'classic');
  assert.equal(accountIntent(portal,'pack'),'classic');
  assert.equal(accountIntent(portal+'?account=1',null),'account');
  for(const intent of ['','?desk=1','?classic=0','?next=https://example.org'])assert.equal(accountIntent(portal+intent,null),'desk');
});
test('sign-in resumes validated desk screens once, inside this tab',t=>{
  const previous=globalThis.sessionStorage; t.after(()=>{if(previous)globalThis.sessionStorage=previous;else delete globalThis.sessionStorage;});
  const values=new Map();
  globalThis.sessionStorage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
  const id='12345678-abcd-abcd-abcd-123456789012';
  for(const hash of ['#today','#assessments','#weak','#boxes/5','#class/'+id+'/'+id,'#practice/'+id]){
    rememberDeskRoute(hash);assert.equal(takeDeskDestination(),'desk.html'+hash);assert.equal(takeDeskDestination(),'desk.html');
  }
  for(const hash of ['//outside.example','#access_token=private','#class/other','#boxes/6']){
    rememberDeskRoute(hash);assert.equal(values.size,0);assert.equal(takeDeskDestination(),'desk.html');
  }
});
