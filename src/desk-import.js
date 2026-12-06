import {missingContext} from './question-quality.js';
import {SmartImport} from './smart-import.js';
import {materialPicker,materialTitle} from './material-picker.js';
import {MAX_SOURCE_BYTES,upcomingTests,suggestedAssessment} from './import-context.js';
import {extractSource} from './sources.js';
import {importCoverage,personalText,splitImport,maxParts} from './import-coverage.js';
import {canUseAI} from './desk-ai-choice.js';
import {esc} from '../preview/ui.js';

const action=(id,label,primary=false)=>'<button type="button" class="btn'+(primary?'':' secondary')+'" data-smart="'+id+'">'+esc(label)+'</button>';
export class DeskImport extends SmartImport{
  welcome(){
    this.panel('<div data-picker></div><details><summary>Paste notes or check text before sending</summary><label><input type="checkbox" name="inspect"> Inspect extracted text first</label><label>Notes<textarea name="notes" maxlength="60000"></textarea></label>'+action('paste','Prepare notes')+'</details>'+ (this.access?.latest?.proposal?action('resume','Reopen prepared material'):''));
    this.dialog.querySelector('[data-picker]').append(materialPicker(true,files=>this.upload(files),msg=>this.message(msg),{multiple:true}));
  }
  async upload(source){
    if(!this.active()||this.busy)return;
    const files=Array.isArray(source)?source:[source];
    if(!files.length||files.length>8||files.some(f=>f.size>MAX_SOURCE_BYTES))throw Error('Choose up to eight files, each 20 MiB or smaller.');
    const inspect=this.dialog.querySelector('[name=inspect]')?.checked;
    this.busy=true;this.entries=[];this.parts=[];this.restoredCoverage=null;this.draft=null;this.result=null;
    this.panel('<p>Saving the originals to your private materials…</p>','Preparing your schoolwork');
    try{
      for(const [i,file] of files.entries()){
        if(!this.active())return;
        this.message('Saving file '+(i+1)+' of '+files.length+'…');
        const job=this.uploads.add(file,this.context?.classId||null,null,true);
        const entry={name:materialTitle(file.name),sections:[],issues:[],file:job.id};this.entries.push(entry);
        void this.portal.rpc('smart_import_started',{p_student:this.student,p_file:job.id}).catch(()=>{});
        await job.done;if(!this.active())return;
        if(job.state!=='saved'){entry.issues.push('Upload failed. Select this file again before including it.');continue;}
        entry.material=job.result.material.id;entry.file=job.result.file.id;
        this.message('Reading '+entry.name+' on this device…');this.controller=new AbortController();
        try{Object.assign(entry,importCoverage(await extractSource(file,this.config,{signal:this.controller.signal,forStudy:true})));}
        catch(e){entry.issues.push(e.message||'This file could not be read.');}
      }
      if(!this.active())return;
      if(inspect||this.access?.review_each_upload||this.entries.some(e=>e.issues.length||e.sections.some(s=>personalText(s.text))))this.editor();
      else await this.generate();
    }catch(e){if(this.active()){this.editor();this.message(e.message);}}finally{this.busy=false;}
  }
  editor(){
    const blocks=this.entries.map((entry,i)=>{
      const personal=entry.sections.some(s=>personalText(s.text));
      const open=personal||this.access?.review_each_upload||!entry.sections.some(s=>s.text)||!entry.issues.length;
      const sections=entry.sections.length?entry.sections:[{locator:'Checked notes',text:''}];
      const fields=sections.map((section,j)=>'<label>'+esc(section.locator)+'<textarea data-entry="'+i+'" data-section="'+j+'">'+esc(section.text)+'</textarea></label>').join('');
      return '<section><h3>'+esc(entry.name)+'</h3>'+entry.issues.map(issue=>'<p>'+esc(issue)+'</p>').join('')+
        (personal?'<p>Remove personal details before sending this text.</p>':'')+
        (entry.material?'<details '+(open?'open':'')+'><summary>Inspect and edit source text</summary>'+fields+'</details>':'')+'</section>';
    });
    this.panel('<p>OpenAI will receive the readable, de-identified text. Leave any section blank to exclude it.</p>'+blocks.join('')+
      action('send-checked','Prepare checked text',true)+action('new','Choose other material'),'Check source text');
  }
  async generate(){
    const grant=await this.portal.rpc('smart_import_access',{p_student:this.student});
    if(!this.active())return;
    if(!canUseAI(grant))throw Error('AI preparation needs current permission. Open AI study choices in Account.');
    const plan=this.entries.flatMap(e=>splitImport(e.sections).map(sections=>({entry:e,sections})));
    if(!plan.length||plan.length>maxParts)throw Error('This selection needs '+plan.length+' preparation requests. Choose a smaller set or edit the text to fit 1–'+maxParts+' requests. Nothing new was sent.');
    if(plan.some(p=>p.sections.map(s=>s.text).join('\n').trim().length<12))throw Error('One part has too little readable text. Add checked notes or leave that part blank.');
    if(plan.some(p=>p.sections.some(s=>personalText(s.text))))throw Error('Remove personal details from the marked material before preparing it.');
    const {data}=await this.portal.client.auth.getSession();if(!this.active())return;
    if(!data.session)throw Error('Sign in again to continue.');
    this.panel('<p>You can close this window while preparation runs.</p>','Preparing your schoolwork');
    this.parts=[];this.checkpoint(false);
    try{
      for(const [i,part] of plan.entries()){
        if(!this.active())return;
        this.message('Preparing '+(i+1)+' of '+plan.length+' · '+part.entry.name);
        const res=await fetch(this.config.supabaseUrl+'/functions/v1/smart-import',{method:'POST',signal:AbortSignal.timeout(55000),headers:{apikey:this.config.publishableKey,Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify({student:this.student,material:part.entry.material,file:part.entry.file,sections:part.sections,deidentified:true})});
        const out=await res.json();if(!this.active())return;
        if(!res.ok||!out.proposal)throw Error(out.error||'Preparation is incomplete.');
        this.parts.push({...part,...out});this.access.latest={...out,material_id:part.entry.material};this.checkpoint(false);
      }
      this.checkpoint(true);await this.batchReview();
    }catch(e){
      if(!this.active())return;
      this.panel('<p>'+this.parts.length+' of '+plan.length+' parts prepared. Your private files are kept. A retry reuses completed requests.</p>'+action('retry-parts','Retry preparation',true)+action('edit-text','Inspect text')+action('new','Choose other material'),'Preparation interrupted');
      this.message(e.message);
    }
  }
  get receiptKey(){return 'admit-desk-import-'+this.student;}
  checkpoint(complete,confirmedIds=null){
    try{sessionStorage.setItem(this.receiptKey,JSON.stringify({complete,confirmed:Boolean(confirmedIds),ids:confirmedIds||this.parts.map(p=>p.id),context:{classId:this.context?.classId,assessmentId:this.context?.assessmentId,unitName:this.context?.unitName},coverage:this.entries.map(e=>({material:e.material,total:e.sections.length,missing:e.sections.filter(s=>!s.text.trim()).length,issues:e.issues.length,failed:!e.material}))}));}catch{}
  }
  async resumeBatch(){
    let receipt;try{receipt=JSON.parse(sessionStorage.getItem(this.receiptKey));}catch{}
    if(!receipt){this.context={};this.fixedClass=this.fixedAssessment=null;this.draft=this.access.latest;if(!this.draft?.proposal)throw Error('No saved draft was found.');await this.review();this.message('Showing the most recent preparation request saved for this account.');return;}
    if(!receipt.complete){this.panel('<p>An earlier preparation stopped before all parts were ready. Re-select the same files to reuse prepared text.</p>'+action('new','Choose files',true),'Preparation incomplete');return;}
    const rows=await this.portal.rpc('desk_import_drafts',{p_student:this.student,p_jobs:receipt.ids});
    if(!this.active())return;
    if(rows.length!==receipt.ids.length)throw Error('Part of this draft is no longer available. Re-select the source files.');
    this.entries=[];this.parts=[];this.context=receipt.context||{};
    this.fixedClass=this.portal.data.classes.find(c=>c.id===this.context.classId)?.name;
    this.fixedAssessment=this.portal.data.assessments?.find(a=>a.id===this.context.assessmentId);
    if(rows.length&&rows.every(r=>r.result)){this.savedSet(rows.map(r=>r.result),rows[0].id);return;}
    for(const r of rows){
      let entry=this.entries.find(e=>e.material===r.material);
      if(!entry){entry={material:r.material,file:r.file,name:materialTitle(r.name),sections:[],issues:[]};this.entries.push(entry);}
      entry.sections.push(...r.sections);this.parts.push({...r,entry});
    }
    this.restoredCoverage=receipt.coverage;await this.batchReview();
  }
  async batchReview(){
    const classes=this.portal.data.classes.filter(c=>!c.archivedAt);
    const chosen=this.entries.map((entry,i)=>{
      const parts=this.parts.filter(p=>p.entry===entry),first=parts[0]?.proposal;
      const field=(item,k)=>'<label>'+esc(k==='term'?'Question':'Answer')+'<textarea name="'+k+'" maxlength="'+(k==='term'?160:500)+'">'+esc(item[k])+'</textarea></label>';
      const subject=this.fixedClass||classes.find(c=>c.id===this.context?.suggestedClassId)?.name||first?.subject||'';
      const unit=this.context?.unitName||first?.unit||'';
      const exams=upcomingTests(this.portal.data.assessments||[],classes.find(c=>c.name===subject)?.id,new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Qatar'}));
      if(this.fixedAssessment&&!exams.some(a=>a.id===this.fixedAssessment.id))exams.unshift(this.fixedAssessment);
      const exam=this.fixedAssessment?.id||this.context?.suggestedAssessmentId||suggestedAssessment(exams,unit,first?.summary||'');
      const items=parts.flatMap(p=>(p.result?[]:p.proposal.items).map((item,j)=>'<fieldset data-job="'+esc(p.id)+'" data-index="'+j+'"><label><input type="checkbox" name="include" '+(missingContext(item.term)?'':'checked')+'> '+esc(item.target)+'</label>'+field(item,'term')+field(item,'answer')+'<blockquote>'+esc(item.evidence)+'</blockquote></fieldset>'));
      const warnings=[...new Set([...entry.issues,...parts.flatMap(p=>p.proposal.warnings)])];
      if(parts.some(p=>p.proposal.items.some(item=>missingContext(item.term))))warnings.push('Questions with missing context have been left unchecked. Edit them to include the material needed to answer.');
      if(parts.some(p=>p.proposal.subject!==first?.subject||p.proposal.unit!==first?.unit))warnings.push('Different sections suggested different topics. Check the destination before confirming.');
      const restored=this.restoredCoverage?.find(c=>c.material===entry.material);
      const total=restored?.total??entry.sections.length,missing=restored?.missing??entry.sections.filter(s=>!s.text.trim()).length;
      const coverage=(total-missing)+' of '+total+' source section'+(total===1?'':'s')+' readable';
      const savedCount=parts.filter(p=>p.result).length;
      return '<section data-file="'+i+'"><h3>'+esc(entry.name)+'</h3><p>'+esc([subject,unit].filter(Boolean).join(' · '))+'</p><p>'+items.length+' practice item'+(items.length===1?'':'s')+' · '+coverage+'</p>'+warnings.map(w=>'<p>'+esc(w)+'</p>').join('')+(restored?.issues?'<p>The original had extraction warnings. Only the checked text was prepared.</p>':'')+
       (items.length?'<details '+(!subject||!unit?'open':'')+'><summary>Edit destination and questions</summary><label>Class<input name="subject" maxlength="80" list="import-classes" value="'+esc(subject)+'" '+(this.fixedClass?'readonly':'')+'></label><label>Unit<input name="unit" maxlength="160" value="'+esc(unit)+'"></label><label>Assessment<select name="exam"><option value="">No assessment</option>'+exams.map(a=>'<option value="'+esc(a.id)+'" '+(a.id===exam?'selected':'')+'>'+esc(a.name)+'</option>').join('')+'</select></label>'+items.join('')+'</details>':'')+'</section>';
    });
    const count=this.parts.reduce((n,p)=>n+(p.result?0:p.proposal.items.filter(i=>!missingContext(i.term)).length),0);
    if(this.parts.length&&this.parts.every(p=>p.result)){this.savedSet(this.parts.map(p=>p.result),this.parts[0].id);return;}
    const editable=this.parts.some(p=>!p.result&&p.proposal.items.length);
    const absent=this.restoredCoverage?.filter(c=>!this.entries.some(e=>e.material===c.material)).length||0;
    this.panel((editable?action('approve-batch','Confirm & start studying',true):'<p>Add more source material to prepare useful practice.</p>')+chosen.join('')+(absent?'<p>'+absent+' original file(s) did not contribute readable text.</p>':'')+'<datalist id="import-classes">'+classes.map(c=>'<option value="'+esc(c.name)+'"></option>').join('')+'</datalist>'+action('edit-text','Inspect and edit source text')+action('new','Choose other material'),count?'Your practice is ready':editable?'Edit incomplete questions':'No verified questions');
  }
  async approveBatch(){
    const parts=[];
    for(const block of this.dialog.querySelectorAll('[data-file]')){
      const groups=new Map();
      for(const row of block.querySelectorAll('[data-job]')){
        if(!row.querySelector('[name=include]').checked)continue;
        const key=row.dataset.job,item={index:Number(row.dataset.index),term:row.querySelector('[name=term]').value.trim(),answer:row.querySelector('[name=answer]').value.trim()};
        if(missingContext(item.term))throw Error('Include the missing information in the question, or leave it out of the set.');
        if(!item.term||!item.answer)throw Error('Complete each selected question and answer.');
        if(!groups.has(key))groups.set(key,[]);groups.get(key).push(item);
      }
      for(const [job,items] of groups){
        const subject=block.querySelector('[name=subject]').value.trim(),unit=block.querySelector('[name=unit]').value.trim();
        if(!subject||!unit)throw Error('Choose a class and unit under Edit destination.');
        parts.push({job,items,subject,unit,assessment:block.querySelector('[name=exam]').value||null});
      }
    }
    if(!parts.length)throw Error('Select at least one question.');
    this.message('Saving your approved material…');
    const results=await this.portal.rpc('confirm_desk_import',{p_student:this.student,p_parts:parts});
    if(!this.active())return;
    this.access.latest={...this.access.latest,result:results[0]};
    this.checkpoint(true,parts.map(p=>p.job));
    this.savedSet(results,parts[0].job);await this.start();
  }
  savedSet(results,firstJob){
    const first=results[0],same=results.filter(r=>r.unit_id===first.unit_id&&r.assessment_id===first.assessment_id);
    this.draft={id:firstJob};this.result={...first,cards:[...new Set(same.flatMap(r=>r.cards))]};this.method=first.method;
    this.ready(this.result,this.method);
  }
  async act(id){
    if(!['edit-text','send-checked','approve-batch','retry-parts','resume'].includes(id))return super.act(id);
    if(this.busy||!this.active())return;this.busy=true;
    try{
      if(id==='edit-text')this.editor();
      if(id==='resume')await this.resumeBatch();
      if(id==='approve-batch')await this.approveBatch();
      if(id==='send-checked'){
        for(const field of this.dialog.querySelectorAll('[data-entry]')){
          const e=this.entries[Number(field.dataset.entry)],i=Number(field.dataset.section);
          e.sections[i]={locator:e.sections[i]?.locator||'Checked notes',text:field.value.trim()};
        }
      }
      if(id==='send-checked'||id==='retry-parts')await this.generate();
    }finally{this.busy=false;}
  }
}
