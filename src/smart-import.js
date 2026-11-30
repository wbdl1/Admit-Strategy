import {extractSource} from './sources.js';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const methodOptions={quiz_written:'Written quiz',quiz_choice:'Multiple choice',flashcard:'Flashcards'};
const button=(action,label,primary=false)=>'<button type="button" class="btn'+(primary?'':' secondary')+'" data-smart="'+action+'">'+label+'</button>';
const fileTypes='.pdf,.docx,.pptx,.txt,.csv,.md,.jpg,.jpeg,.png,.webp';

export class SmartImport {
  constructor({portal,config,uploads,isActive,onChange}) {
    Object.assign(this,{portal,config,uploads,isActive,onChange});
    this.student=portal.studentId;
  }
  active(){return !this.disposed&&this.portal.studentId===this.student&&this.isActive();}
  dispose(){this.disposed=true;this.controller?.abort();this.dialog?.remove();}
  async mount(){
    if(!this.active()||!document.querySelector('[data-smart-entry]'))return;
    if(!this.access){
      this.access=await (this.loading??=this.portal.rpc('smart_import_access',{p_student:this.student}).catch(()=>({})));
    }
    if(!this.active()||!this.access.tester)return;
    const root=document.querySelector('[data-smart-entry]');
    if(!root||root.firstElementChild)return;
    root.innerHTML='<button type="button" class="btn">What are you studying?</button>';
    root.firstElementChild.onclick=()=>this.open();
  }
  open(){
    if(!this.active()||!this.access?.tester)return;
    if(!this.dialog){
      this.dialog=document.createElement('dialog');
      this.dialog.className='source-dialog smart-import';
      this.dialog.setAttribute('aria-label','Smart Import');
      document.body.append(this.dialog);
      this.dialog.onclick=e=>{const b=e.target.closest('[data-smart]');if(b)this.act(b.dataset.smart).catch(err=>this.message(err.message));};
      this.dialog.onchange=e=>{if(e.target.name==='sourceFile'&&e.target.files[0])this.upload(e.target.files[0]).catch(err=>this.message(err.message));};
        this.welcome();
    }
    if(!this.dialog.open)this.dialog.showModal();
  }
  panel(html){
    if(!this.active())return;
    this.dialog.innerHTML='<div class="smart-head"><h2>What are you studying?</h2>'+button('close','Close')+'</div><p role="status" aria-live="polite"></p>'+html;
    this.dialog.scrollTop=0;
  }
  message(text){const n=this.dialog?.querySelector('[role=status]');if(this.active()&&n)n.textContent=text;}
  welcome(){
    const latest=this.access.latest;
    this.panel((latest?.proposal?button('resume',latest.result?'Study last import':'Resume prepared draft'):'')+
      (this.access.enabled?'<p>Choose one school document or paste notes. You can check the text before sending it to OpenAI.</p><label>Choose file<input type="file" name="sourceFile" accept="'+fileTypes+'"></label><p class="muted">Up to 5 MB and 24 text sections. Photos use local printed-English OCR.</p><label>Or paste notes<textarea name="notes" maxlength="18000"></textarea></label>'+button('paste','Use these notes',true):'<p>AI preparation is switched off. Existing material is available in Study.</p>'));
  }
  async existing(material){
    this.open();if(!this.dialog||this.busy)return;
    const row=await this.portal.result(this.portal.client.from('files').select('id,original_name,storage_path,byte_size,mime_type').eq('id',material.fileId).eq('student_id',this.student).single());
    if(!this.active())return;
    if(row.byte_size>5242880)throw Error('Choose a source under 5 MB.');
    const {data,error}=await this.portal.client.storage.from('student-files').download(row.storage_path);
    if(error)throw Error('Could not open the private file. Retry from Files.');
    if(!this.active())return;
    this.fixedClass=this.portal.data.classes.find(c=>c.id===material.classId)?.name;
    this.saved={material:material.id,file:row.id};
    await this.read(new File([data],row.original_name,{type:row.mime_type}));
  }
  async upload(file){
    if(!this.active()||this.busy)return;
    if(file.size>5242880)throw Error('Choose a source under 5 MB.');
    this.busy=true;this.fixedClass=null;
    try{
      this.panel('<p>Your original will be saved in private Files.</p>');
      this.message('Material selected. Saving your private file…');
      this.uploadJob=this.uploads.add(file,null,null,true);
      void this.portal.rpc('smart_import_started',{p_student:this.student,p_file:this.uploadJob.id}).catch(()=>{});
      this.selected=file;
      await this.uploadJob.done;
      await this.afterUpload();
    }finally{this.busy=false;}
  }
  async afterUpload(){
    if(!this.active())return;
    if(this.uploadJob.state!=='saved'){
      this.panel(button('retry-upload','Retry upload',true)+button('new','Choose other material'));
      this.message(this.uploadJob.error?.message||'Upload was interrupted. The selection is kept here.');return;
    }
    this.saved={material:this.uploadJob.result.material.id,file:this.uploadJob.result.file.id};
    await this.read(this.selected);
  }
  async read(file){
    this.panel('<p>Reading your document on this device…</p>');
    this.controller=new AbortController();
    try{
      const extraction=await extractSource(file,this.config,{signal:this.controller.signal});
      if(!this.active())return;
      this.sections=extraction.photo?[{locator:'Photo · checked text',text:extraction.text}]:extraction.sections;
      if(this.sections.length>24)throw Error('Split this document into 24 pages or slides per import.');
      this.sections=this.sections.filter(s=>s.text.trim());
      if(!this.sections.length)throw Error('No readable text found. Paste checked text or choose a clearer source.');
      this.transcript();
    }catch(e){if(this.active()){this.panel(button('new','Choose or paste material'));this.message(e.message);}}
  }
  transcript(){
    this.panel('<h3>Check what OpenAI will receive</h3><p>Owner test using synthetic or de-identified material. Remove names, contact details and student identifiers. Only the checked text is sent.</p>'+
      '<label><input type="checkbox" name="consent"> I checked this material and it contains no personal information.</label>'+
      button('prepare','Prepare study material',true)+button('new','Choose other material')+
      '<details'+(this.selected?.type?.startsWith('image/')?' open':'')+'><summary>Review and edit source text</summary>'+this.sections.map((s,i)=>'<label>'+esc(s.locator)+'<textarea data-section="'+i+'">'+esc(s.text)+'</textarea></label>').join('')+'</details>');
    this.message('Material added. Private file saved.');
  }
  async prepare(){
    if(!this.dialog.querySelector('[name=consent]').checked)throw Error('Check the text and confirm it is de-identified before sending.');
    this.sections=this.sections.map((s,i)=>({...s,text:this.dialog.querySelector('[data-section="'+i+'"]').value.trim()})).filter(s=>s.text);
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
      this.access.latest=out;this.draft=out;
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
    const subject=this.fixedClass||p.subject;
    const classId=classes.find(c=>c.name.toLowerCase()===subject.toLowerCase())?.id;
    const classUnits=id=>units.filter(u=>u.class_id===id).map(u=>'<option value="'+esc(u.name)+'"></option>').join('');
    const existing=id=>id?'Use existing class':'Create class on confirmation';
    const targets=new Set(p.items.map(i=>i.target)).size;
    this.panel('<h3>Your study material is ready</h3><p>'+targets+' learning target'+(targets===1?'':'s')+' · '+p.items.length+' practice item'+(p.items.length===1?'':'s')+'</p>'+
      '<div class="smart-context"><label>Class<input name="subject" list="smart-classes" value="'+esc(subject)+'" maxlength="80"'+(this.fixedClass?' readonly':'')+'></label>'+
      '<label>Unit<input name="unit" list="smart-units" value="'+esc(p.unit)+'" maxlength="160"></label></div>'+
      '<datalist id="smart-classes">'+classes.map(c=>'<option value="'+esc(c.name)+'"></option>').join('')+'</datalist><datalist id="smart-units">'+classUnits(classId)+'</datalist>'+
      '<small data-context-hint></small><div class="smart-primary">'+button('confirm','Confirm &amp; start studying',true)+'</div>'+
      '<details><summary>Review and edit</summary><p>'+esc(p.summary)+'</p><label>Practice mode<select name="method">'+Object.entries(methodOptions).map(([key,title])=>'<option value="'+key+'"'+(p.method===key?' selected':'')+'>'+title+'</option>').join('')+'</select></label>'+
      p.items.map((item,index)=>'<fieldset data-proposal="'+index+'"><legend>'+esc(item.target)+'</legend><label><input type="checkbox" name="include" checked> Include '+esc(item.basis==='source'?'source question':'new practice')+'</label><label>Question<input name="term" maxlength="160" value="'+esc(item.term)+'"></label><label>Answer<textarea name="answer" maxlength="500">'+esc(item.answer)+'</textarea></label>'+
      (item.distractors.length?'<p>Other choices · '+item.distractors.map(esc).join(' · ')+'</p>':'')+(item.alternatives.length?'<p>Also accepted · '+item.alternatives.map(esc).join(' · ')+'</p>':'')+
      '<blockquote>'+esc(item.evidence)+'</blockquote></fieldset>').join('')+'</details>'+button('new','Choose other material'));
    const classInput=this.dialog.querySelector('[name=subject]'),unitInput=this.dialog.querySelector('[name=unit]');
    const hint=()=>{
      const id=classes.find(c=>c.name.trim().toLowerCase()===classInput.value.trim().toLowerCase())?.id;
      this.dialog.querySelector('#smart-units').innerHTML=classUnits(id);
      this.dialog.querySelector('[data-context-hint]').textContent=existing(id)+' · '+(units.some(u=>u.class_id===id&&u.name.toLowerCase()===unitInput.value.trim().toLowerCase())?'Use existing unit':'Create unit on confirmation');
    };
    classInput.oninput=unitInput.oninput=hint;hint();this.message(p.warnings.join(' '));
  }
  async confirm(){
    const get=name=>this.dialog.querySelector('[name='+name+']').value.trim();
    const selected=[...this.dialog.querySelectorAll('[data-proposal]')].filter(row=>row.querySelector('[name=include]').checked).map(row=>({
      index:Number(row.dataset.proposal),term:row.querySelector('[name=term]').value.trim(),answer:row.querySelector('[name=answer]').value.trim()}));
    if(!get('subject')||!get('unit')||!selected.length||selected.some(i=>!i.term||!i.answer))throw Error('Choose a class, unit and at least one complete study item.');
    const method=get('method');
    this.message('Saving approved material…');
    const result=await this.portal.rpc('confirm_smart_import',{p_job:this.draft.id,p_class:get('subject'),p_unit:get('unit'),p_items:selected});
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
    const start=document.createElement('button');
    Object.assign(start.dataset,{startStudy:r.class.id,studyUnit:r.unit_id,studyFocus:'practice',studyMethod:this.method,studyCards:JSON.stringify(r.cards),smartJob:this.draft.id});
    this.dialog.append(start);this.dialog.close();start.click();start.remove();
  }
  async act(action){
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
      if(action==='resume'){this.draft=this.access.latest;await this.review();}
      if(action==='confirm')await this.confirm();
      if(action==='start')await this.start();
    }finally{this.busy=false;}
  }
}
