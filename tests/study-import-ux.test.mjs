import test from 'node:test';import assert from 'node:assert/strict';
import {StudyWorkspace,parseStudyPaste} from '../src/study.js';
import {studyFormatterPrompt} from '../src/study-formatter.js';
import {SourcesWorkspace} from '../src/sources.js';
test('32-item import offers Add before a collapsed optional review and keeps edited preview pages',()=>{
 const workspace=new StudyWorkspace({portal:{},patch(){},notify(){}}),container={innerHTML:'',querySelector:()=>null},entry={hidden:false},form={querySelector:q=>q==='[data-paste-preview]'?container:entry};
 const s={preview:parseStudyPaste(Array.from({length:32},(_,i)=>`Term ${i}\tAnswer ${i}`).join('\n'))};
 workspace.renderPreview(s,form);assert.match(container.innerHTML,/32 items found/);assert.ok(container.innerHTML.indexOf('Add 32 items')<container.innerHTML.indexOf('Review before adding'));assert.doesNotMatch(container.innerHTML,/<details data-preview-review open/);assert.equal(entry.hidden,true);
 s.preview.items[0].answer='Edited';s.previewPage=1;container.querySelector=()=>({open:true});workspace.renderPreview(s,form);assert.match(container.innerHTML,/<details data-preview-review open/);assert.match(container.innerHTML,/Items 21–32 of 32/);assert.equal(s.preview.items[0].answer,'Edited');
 s.preview=parseStudyPaste('Malformed row');workspace.renderPreview(s,form);assert.equal(entry.hidden,false);assert.doesNotMatch(container.innerHTML,/data-study-action="import"/);
});
test('formatter copies only the static prompt and provides manual copy recovery',async()=>{
 const oldNavigator=Object.getOwnPropertyDescriptor(globalThis,'navigator');let copied,focused=false,selected=false;
 const status={},input={focus(){focused=true;},select(){selected=true;}},fallback={hidden:true,querySelector:()=>input},panel={querySelector:q=>q==='[data-formatter-status]'?status:fallback};
 const button={dataset:{studyAction:'copy-formatter'},closest:()=>panel},event={stopPropagation(){},target:{closest:()=>button}},workspace=new StudyWorkspace({portal:{},patch(){},notify(){}});
 try{Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard:{writeText:async text=>{copied=text;}}}});await workspace.click({},event);assert.equal(copied,studyFormatterPrompt);assert.match(copied,/ONLY the material/);assert.match(copied,/Do not invent/);assert.match(status.textContent,/copied/);
 navigator.clipboard.writeText=async()=>{throw Error('Denied');};await workspace.click({},event);assert.equal(fallback.hidden,false);assert.equal(input.value,studyFormatterPrompt);assert.ok(focused&&selected);
 }finally{if(oldNavigator)Object.defineProperty(globalThis,'navigator',oldNavigator);else delete globalThis.navigator;}
});
test('source Add all requires an explicit action and uses edited proposals through the existing review path',async()=>{
 let saved;const rows=[{dataset:{sourceItem:'a'},elements:{term:{value:'Edited term'},answer:{value:'Edited answer'}}},{dataset:{sourceItem:'b'},elements:{term:{value:'Other'},answer:{value:'Answer'}}}];
 const workspace=new SourcesWorkspace({portal:{canEdit:true}});workspace.dialog={querySelectorAll:()=>rows};workspace.review=async values=>{saved=values;};
 const button={dataset:{sourceAction:'approve-all'}},event={preventDefault(){},stopPropagation(){},target:{closest:q=>q==='[data-source-action]'?button:null}};
 assert.equal(saved,undefined);await workspace.click(event);assert.deepEqual(saved,rows.map(r=>({id:r.dataset.sourceItem,term:r.elements.term.value,answer:r.elements.answer.value,status:'approved'})));
 saved=null;workspace.portal.canEdit=false;await workspace.click(event);assert.equal(saved,null);
});

test('confirmed import replaces its preview with direct study while the growing gallery stays optional',()=>{
 const oldWindow=globalThis.window;let html='';globalThis.window={scrollX:0,scrollY:0,scrollTo(){}};
 const unit={id:'unit',name:'Synthetic unit'},cards=Array.from({length:32},(_,i)=>({id:'card'+i,unit_id:'unit',term:'Term '+i,answer:'Answer '+i,box:1}));
 const root={isConnected:true,hasAttribute:()=>true,querySelector:()=>null,querySelectorAll:()=>[]};
 const workspace=new StudyWorkspace({portal:{data:{classes:[{id:'class',name:'Test'}]}},patch(_root,value){html=value;},notify(){}});workspace.restoreDrafts=()=>{};
 const state={root,loaded:true,classId:'class',unit:'unit',page:1,filter:'active',selection:new Set(),store:{units:[unit],cards,assessments:[],links:[]},justImported:{unitId:'unit',ids:cards.map(c=>c.id)}};
 try{workspace.render(state);assert.match(html,/<details id="import-gallery-class" class="study-gallery-disclosure"><summary>View 32 study items/);
 const form=html.slice(html.indexOf('id="bulk-unit"'),html.indexOf('</form>',html.indexOf('id="bulk-unit"')));
 assert.match(form,/<div data-paste-preview[^>]*><section[^>]*role="status"/);assert.match(form,/32 items added/);assert.match(form,/Start studying/);assert.match(form,/<div data-bulk-entry hidden>/);
 assert.ok(form.includes('card31'));assert.equal((html.match(/Start studying/g)||[]).length,1);
 state.justImported=null;workspace.render(state);assert.doesNotMatch(html,/View 32 study items|32 items added/);
 }finally{globalThis.window=oldWindow;}
});

test('term entry works from All units, Unfiled and a class without units',()=>{
 const previous=globalThis.window;
 globalThis.window={scrollX:0,scrollY:0,scrollTo(){}};
 const root={isConnected:true,hasAttribute:()=>true,querySelector:()=>null,querySelectorAll:()=>[]};
 let html='';
 const portal={canEdit:true,data:{classes:[{id:'class',name:'Test'}]}};
 const workspace=new StudyWorkspace({portal,patch(_root,value){html=value;},notify(){}});
 workspace.restoreDrafts=()=>{};
 const state={root,loaded:true,classId:'class',unit:'all',page:1,filter:'active',adding:true,selection:new Set(),
  store:{units:[],cards:[{id:'card',unit_id:null,term:'Unfiled term',answer:'Answer',box:1}],assessments:[],links:[]}};
 try{
  for(const units of [[],[{id:'unit',name:'Test unit'}]]){
   state.store.units=units;
   for(const scope of ['all','unfiled']){
    state.unit=scope;workspace.render(state);
    assert.match(html,/data-study-action="add-content"[^>]*>Add term/);
    assert.match(html,/data-study-form="item"/);
    assert.match(html,/Unfiled term/);
   }
  }
  portal.canEdit=false;workspace.render(state);
  assert.doesNotMatch(html,/data-study-action="add-content"|data-study-form="item"/);
 }finally{globalThis.window=previous;}
});
