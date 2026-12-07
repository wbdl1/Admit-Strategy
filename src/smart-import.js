import {canUseAI} from './desk-ai-choice.js';
import {mountTodaySetup} from './today-setup.js';
import {materialPicker,materialTitle} from './material-picker.js';
import {MAX_SOURCE_BYTES,excerptSections,suggestedAssessment,upcomingTests} from './import-context.js';
import {extractSource} from './sources.js';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const methodOptions={quiz_written:'Written quiz',quiz_choice:'Multiple choice',flashcard:'Flashcards'};
const button=(action,label,primary=false)=>'<button type="button" class="btn'+(primary?'':' secondary')+'" data-smart="'+action+'">'+label+'</button>';

export class SmartImport {
  constructor({portal,config,uploads,isActive,onChange,openBasic,onStart,reviewExcerpt=false}) {
    Object.assign(this,{portal,config,uploads,isActive,onChange,openBasic,onStart,reviewExcerpt});
    this.student=portal.studentId;
  }
  active(){return !this.disposed&&this.portal.studentId===this.student&&this.isActive();}
  dispose(){this.todayRoot?.replaceChildren();this.disposed=true;this.controller?.abort();this.dialog?.remove();}
  async eligibility(){
    if(!this.active())return {};
    try{
      const access=this.access??=await (this.loading??=this.portal.rpc('smart_import_access',{p_student:this.student}));
      if(this.active())this.portal.writtenFeedbackStudent=canUseAI(access)?this.student:null;
      return access;
    }
    catch{this.loading=null;return {};}
  }
  async mount(){
    if(!this.active()||this.portal.canEdit===false)return;
    await this.eligibility();
    if(!this.active())return;
    for(const root of document.querySelectorAll('[data-smart-entry]')){
      if(root.firstElementChild)continue;
      this.todayRoot=root;
      if(this.access?.tester&&this.access.enabled){
        mountTodaySetup(root,{
          data:this.portal.data,
          resume:this.access.latest?.proposal?async()=>{await this.launch({});if(!this.busy)await this.act('resume');}:null,
          add:(context,file)=>this.launch(context,file)
        });
        continue;
      }
      root.innerHTML=button('launch','What are you studying?',!this.portal.data.studyOverview?.item_count);
      root.firstElementChild.onclick=()=>this.launch({});
    }
  }
  async launch(context,file){
    if(!this.active()||this.portal.canEdit===false)return;
    await this.eligibility();
    if(!this.active())return;
    if(this.busy){this.open();this.message('Preparation is in progress.');return;}
    const changed=JSON.stringify(context)!==JSON.stringify(this.context);
    this.context=context;
    this.fixedClass=this.portal.data.classes.find(c=>c.id===context.classId)?.name||'';
    this.fixedAssessment=this.portal.data.assessments?.find(a=>a.id===context.assessmentId);
    this.open();
    if(file)return this.upload(file);
    if(changed)this.welcome();
  }
  open(){
    if(!this.active()||this.portal.canEdit===false)return;
    if(!this.dialog){
      this.dialog=document.createElement('dialog');
      this.dialog.className='source-dialog smart-import';
      this.dialog.setAttribute('aria-label','Smart Import');
      document.body.append(this.dialog);
      this.dialog.onclick=e=>{const b=e.target.closest('[data-smart]');if(b)this.act(b.dataset.smart).catch(err=>this.message(err.message));};

        this.welcome();
    }
    if(!this.dialog.open)this.dialog.showModal();
  }
  panel(html,title='What are you studying?'){
    if(!this.active())return;
    this.dialog.innerHTML='<div class="smart-head"><h2>'+esc(title)+'</h2>'+button('close','Close')+'</div><p role="status" aria-live="polite"></p>'+html;
    this.dialog.scrollTop=0;
  }
  message(text){const n=this.dialog?.querySelector('[role=status]');if(this.active()&&n)n.textContent=text;}
  welcome(){
    const enabled=this.access?.tester&&this.access.enabled;
    this.panel('<div data-picker></div><details class="paste-notes"><summary>Paste notes instead</summary><label>Notes<textarea name="notes" maxlength="18000"></textarea></label>'+button('paste','Use these notes')+'</details>'+
      (this.access?.latest?.proposal?button('resume',this.access.latest.result?'Study last import':'Resume prepared draft'):''));
    this.dialog.querySelector('[data-picker]').append(materialPicker(enabled,files=>{
      if(files.length!==1)throw Error('Choose one document to prepare at a time.');
      return this.upload(files[0]);
    },msg=>this.message(msg)));
    if(this.context?.manual){const more=this.dialog.querySelector('.material-more');more.insertAdjacentHTML('beforeend',button('manual-term','Add a term manually'));}
  }
  basic(){
    const material=this.portal.data.materials.find(m=>m.id===this.saved?.material);
    if(material&&this.active()){this.dialog.close();return this.openBasic(material,this.context);}
  }
  async existing(material){
    await this.launch({classId:material.classId});
    if(!this.dialog||this.busy)return;
    if(!this.access?.tester||!this.access.enabled){return this.openBasic(material,this.context);}
    if(this.access?.latest?.material_id===material.id&&this.access.latest.proposal){this.draft=this.access.latest;return this.review();}
    this.saved={material:material.id,file:material.fileId};
    this.panel('<h3>'+esc(materialTitle(material.title))+'</h3><p>OpenAI can prepare practice from de-identified text in this file.</p>'+button('existing','Prepare with AI',true)+button('basic','Basic extraction'));
    this.existingMaterial=material;
  }
  async readExisting(material){
    const row=await this.portal.result(this.portal.client.from('files').select('id,original_name,storage_path,byte_size,mime_type').eq('id',material.fileId).eq('student_id',this.student).single());
    if(!this.active())return;
    if(row.byte_size>MAX_SOURCE_BYTES)throw Error('Choose a file up to 20 MiB.');
    const {data,error}=await this.portal.client.storage.from('student-files').download(row.storage_path);
    if(error)throw Error('Could not open the private file. Retry from Files.');
    if(!this.active())return;
    this.fixedClass=this.portal.data.classes.find(c=>c.id===material.classId)?.name;
    this.saved={material:material.id,file:row.id};
    await this.read(new File([data],row.original_name,{type:row.mime_type}));
  }
  async upload(file){
    if(!this.active()||this.busy)return;
    if(file.size>MAX_SOURCE_BYTES)throw Error('Choose a file up to 20 MiB.');
    this.busy=true;this.selected=file;this.draft=null;this.saved=null;
    try{
      this.panel('<p>Your original will be saved in private Files.</p>');
      this.message('Material selected. Saving your private file…');
      this.uploadJob=this.uploads.add(file,this.context?.classId||null,null,true);
      void this.portal.rpc('smart_import_started',{p_student:this.student,p_file:this.uploadJob.id}).catch(()=>{});
      this.selected=file;
      await this.uploadJob.done;
      await this.afterUpload();
    }catch(error){if(this.active()){this.welcome();this.message(error.message);}}finally{this.busy=false;}
  }
  async afterUpload(){
    if(!this.active())return;
    if(this.uploadJob.state!=='saved'){
      this.panel(button('retry-upload','Retry upload',true)+button('new','Choose other material'));
      this.message(this.uploadJob.error?.message||'Upload was interrupted. The selection is kept here.');return;
    }
    this.saved={material:this.uploadJob.result.material.id,file:this.uploadJob.result.file.id};
    if(!this.access?.tester||!this.access.enabled){
      this.panel('<h3>File saved</h3><p>AI preparation is unavailable here.</p>'+button('basic','Use basic extraction',true));return;
    }
    await this.read(this.selected);
  }
  async read(file){
    this.selected=file;
    this.panel('<p>Reading your document on this device…</p>');
    this.controller=new AbortController();
    try{
      const extraction=await extractSource(file,this.config,{signal:this.controller.signal});
      if(!this.active())return;
      this.sections=extraction.photo?[{locator:'Photo · checked text',text:extraction.text}]:extraction.sections;
      this.sections=this.sections.filter(s=>s.text.trim());
      if(!this.sections.length)throw Error('No readable text found. Paste checked text or choose a clearer source.');
      this.allSections=this.sections;this.sectionStart=0;this.sections=excerptSections(this.allSections);
      if(this.reviewExcerpt||extraction.photo||this.allSections.length>this.sections.length||this.sections.some((v,i)=>v.text!==this.allSections[i].text.trim()))this.transcript();
      else await this.prepare(false);
    }catch(e){if(this.active()){this.panel(button('basic','Use basic extraction')+button('new','Choose or paste material'));this.message(e.message);}}
  }
  transcript(){
    const partial=this.allSections?.length>this.sections.length||this.sections.some((v,i)=>v.text.length<this.allSections?.[i+(this.sectionStart||0)]?.text.length);
    this.panel('<h3>Review your excerpt</h3><p>Only the checked text goes to OpenAI. Your original stays in private Files.</p>'+
      (partial?'<p>Showing a bounded excerpt. Edit the text below or choose a different starting section.</p>':'')+
      (this.allSections?.length>1&&partial?'<label>Start at<select name="sectionStart">'+this.allSections.map((v,i)=>'<option value="'+i+'" '+(i===this.sectionStart?'selected':'')+'>'+esc(v.locator)+'</option>').join('')+'</select></label>':'')+
      '<details '+(partial||this.selected?.type?.startsWith('image/')?'open':'')+'><summary>Review and edit source text</summary>'+this.sections.map((v,i)=>'<label>'+esc(v.locator)+'<textarea data-section="'+i+'">'+esc(v.text)+'</textarea></label>').join('')+'</details>'+
      '<label class="consent-line"><input type="checkbox" name="consent"> I checked this material and it contains no personal information.</label>'+
      button('prepare','Prepare study material',true)+button('basic','Use basic extraction')+button('new','Choose other material'));
    const selector=this.dialog.querySelector('[name=sectionStart]');if(selector)selector.onchange=()=>{this.sectionStart=Number(selector.value);this.sections=excerptSections(this.allSections,this.sectionStart);this.transcript();};
    this.message('Material added. Private file saved.');
  }
  async prepare(fromReview=true){
    if(fromReview&&!this.dialog.querySelector('[name=consent]').checked)throw Error('Check the text and confirm it is de-identified before sending.');
    if(fromReview)this.sections=this.sections.map((s,i)=>({...s,text:this.dialog.querySelector('[data-section="'+i+'"]').value.trim()})).filter(s=>s.text);
    if(!this.sections.length||new TextEncoder().encode(JSON.stringify(this.sections)).length>20000){this.transcript();throw Error('Use a nonblank excerpt up to 20 KB.');}
    this.panel('<p>You can close this panel while preparation runs.</p>');this.message('Identifying topics and preparing practice questions…');
    try{
      const {data}=await this.portal.client.auth.getSession();
      if(!this.active())return;
      if(!data.session)throw Error('Sign in again to continue.');
      const res=await fetch(this.config.supabaseUrl+'/functions/v1/smart-import',{method:'POST',signal:AbortSignal.timeout(55000),
        headers:{apikey:this.config.publishableKey,Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},
        body:JSON.stringify({...this.saved,student:this.student,sections:this.sections,deidentified:true})});
      const out=await res.json();
      if(!res.ok)throw Error(out.error||'Preparation was interrupted.');
      if(!this.active())return;
      this.access.latest={...out,material_id:this.saved.material};this.draft=this.access.latest;
      await this.review();
    }catch(e){if(this.active()){this.transcript();this.message(e.message+' Your checked text is kept here.');}}
  }
  async review(){
    const d=this.draft,p=d.proposal;
    if(d.result){this.ready(d.result);return;}
    if(!p.items.length){this.panel('<h3>More source material needed</h3><p>'+esc(p.summary)+'</p><p>'+esc(p.warnings.join(' '))+'</p>'+button('new','Choose other material'));return;}
    const units=await this.portal.result(this.portal.client.from('study_units').select('class_id,name').eq('student_id',this.student).is('archived_at',null).limit(500));
    if(!this.active())return;
    const classes=this.portal.data.classes.filter(c=>!c.archivedAt);
    const subject=this.fixedClass||classes.find(c=>c.id===this.context?.suggestedClassId)?.name||p.subject;
    const unitName=this.context?.unitName||p.unit;
    const classId=classes.find(c=>c.name.toLowerCase()===subject.toLowerCase())?.id;
    const classUnits=id=>units.filter(u=>u.class_id===id).map(u=>'<option value="'+esc(u.name)+'"></option>').join('');
    const existing=id=>id?'Use existing class':'Create class on confirmation';
    const testsFor=id=>upcomingTests(this.portal.data.assessments||[],id,new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Qatar",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()));
    const targets=new Set(p.items.map(i=>i.target)).size;
    this.panel('<p>'+targets+' learning target'+(targets===1?'':'s')+' · '+p.items.length+' practice item'+(p.items.length===1?'':'s')+'</p>'+
      '<p class="import-destination" data-destination></p><div class="smart-primary">'+button('confirm','Confirm &amp; start studying',true)+'</div><details class="destination-editor" '+(!subject||!p.unit?'open':'')+'><summary>Edit destination</summary><div class="smart-context"><label>Class<input name="subject" list="smart-classes" value="'+esc(subject)+'" maxlength="80"'+(this.fixedClass?' readonly':'')+'></label>'+
      '<label>Unit<input name="unit" list="smart-units" value="'+esc(unitName)+'" maxlength="160"></label></div>'+
      '<datalist id="smart-classes">'+classes.map(c=>'<option value="'+esc(c.name)+'"></option>').join('')+'</datalist><datalist id="smart-units">'+classUnits(classId)+'</datalist>'+
      '<label>Assessment<select name="assessment"></select></label><small data-context-hint></small></details>'+
      '<details><summary>Review and edit</summary><p>'+esc(p.summary)+'</p><label>Practice mode<select name="method">'+Object.entries(methodOptions).map(([key,title])=>'<option value="'+key+'"'+(p.method===key?' selected':'')+'>'+title+'</option>').join('')+'</select></label>'+
      p.items.map((item,index)=>'<fieldset data-proposal="'+index+'"><legend>'+esc(item.target)+'</legend><label><input type="checkbox" name="include" checked> Include '+esc(item.basis==='source'?'source question':'new practice')+'</label><label>Question<input name="term" maxlength="160" value="'+esc(item.term)+'"></label><label>Answer<textarea name="answer" maxlength="500">'+esc(item.answer)+'</textarea></label>'+
      (item.distractors.length?'<p>Other choices · '+item.distractors.map(esc).join(' · ')+'</p>':'')+(item.alternatives.length?'<p>Also accepted · '+item.alternatives.map(esc).join(' · ')+'</p>':'')+
      '<blockquote>'+esc(item.evidence)+'</blockquote></fieldset>').join('')+'</details>'+button('new','Choose other material'),'You’re ready to study.');
    const classInput=this.dialog.querySelector('[name=subject]'),unitInput=this.dialog.querySelector('[name=unit]');
    let previousClass;
    const select=this.dialog.querySelector('[name=assessment]');
    const hint=()=>{
      const id=classes.find(c=>c.name.trim().toLowerCase()===classInput.value.trim().toLowerCase())?.id;
      if(id!==previousClass||!select.options.length){
        const tests=testsFor(id),fixed=this.fixedAssessment;
        if(fixed&&fixed.classId===id&&!tests.some(a=>a.id===fixed.id))tests.unshift(fixed);
        select.innerHTML='<option value="">No assessment</option>'+tests.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name)+'</option>').join('');
        const suggested=tests.find(a=>a.id===this.context?.suggestedAssessmentId);
        select.value=fixed&&fixed.classId===id?fixed.id:suggested?.id||suggestedAssessment(tests,unitName,p.summary);
        previousClass=id;
      }
      this.dialog.querySelector('[data-destination]').textContent=[classInput.value,unitInput.value,select.value?select.selectedOptions[0].textContent:''].filter(Boolean).join(' · ');
      this.dialog.querySelector('#smart-units').innerHTML=classUnits(id);
      this.dialog.querySelector('[data-context-hint]').textContent=existing(id)+' · '+(units.some(u=>u.class_id===id&&u.name.toLowerCase()===unitInput.value.trim().toLowerCase())?'Use existing unit':'Create unit on confirmation');
    };
    select.onchange=classInput.oninput=unitInput.oninput=hint;hint();this.message(p.warnings.join(' '));
  }
  async confirm(){
    const get=name=>this.dialog.querySelector('[name='+name+']').value.trim();
    const selected=[...this.dialog.querySelectorAll('[data-proposal]')].filter(row=>row.querySelector('[name=include]').checked).map(row=>({
      index:Number(row.dataset.proposal),term:row.querySelector('[name=term]').value.trim(),answer:row.querySelector('[name=answer]').value.trim()}));
    if(!get('subject')||!get('unit')||!selected.length||selected.some(i=>!i.term||!i.answer))throw Error('Choose a class, unit and at least one complete study item.');
    const method=get('method');
    this.message('Saving approved material…');
    const result=await this.portal.rpc('confirm_smart_import_for_assessment',{p_assessment:get('assessment')||null,p_job:this.draft.id,p_class:get('subject'),p_unit:get('unit'),p_items:selected});
    if(!this.active())return;
    this.draft.result=result;this.ready(result,method);await this.start();
  }
  ready(result,method=result.method){
    this.result=result;this.method=method;
    this.panel('<h3>Study material saved</h3>'+button('start','Start studying',true)+button('new','Choose other material'));
  }
  async start(){
    const r=this.result;
    this.portal.ingest('classes',[r.class],{confirmed:true});
    this.portal.ingest('study_materials',[r.material],{confirmed:true});
    await this.onChange(r.class.id);
    if(!this.active())return;
    if(this.onStart){
      this.dialog.close();
      return this.onStart({classId:r.class.id,unitId:r.unit_id,assessmentId:r.assessment_id,method:this.method,cards:r.cards,jobId:this.draft.id});
    }
    const start=document.createElement('button');
    Object.assign(start.dataset,{startStudy:r.class.id,studyUnit:r.unit_id,studyFocus:'practice',studyMethod:this.method,studyCards:JSON.stringify(r.cards),smartJob:this.draft.id});if(r.assessment_id)start.dataset.studyAssessment=r.assessment_id;
    this.dialog.append(start);this.dialog.close();start.click();start.remove();
  }
  async act(action){
    if(action==='manual-term'){
      const open=[...document.querySelectorAll('[data-study-content]')].find(n=>n.dataset.studyClass===this.context?.classId&&n.offsetWidth);
      const add=open?.querySelector('[data-study-action="add-content"]');if(add){this.dialog.close();add.click();}return;
    }
    if(action==='close'){this.dialog.close();return;}
    if(this.busy||!this.active())return;
    if(action==='new'){this.welcome();return;}
    if(action==='paste'){
      const notes=this.dialog.querySelector('[name=notes]').value.trim();
      if(!notes)throw Error('Paste your notes first.');
      return this.upload(new File([notes],'Study notes.txt',{type:'text/plain'}));
    }
    this.busy=true;
    try{
      if(action==='retry-upload'){await this.uploads.retry(this.uploadJob.id);await this.afterUpload();}
      if(action==='prepare')await this.prepare();
      if(action==='basic')await this.basic();
      if(action==='existing')await this.readExisting(this.existingMaterial);
      if(action==='resume'){this.context={};this.fixedClass=this.fixedAssessment=null;this.draft=this.access.latest;await this.review();}
      if(action==='confirm')await this.confirm();
      if(action==='start')await this.start();
    }finally{this.busy=false;}
  }
}
