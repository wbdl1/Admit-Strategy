import {materialTitle} from './material-picker.js';
import {photoExtraction,photoQuality,PHOTO_TEXT_LIMIT} from './photo-review.js';
import {detectSourceTargets} from './source-targets.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(action,text,extra='')=>`<button type="button" class="btn secondary" data-source-action="${action}" ${extra}>${text}</button>`;
const field=(label,name,value='',tag='input')=>`<label>${label}${tag==='textarea'?`<textarea name="${name}" maxlength="2000">${esc(value)}</textarea>`:`<input name="${name}" value="${esc(value)}" maxlength="160">`}</label>`;

// All extraction happens in a bounded local worker. A future provider supplies
// the same sections/items contract; approval and canonical concept storage stay here.
export function extractSource(file,config,{signal,onProgress=()=>{},forStudy=false}={}){
 const photo=/^image\//.test(file.type);
 return new Promise((resolve,reject)=>{
  if(signal?.aborted){reject(new Error('Preparation stopped. Your original file is still saved.'));return;}
  const workerPath=photo?config.photoWorkerUrl:config.sourceWorkerUrl;
  if(!workerPath){reject(new Error('Photo reading is unavailable. Reload the portal or add concepts manually.'));return;}
  const worker=new Worker(new URL(workerPath,location.href),{type:'module'});let stopped=false;
  const stop=(error,result)=>{if(stopped)return;stopped=true;clearTimeout(timer);worker.terminate();signal?.removeEventListener('abort',cancel);error?reject(error):resolve(result);};
  const cancel=()=>stop(new Error('Preparation stopped. Your original file is still saved.'));
  const timer=setTimeout(()=>stop(new Error('Preparation took too long. Use a smaller, clearer file, or add concepts manually.')),photo?90000:30000);
  signal?.addEventListener('abort',cancel,{once:true});
  worker.onmessage=({data})=>{if(stopped)return;if(data?.type==='source-progress'){onProgress(data);return;}if(data?.type==='source-result'){const result=data.extraction;if(result&&!forStudy){delete result.aiSections;delete result.visualSections;delete result.omittedParts;}stop(data.ok?null:new Error(data.error||'Text could not be read. Try again or add concepts manually.'),result);}};
  worker.onerror=()=>stop(new Error('Text reading is unavailable in this browser. Try another browser or add concepts manually.'));
  file.arrayBuffer().then(bytes=>{if(stopped)return;const paths=photo?{workerPath:new URL(config.ocrWorkerUrl,location.href).href,corePath:new URL(config.ocrCorePath,location.href).href,langPath:new URL(config.ocrLangPath,location.href).href}:{pdfWorkerUrl:new URL(config.pdfWorkerUrl,location.href).href};worker.postMessage({bytes,name:file.name,mime:file.type,...paths},[bytes]);}).catch(stop);
 });
}
function skillChoices(review) {
 const targets = detectSourceTargets(review.text);
 if (!targets.length) return '';
 return '<fieldset><legend>Skills found · keep the ones you need</legend>' + targets.map(target =>
  `<label class="source-select"><input type="checkbox" name="photoSkill" value="${esc(target.skillId)}"${(review.excludedSkills||[]).includes(target.skillId)?'':' checked'}> ${esc(target.title)}</label>`
 ).join('') + '</fieldset>';
}
export class SourcesWorkspace{
 constructor({portal,config,onChange=()=>{},isActive=()=>true}){Object.assign(this,{portal,config,onChange,isActive});this.queue=[];this.drafts=new Map();this.manualDrafts=new Map();this.photoDrafts=new Map();}
 get unsaved(){return !!(this.busy||this.pending||this.newUnitRequest||this.dialog?.querySelector('[data-dirty]')||this.photoDrafts.size||this.drafts.size||[...this.manualDrafts.values()].some(v=>v.term||v.answer));}
 dispose(){this.disposed=true;this.controller?.abort();if(this.photoUrl)URL.revokeObjectURL(this.photoUrl);this.photoDrafts.clear();this.dialog?.remove();this.guideDialog?.remove();this.queue=[];}
 async guide(assessmentId){
  if(!this.isActive()||this.disposed)return;
  const assessment=this.portal.data.assessments.find(a=>a.id===assessmentId);if(!assessment)return;
  this.guideDialog?.remove();const d=document.createElement('dialog');this.guideDialog=d;d.className='source-dialog';d.setAttribute('aria-label','Study guide sources');
  d.innerHTML='<p role="status">Loading study guide sources…</p><form method="dialog"><button class="btn secondary">Close</button></form>';document.body.append(d);d.showModal();
  try{
   const rows=await this.portal.result(this.portal.client.from('study_sources').select('id,filename,material_id,study_source_items(review_card_id,review_cards(id,last_rating,next_review,archived_at))').eq('student_id',this.portal.studentId).eq('assessment_id',assessmentId).order('created_at').limit(200));
   if(!this.isActive()||this.disposed||!d.isConnected)return;
   const cards=[...new Map(rows.flatMap(s=>s.study_source_items.map(i=>i.review_cards).filter(c=>c&&!c.archived_at)).map(c=>[c.id,c])).values()];
   const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Qatar',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
   d.innerHTML=`<h2>${esc(assessment.name)}</h2><h3>Study guide sources</h3>${rows.length?`<ul>${rows.map(s=>`<li><button type="button" class="btn secondary" data-guide-source="${s.material_id}">${esc(s.filename)}</button></li>`).join('')}</ul>`:'<p>Add a study guide, worksheet or slides in Classes → Files &amp; links. Choose this assessment when preparing the source.</p>'}<p>${cards.length} approved concepts · ${cards.filter(c=>['missed','partly'].includes(c.last_rating)).length} weak · ${cards.filter(c=>c.next_review<=today).length} due</p>${cards.length?`<button type="button" class="btn" data-start-study="${assessment.classId}" data-study-assessment="${assessmentId}" data-study-focus="practice" data-study-method="flashcard" data-study-cards="${esc(JSON.stringify(cards.map(c=>c.id).slice(0,100)))}">Start studying</button>`:''}<form method="dialog"><button class="btn secondary">Close</button></form>`;
   d.onclick=async e=>{if(e.target.closest('[data-start-study]')){d.close();return;}const b=e.target.closest('[data-guide-source]');if(!b)return;b.disabled=true;try{const m=await this.portal.result(this.portal.query('study_materials').eq('id',b.dataset.guideSource).single());if(!this.isActive()||this.disposed)return;this.portal.ingest('study_materials',[m]);d.close();await this.open(this.portal.data.materials.find(x=>x.id===m.id));}catch{b.disabled=false;b.textContent='Could not open source — retry';}};
  }catch(e){if(d.isConnected)d.querySelector('[role=status]').textContent=e.message;}
 }
 async open(material,context={}){
  if(this.disposed||!this.isActive())return;
  if(this.dialog?.open){if(this.material.id!==material.id)this.queue.push(material);return;}
  this.dialog?.remove();this.material=material;this.destination=context||{};this.contextClassId=material.classId||this.portal.data.classes[0]?.id;this.file=null;this.extraction=null;this.photoReview=this.photoDrafts.get(material.fileId)||null;this.extractionError='';if(this.photoUrl)URL.revokeObjectURL(this.photoUrl);this.photoUrl=this.photoReview?.image?URL.createObjectURL(this.photoReview.image):null;this.newUnitRequest=null;this.createdUnitId=null;this.manualDraft=this.manualDrafts.get(material.id)||null;this.source=null;this.items=[];this.models=[];this.message='Opening your material…';
  const d=document.createElement('dialog');d.className='source-dialog';d.setAttribute('aria-labelledby','source-title');this.dialog=d;document.body.append(d);
  d.onclick=e=>this.click(e);d.onsubmit=e=>{e.preventDefault();e.stopPropagation();if(e.target.matches('[data-source-context]'))this.prepare(e.target);if(e.target.matches('[data-photo-review]'))this.confirmPhoto(e.target);if(e.target.matches('[data-source-manual]'))this.review([{...Object.fromEntries(new FormData(e.target)),status:'approved'}]);};
  d.onchange=e=>{if(e.target.name==='photoSkill'&&this.photoReview){
   const choices=new Set(this.photoReview.excludedSkills||[]);
   if(e.target.checked)choices.delete(e.target.value);else choices.add(e.target.value);
   this.photoReview.excludedSkills=[...choices];
  }if(e.target.name==='classId'){this.contextClassId=e.target.value;this.createdUnitId=null;this.render();}};
  d.oninput=e=>{if(e.target.name==='photoText'&&this.photoReview){this.photoReview.text=e.target.value;d.querySelector('[data-photo-skills]').innerHTML=skillChoices(this.photoReview);this.photoDrafts.set(this.material.fileId,this.photoReview);}if(e.target.closest('[data-source-item],[data-source-manual]'))e.target.closest('form').dataset.dirty='true';};
  d.oncancel=e=>{if(this.busy||this.pending||this.newUnitRequest)e.preventDefault();};d.onclose=()=>{this.capture();if(this.queue.length&&!this.disposed)this.open(this.queue.shift());};
  this.render();d.showModal();
  try{
   const [file,units,sources]=await Promise.all([
    this.portal.result(this.portal.client.from('files').select('id,storage_path,original_name,mime_type').eq('id',material.fileId).eq('state','ready').is('archived_at',null).single()),
    this.portal.result(this.portal.client.from('study_units').select('*').eq('student_id',this.portal.studentId).is('archived_at',null).order('name').limit(200)),
    this.portal.result(this.portal.client.from('study_sources').select('*').eq('material_id',material.id).eq('file_id',material.fileId).order('created_at',{ascending:false}).limit(20))
   ]);
   if(!this.active(d))return;this.file=file;this.units=units.filter(u=>!material.classId||u.class_id===material.classId);
   this.source=sources[0]||null;if(this.photoReview){this.photoContext=this.photoReview.context;this.createdUnitId=this.photoContext?.unitId;}this.message='';if(this.source)await this.loadItems();else this.render();
  }catch(e){if(this.active(d)){this.message=e.message;this.render();}}
 }
 active(dialog=this.dialog){return !this.disposed&&this.isActive()&&dialog===this.dialog;}
 capture(){const manual=this.dialog?.querySelector('[data-source-manual]');if(manual){this.manualDraft=Object.fromEntries(new FormData(manual));this.manualDrafts.set(this.material.id,this.manualDraft);}if(!this.source)return;for(const row of this.dialog.querySelectorAll('[data-source-item][data-dirty]'))this.drafts.set(row.dataset.sourceItem,Object.fromEntries(new FormData(row)));}
 async loadItems(){
  const dialog=this.dialog,source=this.source;const items=await this.portal.result(this.portal.client.from('study_source_items').select('*').eq('source_id',source.id).order('created_at').order('id').limit(1000));
  if(!this.active(dialog)||this.source?.id!==source.id)return;this.items=items;
  const ids=this.items.map(i=>i.review_card_id).filter(Boolean);
  const cards=ids.length?await this.portal.result(this.portal.client.from('review_cards').select('id,last_rating,next_review,archived_at').in('id',ids)):[];
  const models=await this.portal.result(this.portal.client.from('study_diagrams').select('id,title,unit_id').eq('file_id',source.file_id).eq('unit_id',source.unit_id).is('archived_at',null).limit(100));
  if(this.active(dialog)&&this.source?.id===source.id){this.cards=cards;this.models=models;this.render();}
 }
 render(){
  if(!this.active())return;
  const reviewOpen=this.dialog.querySelector('[data-source-review]')?.open;
  const s=this.source,canEdit=this.portal.canEdit!==false,contextUnits=(this.units||[]).filter(u=>u.class_id===this.contextClassId);
  const isPhoto=/^image\//.test(this.file?.mime_type||'');
  const context=`<form data-source-context class="portal-form"><p><strong>Material added</strong> · Choose where you’ll study it.</p>${this.material.classId?'':`<label>Class<select name="classId">${this.portal.data.classes.map(c=>`<option value="${esc(c.id)}"${c.id===this.contextClassId?' selected':''}>${esc(c.name)}</option>`).join('')}</select></label>`}<label>Unit<select name="unitId"><option value="">Create a new unit below</option>${contextUnits.map(u=>`<option value="${esc(u.id)}"${(this.destination?.unitId===u.id||contextUnits.length===1)?' selected':''}>${esc(u.name)}</option>`).join('')}</select></label>${field('New unit name (if needed)','newUnit')}<label>Assessment (optional)<select name="assessmentId"><option value="">No assessment</option>${(this.portal.data.assessments||[]).filter(a=>!this.material.classId||a.classId===this.material.classId).map(a=>`<option value="${esc(a.id)}"${this.destination?.assessmentId===a.id?' selected':''}>${esc(a.name)}</option>`).join('')}</select></label><button class="btn" type="submit">${isPhoto?'Read printed text':'Prepare study material'}</button>${isPhoto?button('diagram-only','Use as a diagram')+'<p class="form-help">Clean printed English works best. Handwriting and mathematical notation may not be read reliably.</p>':''}${this.extractionError?button('manual','Add concepts manually'):""}</form>`;
  const approved=this.items.filter(i=>i.status==='approved'),remaining=this.items.filter(i=>i.status==='proposed');
  const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Qatar',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const cards=[...new Map((this.cards||[]).filter(c=>!c.archived_at).map(c=>[c.id,c])).values()],weak=cards.filter(c=>['missed','partly'].includes(c.last_rating)).length,due=cards.filter(c=>c.next_review&&c.next_review<=day).length;
  const practiceMethod=isPhoto && approved.length && approved.every(item=>item.term.trim().endsWith('?'))?'quiz_written':'flashcard';
  const start=s&&cards.length?`<button type="button" class="btn" data-start-study="${s.class_id}" data-study-unit="${s.unit_id}" data-study-focus="practice" data-study-method="${practiceMethod}" data-study-cards="${esc(JSON.stringify(cards.map(c=>c.id).slice(0,100)))}">Start studying</button>`:'';
  const model=s&&/^image\//.test(this.file?.mime_type||'')&&canEdit?`<button type="button" class="btn" data-start-study="${s.class_id}" data-study-unit="${s.unit_id}" data-study-method="diagram" data-study-hub data-source-model="${s.file_id}" data-source-title="${esc(s.filename)}">Create Model from this image</button>`:'';
  const targets=s?s.sections.flatMap(section=>Array.isArray(section.targets)?section.targets:detectSourceTargets(section.text||'')):[];
  const targetSummary=targets.length?`<section class="form-panel"><h3>Math skills found</h3><ul>${targets.map(t=>`<li>${esc(t.title)}</li>`).join('')}</ul><p>Your selected skills are saved with this worksheet. Fresh Algebra practice is coming in a later release.</p></section>`:'';
  const review=s?`<p class="muted">${esc(this.units?.find(u=>u.id===s.unit_id)?.name||'Unit')} · ${esc(s.filename)} · Added ${esc(s.created_at?.slice(0,10))}</p><p>${esc(s.extraction_note)}</p><p><strong>${approved.length} approved</strong> · ${weak} weak · ${due} due</p><div class="study-actions">${start}${model}${button('download','View original file')}</div>${this.models.length?`<section><h3>Models from this source</h3>${this.models.map(m=>`<p>${esc(m.title)}</p>`).join('')}<button type="button" class="btn secondary" data-start-study="${s.class_id}" data-study-unit="${s.unit_id}" data-study-method="diagram" data-study-hub>Open Models</button></section>`:''}${targetSummary}<h3>${remaining.length?`We found ${remaining.length} study item${remaining.length===1?'':'s'}`:'Study items'}</h3>${remaining.length?`<p>These are suggestions. Add them when you’re ready, or check the wording first.</p><button type="button" class="btn" data-source-action="approve-all">Add ${remaining.length} item${remaining.length===1?'':'s'}</button><details class="form-panel" data-source-review ${reviewOpen?'open':''}><summary>Review before adding</summary><div class="study-actions">${button('select-all','Select all')}${button('approve-selected','Approve selected')}</div>`:'<p>No suggestions waiting. Add a missing concept below, or return to your approved items.</p>'}<div class="source-proposals">${remaining.map(i=>{const v=this.drafts.get(i.id)||i;return `<form class="portal-form source-proposal" data-source-item="${i.id}"${this.drafts.has(i.id)?' data-dirty="true"':''}><label class="source-select"><input type="checkbox" name="selected"${v.selected?' checked':''}> Select this item</label>${field('Term / question','term',v.term)}${field('Proposed answer','answer',v.answer,'textarea')}<p class="muted">Source: ${esc(s.filename)} · ${esc(i.locator)}</p><details><summary>Source excerpt</summary><p>${esc(i.excerpt)}</p></details><div class="study-actions">${button('approve','Approve')}${button('draft','Save edits')}${button('reject','Reject')}</div></form>`;}).join('')}</div>${remaining.length?'</details>':''}${canEdit?`<details class="form-panel"${this.manualDraft?.term||this.manualDraft?.answer?' open':''}><summary>Add a missing concept</summary><form class="portal-form" data-source-manual>${field('Term / question','term',this.manualDraft?.term)}${field('Answer','answer',this.manualDraft?.answer,'textarea')}${field('Page, slide or source reference (optional)','locator',this.manualDraft?.locator)}<button type="submit" class="btn">Approve and add to Study</button></form></details>`:''}<details class="form-panel"><summary>Approved &amp; rejected items</summary>${this.items.filter(i=>i.status!=='proposed').map(i=>`<article class="item"><strong>${esc(i.term)}</strong><p>${esc(i.answer)}</p><p>${i.status==='approved'?'Approved — in your study concepts':'Rejected — not added to Study'}</p></article>`).join('')}</details><details class="form-panel"><summary>Extracted source text</summary>${s.sections.map(x=>`<section><h4>${esc(x.locator)}</h4><pre>${esc(x.text)}</pre></section>`).join('')||'<p>No text was extracted.</p>'}</details>`:'';
  const photoReview=this.photoReview?`<form class="portal-form" data-photo-review><h3>Check the text from your photo</h3><p>${esc(photoQuality(this.photoReview.text,this.photoReview.confidence))}</p><p class="form-help">Your edits are used to suggest study items. You choose which to add.</p>${this.photoUrl?`<details><summary>Compare with the photo</summary><img src="${esc(this.photoUrl)}" alt="Your uploaded school material" style="max-width:100%;height:auto"></details>`:''}<label>Extracted text — edit anything that looks wrong<textarea name="photoText" rows="10" maxlength="${PHOTO_TEXT_LIMIT}" required>${esc(this.photoReview.text)}</textarea></label><div data-photo-skills>${skillChoices(this.photoReview)}</div><div class="study-actions"><button type="submit" class="btn">Use this text</button>${button('photo-diagram','Use as a diagram')}</div></form>`:'';
  this.dialog.innerHTML=`<header class="record-head"><h2 id="source-title">${esc(materialTitle(this.file?.original_name||this.material.title))}</h2>${button('close','Close')}</header><p role="status" data-source-status>${esc(this.message)}</p>${this.file?(s?review:canEdit?(photoReview||context):'<p>No study material has been prepared for this source yet.</p>'):'<p>Your source is loading.</p>'}${this.pending?button('retry','Retry save'):''}`;
  if(this.busy||this.pending)this.dialog.querySelectorAll('button,input,textarea,select').forEach(n=>n.disabled=n.dataset.sourceAction!=='retry'||this.busy);
  if(!canEdit)this.dialog.querySelectorAll('[data-source-item] button,[data-source-item] input,[data-source-item] textarea,[data-source-action="select-all"],[data-source-action="approve-selected"],[data-source-action="approve-all"]').forEach(n=>n.disabled=true);
 }
 async prepare(form){
  if(this.busy||this.pending||!this.active()||this.portal.canEdit===false)return;const values=this.newUnitRequest?this.unitContext:Object.fromEntries(new FormData(form)),dialog=this.dialog;this.busy=true;this.message='Preparing your study material…';this.status();
  try{
   let unitId=values.unitId||this.createdUnitId;
   if(!unitId){if(!values.newUnit.trim())throw new Error('Choose a unit or give your new unit a name.');this.unitContext=values;this.newUnitRequest??={p_table:'study_units',p_student_id:this.portal.studentId,p_record_id:crypto.randomUUID(),p_values:{class_id:this.material.classId||values.classId,name:values.newUnit.trim()},p_expected_version:null,p_request_key:crypto.randomUUID()};const r=await this.portal.rpc('save_record',this.newUnitRequest);unitId=r.record.id;this.createdUnitId=unitId;this.newUnitRequest=null;this.units.push(r.record);form.elements.unitId.add(new Option(r.record.name,unitId,true,true));form.elements.newUnit.value='';}
   if(!this.active(dialog))return;
   if(!this.extraction){
    const {data,error}=await this.portal.client.storage.from('student-files').download(this.file.storage_path);if(error)throw new Error('Could not read this private source. Check your connection and retry.');
    if(!this.active(dialog))return;this.controller=new AbortController();this.reading=true;this.status();try{this.extraction=await extractSource(new File([data],this.file.original_name,{type:this.file.mime_type}),this.config,{signal:this.controller.signal,onProgress:progress=>{if(!this.active(dialog))return;this.message=progress.stage==='recognizing text'?'Reading printed text… '+Math.round(progress.progress*100)+'%':'Preparing photo reader…';this.status();}});}
    catch(e){this.extractionError=e.message||'Text could not be read in this browser.';throw new Error(this.extractionError+' Your original source is saved. Retry preparation or add concepts manually.');}finally{this.reading=false;}
    if(!this.active(dialog))return;
    if(this.extraction.photo){this.photoReview={...this.extraction,context:{...values,unitId}};this.photoContext=this.photoReview.context;this.photoDrafts.set(this.material.fileId,this.photoReview);this.photoReview.image=data;this.photoUrl=URL.createObjectURL(data);this.extraction=null;this.message='Text ready — check it before creating study items.';this.busy=false;this.render();return;}
   }
   if(!this.active(dialog))return;
   this.pending={name:'prepare_study_source',args:{p_material_id:this.material.id,p_file_id:this.file.id,p_unit_id:unitId,p_assessment_id:values.assessmentId||null,p_extraction:this.extraction,p_request_key:crypto.randomUUID()}};await this.savePending();
  }catch(e){if(this.active(dialog)){if(e.rejected)this.newUnitRequest=null;this.message=this.newUnitRequest?'The new unit save is unconfirmed. Retry to safely continue with the same unit.':e.message;this.status();}}
  finally{this.busy=false;if(this.active(dialog)){this.status();if(this.extractionError&&!this.source){const current=this.dialog.querySelector('[data-source-context]');if(current&&!current.querySelector('[data-source-action=manual]'))current.insertAdjacentHTML('beforeend',button('manual','Add concepts manually'));}}}
 }
 async confirmPhoto(form){
  if(this.busy||this.pending||!this.active()||this.portal.canEdit===false)return;
  this.photoReview.text=form.elements.photoText.value;this.photoDrafts.set(this.material.fileId,this.photoReview);
  try{this.extraction=photoExtraction(this.photoReview.text,this.photoReview);this.pending={name:'prepare_study_source',args:{p_material_id:this.material.id,p_file_id:this.file.id,p_unit_id:this.photoContext.unitId,p_assessment_id:this.photoContext.assessmentId||null,p_extraction:this.extraction,p_request_key:crypto.randomUUID()}};await this.savePending();}
  catch(e){this.message=e.message;this.status();}
 }
 status(){if(this.reading&&!this.dialog?.querySelector('[data-source-action=cancel-read]'))this.dialog?.querySelector('[data-source-status]')?.insertAdjacentHTML('afterend',button('cancel-read','Cancel reading'));if(!this.reading)this.dialog?.querySelector('[data-source-action=cancel-read]')?.remove();const n=this.dialog?.querySelector('[data-source-status]');if(n)n.textContent=this.message;this.dialog?.querySelectorAll('button,input,textarea,select').forEach(n=>{const unitRetry=!!this.newUnitRequest&&n.matches('[data-source-context] button[type=submit]');n.disabled=(!!this.busy&&!(this.reading&&n.dataset.sourceAction==='cancel-read'))||!!this.pending&&n.dataset.sourceAction!=='retry'||!!this.newUnitRequest&&!unitRetry;if(n.matches('[data-source-context] button[type=submit]'))n.textContent=unitRetry?'Retry unit save':/^image\//.test(this.file?.mime_type||'')?'Read printed text':'Prepare study material';});}
 async review(items){if(this.busy||this.pending||!this.active()||this.portal.canEdit===false)return;this.capture();this.pending={name:'review_source_items',args:{p_source_id:this.source.id,p_items:items,p_expected_version:this.source.row_version,p_request_key:crypto.randomUUID()}};await this.savePending();}
 async savePending(){
  if(!this.pending||!this.active())return;this.busy=true;this.message='Saving your review…';this.status();
  try{const r=await this.portal.rpc(this.pending.name,this.pending.args);if(!this.active())return;for(const i of this.pending.args.p_items||[]){this.drafts.delete(i.id);if(!i.id){this.manualDraft=null;this.manualDrafts.delete(this.material.id);}}this.pending=null;this.photoReview=null;this.photoDrafts.delete(this.material.fileId);this.source=r.source;this.message='Saved ✓';await this.loadItems();await this.portal.refreshStudyOverview();await this.onChange(this.source.class_id);}
  catch(e){if(!this.active())return;this.message=e.message;if(e.rejected){this.pending=null;if(e.code==='P0409'){this.source=await this.portal.result(this.portal.client.from('study_sources').select('*').eq('id',this.source.id).single());this.message+=' Your edits are kept; review the latest source before retrying.';}}}
  finally{this.busy=false;if(this.active())this.render();}
 }
 async click(e){
  const start=e.target.closest('[data-start-study]');if(start){this.queue=[];this.dialog.close();return;}
  const b=e.target.closest('[data-source-action]');if(!b)return;e.preventDefault();e.stopPropagation();const action=b.dataset.sourceAction;
  if(action==='cancel-read'){this.controller?.abort();return;}
  if(action==='close'){if(!this.busy&&!this.pending&&!this.newUnitRequest)this.dialog.close();return;}
  if(['photo-diagram','diagram-only','manual'].includes(action)&&(this.busy||this.pending||this.portal.canEdit===false))return;

  if(action==='photo-diagram'){this.extraction={method:'manual_v1',sections:[],items:[],note:'Image saved for Models. Place and check labels yourself.'};this.pending={name:'prepare_study_source',args:{p_material_id:this.material.id,p_file_id:this.file.id,p_unit_id:this.photoContext.unitId,p_assessment_id:this.photoContext.assessmentId||null,p_extraction:this.extraction,p_request_key:crypto.randomUUID()}};await this.savePending();return;}
  if(action==='manual'||action==='diagram-only'){this.extraction={method:'manual_v1',sections:[],items:[],note:this.extractionError+' Original source saved. Concepts are added and reviewed by you.'};await this.prepare(this.dialog.querySelector('[data-source-context]'));return;}
  if(action==='retry'){if(!this.busy)await this.savePending();return;}
  if(action==='download'){const {data,error}=await this.portal.client.storage.from('student-files').createSignedUrl(this.file.storage_path,60,{download:this.file.original_name});if(error){this.message='Could not open the source. Try again.';this.status();return;}const a=document.createElement('a');a.href=data.signedUrl;a.download=this.file.original_name;a.rel='noopener';a.click();return;}
  if(this.busy||this.pending||this.portal.canEdit===false)return;
  if(action==='select-all'){this.dialog.querySelectorAll('[name=selected]').forEach(n=>n.checked=true);return;}
  const rows=action==='approve-all'?[...this.dialog.querySelectorAll('[data-source-item]')]:action==='approve-selected'?[...this.dialog.querySelectorAll('[data-source-item]')].filter(f=>f.elements.selected.checked):[b.closest('[data-source-item]')];
  if(!rows.length){this.message='Select at least one suggestion.';this.status();return;}
  await this.review(rows.map(f=>({id:f.dataset.sourceItem,term:f.elements.term.value,answer:f.elements.answer.value,status:action==='reject'?'rejected':action==='draft'?'proposed':'approved'})));
 }
}
