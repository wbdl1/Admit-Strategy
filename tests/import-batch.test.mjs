import test from 'node:test';
import assert from 'node:assert/strict';
import {appendFiles,destinations,sharedQuestions} from '../src/import-batch.js';

const file=(name,value)=>new File([value],name,{lastModified:0});
test('separate selections accumulate, identical content is skipped, differing same-name files survive',async()=>{
  const a=file('notes.txt','one');
  const b=await appendFiles([a],[file('notes.txt','one'),file('notes.txt','two'),file('table.csv','3,4')]);
  assert.equal(b.files.length,3);assert.match(b.message,/already selected/);
  assert.equal(await b.files[1].text(),'two');
  assert.equal((await appendFiles(b.files,[file('extra.txt','extra')],3)).files.length,3);
});
test('AI destinations reuse unit names and join supporting material only in the same subject',()=>{
  const entries=[{},{},{}],classes=[{id:'geo',name:'Geography'}],units=[{class_id:'geo',name:'River systems'}];
  const parts=entries.map((entry,i)=>({entry,proposal:{subject:i===2?'Biology':'geography',unit:['River systems revision','Fieldwork on rivers','Ecosystems'][i],items:[{target:'Bank erosion'},{target:'River deposition'}]}}));
  const dest=destinations(entries,parts,classes,units,{});
  assert.deepEqual(dest.map(d=>[d.subject,d.unit]),[['Geography','River systems'],['Geography','River systems'],['Biology','Ecosystems']]);
  assert.equal(destinations(entries,parts,classes,units,{classId:'geo',unitName:'Catchment'})[2].unit,'Catchment');
  assert.equal(destinations(entries,parts,classes,units,{newClass:'Field studies'})[0].subject,'Field studies');
});
test('overlapping source records converge without conflating answers, destinations or mathematical symbols',()=>{
  const both=[
    {subject:'Math',unit:'Lines',items:[{index:0,term:'Find x?',answer:'−4'},{index:1,term:'Find x?',answer:'4'}]},
    {subject:'Math',unit:'Lines',items:[{index:3,term:'Find x',answer:'−4'}]},
    {subject:'Math',unit:'Angles',items:[{index:3,term:'Find x',answer:'−4'}]}
  ];
  assert.equal(sharedQuestions(both),3);assert.equal(both[1].items[0].term,'Find x?');assert.equal(both[1].items[0].index,3);
});

test('live mixed river batch joins its parent unit and preserves the Spanish destination',()=>{
  const entries=[{},{},{}];
  const parts=entries.map((entry,i)=>({entry,proposal:{subject:i<2?'Geography':'Spanish',unit:['River landscapes: meanders','River landscapes','En el café'][i],items:[{target:'Unique target '+i}]}}));
  const result=destinations(entries,parts,[],[],{});
  assert.equal(result[0].unit,result[1].unit);assert.equal(result[2].unit,'En el café');
});
