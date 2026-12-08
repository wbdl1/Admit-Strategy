import {missingContext} from './question-quality.js';
import {SmartImport} from './smart-import.js';
import {materialPicker,materialTitle} from './material-picker.js';
import {upcomingTests,suggestedAssessment} from './import-context.js';
import {extractSource} from './sources.js';
import {importCoverage,personalText,splitImport,maxParts} from './import-coverage.js';
import {canUseAI} from './desk-ai-choice.js';
import {validateSelection} from './files.js';
import {appendFiles,destinations,sharedQuestions} from './import-batch.js';
import {esc} from '../preview/ui.js';

const boardPhoto=file=>/\.jpe?g$/i.test(file?.name||'')&&file.size>0&&file.size<=4*1024*1024;
const action=(id,label,primary=false)=>'<button type="button" class="btn'+(primary?'':' secondary')+'" data-smart="'+id+'">'+esc(label)+'</button>';
export class DeskImport extends SmartImport{
  welcome(){
    this.clearPhotoUrls();this.selection=[];this.selectionVersion=(this.selectionVersion||0)+1;this.selecting=true;
    this.canPrepare=canUseAI(this.access);
    const classes=this.portal.data.classes.filter(c=>!c.archivedAt);
    const destination=this.context?.askDestination||!this.context?.classId;
    this.panel('<div data-picker></div><div data-selection></div>'+
      (destination?'<label data-destination hidden>Where would you like to add these files?<select name="destination">'+
        (this.canPrepare?'<option value="auto">Let AI organize my material</option>':'<option value="private">Private materials</option>')+
        classes.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('')+
        (this.canPrepare?'<option value="new">Create a new class</option>':'')+'</select></label>'+
        '<label data-new-class hidden>New class name<input name="newClass" maxlength="80" autocomplete="off"></label>':'')+
      '<div data-process hidden>'+action('process',this.canPrepare?'Prepare study material':'Save private files',true)+'</div>'+
      (this.canPrepare?'<details><summary>Paste notes or check text before sending</summary><label><input type="checkbox" name="inspect"> Inspect extracted text first</label><label>Notes<textarea name="notes" maxlength="60000"></textarea></label>'+action('paste','Add notes')+'</details>':'')+
      (this.canPrepare&&this.access?.latest?.proposal?action('resume','Reopen prepared material'):''),'Add study material');
    this.dialog.querySelector('[data-picker]').append(materialPicker(this.canPrepare,files=>this.upload(files),msg=>this.message(msg),{multiple:true}));
    this.dialog.querySelector('.material-copy h3')?.remove();
    const select=this.dialog.querySelector('[name=destination]');
    if(select){
      if(classes.some(c=>c.id===this.context?.classId))select.value=this.context.classId;
      select.onchange=()=>{this.dialog.querySelector('[data-new-class]').hidden=select.value!=='new';};
    }
  }
  async upload(source){
    if(!this.active()||this.busy)return;
    if(!this.selecting)this.welcome();
    const version=this.selectionVersion;
    const incoming=Array.isArray(source)?source:[source];
    const select=async()=>{
      if(!this.active()||this.busy||version!==this.selectionVersion)return;
      const added=await appendFiles(this.selection,incoming);
      if(!this.active()||version!==this.selectionVersion)return;
      this.selection=added.files;this.showSelection();this.message(added.message);
    };
    this.adding=(this.adding||Promise.resolve()).catch(()=>{}).then(select);
    await this.adding;
  }
  clearPhotoUrls(){for(const url of this.photoUrls||[])URL.revokeObjectURL(url);this.photoUrls=[];}
  dispose(){this.clearPhotoUrls();super.dispose();}
  showSelection(){
    this.clearPhotoUrls();
    const has=this.selection.length>0;
    const boards=this.canPrepare&&!this.access?.review_each_upload&&this.selection.some(boardPhoto);
    const process=this.dialog.querySelector('[data-process]');
    if(this.canPrepare)this.dialog.querySelector('.material-privacy').textContent=boards?'Board reading is for de-identified classroom writing only.':'Choose de-identified schoolwork. OpenAI receives the prepared text.';
    process.innerHTML=boards?'<p>OpenAI will receive each file marked Board photo. Choose only board writing, with no people, names or reflections.</p>'+action('process-boards','Read board & prepare',true)+action('process','Use text only'):action('process',this.canPrepare?'Prepare study material':'Save private files',true);
    this.dialog.querySelector('[data-selection]').innerHTML=this.selection.map((file,i)=>{
      let state='Selected';try{validateSelection(file);}catch(e){state=e.message;}
      let preview='';
      if(this.canPrepare&&/\.jpe?g$/i.test(file.name)){
        if(boardPhoto(file)){
          const url=URL.createObjectURL(file);this.photoUrls.push(url);preview='<img width="64" height="48" alt="" class="board-thumb" src="'+esc(url)+'">';
          state=boards?'Board photo':'Text-only reading';
        }else state='Text-only reading · board photos can be up to 4 MiB';
      }
      return '<div class="import-file-row">'+preview+'<span><strong>'+esc(file.name)+'</strong><small>'+esc(state)+'</small></span><button type="button" class="textlink" data-smart="remove-'+i+'" aria-label="Remove '+esc(file.name)+'">Remove</button></div>';
    }).join('');
    for(const node of this.dialog.querySelectorAll('[data-process],[data-destination]'))node.hidden=!has;
    const newName=this.dialog.querySelector('[data-new-class]');if(newName)newName.hidden=!has||this.dialog.querySelector('[name=destination]').value!=='new';
    const pick=this.dialog.querySelector('.choose-material');
    if(pick){pick.classList.toggle('secondary',has);const text=has?'Add more files':'Choose files';pick.firstChild.textContent=text;pick.querySelector('input').setAttribute('aria-label',text);}
  }
  progress(title){
    if(!this.active())return;
    this.panel('<div aria-live="polite">'+this.entries.map(e=>'<div class="import-file-row"><span><strong>'+esc(e.name)+'</strong><small>'+esc(e.state||'Waiting')+'</small></span></div>').join('')+'</div>',title);
  }
  async savedPhoto(row,context){
    const info=await this.portal.result(this.portal.client.from('files').select('id,original_name,mime_type,byte_size,storage_path').eq('id',row.file_id).eq('student_id',this.student).eq('state','ready').single());
    if(!this.active())return;
    if(info.mime_type!=='image/jpeg'||info.byte_size>4*1024*1024)throw Error('Board reading supports JPEG photos up to 4 MiB. Choose a smaller board-only crop.');
    const {data,error}=await this.portal.client.storage.from('student-files').download(info.storage_path);
    if(!this.active())return;if(error||data.size!==info.byte_size)throw Error('Could not open the saved photo. Try again.');
    const file=new File([data],info.original_name,{type:'image/jpeg'});
    this.reused??=new WeakMap();this.reused.set(file,{material:row.id,file:info.id});
    await this.launch(context,file);
  }
  async readEntry(entry){
    entry.failure=null;entry.issues=[];entry.state='Saving privately';this.progress('Preparing your schoolwork');
    try{
      if(!entry.material){
        if(!entry.job){
          entry.job=this.uploads.add(entry.original,this.context?.classId||null,null,this.canPrepare);
          if(this.canPrepare)void this.portal.rpc('smart_import_started',{p_student:this.student,p_file:entry.job.id}).catch(()=>{});
          await entry.job.done;
        }else await this.uploads.retry(entry.job.id);
        if(!this.active())return;
        if(entry.job.state!=='saved')throw entry.job.error||Error('Upload interrupted.');
        entry.material=entry.job.result.material.id;entry.file=entry.job.result.file.id;
      }
      if(!this.canPrepare){entry.state='Saved privately';return;}
      if(this.readBoards&&boardPhoto(entry.original)){
        entry.state='Reading board writing';this.progress('Preparing your schoolwork');
        const {data,error}=await this.portal.client.functions.invoke('smart-import',{body:{action:'read_board',file:entry.file,material:entry.material,student:this.student,notice:'board-only-image-2026-12-08',deidentified:true}});
        if(!this.active())return;
        if(error){const response=await error.context?.json?.().catch(()=>null);throw Error(response?.error||'The board reading could not finish. Retry this photo.');}
        const reading=data?.proposal?.board;
        if(!reading)throw Error('The board reading is incomplete. Retry this photo.');
        entry.sections=[{locator:'Board photo · AI reading',text:reading.text}];
        entry.issues=reading.status==='clear'&&reading.text?[]:[reading.status==='partial'?'Some writing was unclear. Check the reading below, or exclude this photo.':data.proposal.summary];
        entry.state=entry.issues.length?'Needs a closer look':'Board text ready';return;
      }
      entry.state='Reading on this device';this.progress('Preparing your schoolwork');
      this.controller=new AbortController();
      const coverage=importCoverage(await extractSource(entry.original,this.config,{signal:this.controller.signal,forStudy:true}));
      Object.assign(entry,coverage);entry.state=entry.issues.length?'Needs review':'Ready to prepare';
    }catch(e){entry.failure=e.message||'This file could not be read.';entry.state=entry.failure;}
  }
  async processSelection(readBoards=false){
    await this.adding;
    if(!this.selection?.length||!this.active()||!this.selecting)return;
    if(readBoards&&this.selection.length+this.selection.filter(boardPhoto).length>maxParts)throw Error('Choose fewer board photos in this batch. Each needs a reading and a practice preparation.');
    const destination=this.dialog.querySelector('[name=destination]')?.value;
    const newClass=destination==='new'?this.dialog.querySelector('[name=newClass]').value.trim():'';
    if(destination==='new'&&!newClass)throw Error('Enter a name for the new class.');
    if(destination){
      const existing=this.portal.data.classes.find(c=>c.id===destination);
      const same=existing&&this.context.classId===existing.id;
      this.context={...this.context,classId:existing?.id,newClass,unitName:same?this.context.unitName:undefined,assessmentId:same?this.context.assessmentId:undefined,suggestedAssessmentId:undefined,suggestedClassId:undefined};
      this.fixedClass=existing?.name||newClass;
      if(!same)this.fixedAssessment=null;
    }
    this.selecting=false;this.readBoards=readBoards;this.clearPhotoUrls();
    this.inspect=this.dialog.querySelector('[name=inspect]')?.checked;
    this.entries=this.selection.map(file=>({name:materialTitle(file.name),original:file,...this.reused?.get(file),sections:[],issues:[],state:'Waiting'}));
    this.parts=[];this.restoredCoverage=null;this.draft=null;this.result=null;
    for(const entry of this.entries){if(!this.active())return;await this.readEntry(entry);}
    if(this.active())await this.afterReading();
  }
  async afterReading(){
    const readable=this.entries.filter(e=>!e.failure);
    if(!this.canPrepare){
      await this.onChange();if(!this.active())return;
      this.progress('Private files');this.dialog.insertAdjacentHTML('beforeend',this.recovery()+action('new','Choose other files'));return;
    }
    if(!readable.length){this.progress('Files need attention');this.dialog.insertAdjacentHTML('beforeend',this.recovery()+action('new','Choose other files'));return;}
    if(this.inspect||this.access?.review_each_upload||readable.some(e=>e.issues.length||e.sections.some(s=>personalText(s.text))))this.editor();
    else await this.generate();
  }
  recovery(){
    return this.entries.map((entry,i)=>entry.failure?'<p>'+esc(entry.name)+' · '+esc(entry.failure)+'</p>'+
      (entry.original&&entry.job?.error?.retryable!==false?action('retry-file-'+i,'Retry '+entry.name):''):'').join('');
  }
  editor(){
    const blocks=this.entries.map((entry,i)=>{
      if(entry.failure&&!entry.prepareFailed)return '';
      const personal=entry.sections.some(s=>personalText(s.text));
      const open=personal||this.access?.review_each_upload||!entry.sections.some(s=>s.text)||!entry.issues.length;
      const sections=entry.sections.length?entry.sections:[{locator:'Checked notes',text:''}];
      const fields=sections.map((section,j)=>'<label>'+esc(section.locator)+'<textarea data-entry="'+i+'" data-section="'+j+'">'+esc(section.text)+'</textarea></label>').join('');
      return '<section><h3>'+esc(entry.name)+'</h3>'+entry.issues.map(issue=>'<p>'+esc(issue)+'</p>').join('')+
        (personal?'<p>Remove personal details before sending this text.</p>':'')+
        (entry.material?'<details '+(open?'open':'')+'><summary>Inspect and edit source text</summary>'+fields+'</details>':'')+'</section>';
    });
    this.panel('<p>OpenAI will receive the readable, de-identified text. Leave any section blank to exclude it.</p>'+blocks.join('')+this.recovery()+
      action('send-checked','Prepare checked text',true)+action('new','Choose other material'),'Check source text');
  }
  async generate(){
    let grant;try{grant=await this.portal.rpc('smart_import_access',{p_student:this.student});}catch{this.editor();throw Error('Could not check AI permission. Your files are saved. Try again when connected.');}
    if(!this.active())return;
    if(!canUseAI(grant)){this.editor();throw Error('AI preparation needs current permission. Open AI study choices in Account.');}
    const plan=this.entries.filter(e=>!e.failure).flatMap(e=>splitImport(e.sections).map(sections=>({entry:e,sections})));
    if(!plan.length||plan.length+this.parts.filter(p=>p.entry.failure).length+(this.readBoards?this.entries.filter(e=>boardPhoto(e.original)).length:0)>maxParts){this.editor();throw Error('Choose or edit enough text to fit 1–'+maxParts+' preparation requests.');}
    if(plan.some(p=>p.sections.some(s=>personalText(s.text)))){this.editor();throw Error('Remove personal details from the marked material before preparing it.');}
    const {data}=await this.portal.client.auth.getSession();if(!this.active())return;
    if(!data.session){this.editor();throw Error('Sign in again to continue.');}
    const key=p=>JSON.stringify([p.entry.material,p.sections]);
    const wanted=new Set(plan.map(key));
    this.parts=this.parts.filter(p=>wanted.has(key(p))||p.entry.failure);
    this.checkpoint(false);
    let paused='';
    for(const part of plan){
      if(!this.active())return;
      const entry=part.entry;
      if(this.parts.some(p=>key(p)===key(part)))continue;
      if(entry.failure)continue;
      if(paused){entry.failure=paused;entry.state=paused;entry.prepareFailed=true;continue;}
      entry.state='Preparing practice';this.progress('Preparing your schoolwork');
      try{
        if(part.sections.map(s=>s.text).join(' ').trim().length<12)throw Error('Too little readable text. Inspect or add notes for this file.');
        const res=await fetch(this.config.supabaseUrl+'/functions/v1/smart-import',{method:'POST',signal:AbortSignal.timeout(55000),headers:{apikey:this.config.publishableKey,Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify({student:this.student,material:entry.material,file:entry.file,sections:part.sections,deidentified:true})});
        const out=await res.json();if(!this.active())return;
        if(!res.ok||!out.proposal){
          if([401,402,403,429,503].includes(res.status))paused=out.error||'Preparation is temporarily unavailable.';
          throw Error(out.error||'Preparation is incomplete.');
        }
        this.parts.push({...part,...out});entry.state='Practice prepared';this.access.latest={...out,material_id:entry.material};this.checkpoint(false);
      }catch(e){entry.failure=e.message||'Preparation interrupted.';entry.state=entry.failure;entry.prepareFailed=true;}
    }
    if(!this.active())return;
    this.checkpoint(true);
    await this.batchReview();
  }
  get receiptKey(){return 'admit-desk-import-'+this.student;}
  checkpoint(complete,confirmedIds=null){
    try{sessionStorage.setItem(this.receiptKey,JSON.stringify({complete,confirmed:Boolean(confirmedIds),ids:confirmedIds||this.parts.map(p=>p.id),context:{classId:this.context?.classId,assessmentId:this.context?.assessmentId,unitName:this.context?.unitName,newClass:this.context?.newClass},coverage:this.entries.map(e=>({material:e.material,total:e.sections.length,missing:e.sections.filter(s=>!s.text.trim()).length,issues:e.issues.length,failed:Boolean(e.failure)||!e.material}))}));}catch{}
  }
  async resumeBatch(){
    let receipt;try{receipt=JSON.parse(sessionStorage.getItem(this.receiptKey));}catch{}
    if(this.access?.latest?.proposal?.board&&(!receipt||!receipt.complete)){
      const [row]=await this.portal.rpc('desk_import_drafts',{p_student:this.student,p_jobs:[this.access.latest.id]});
      if(!row||!this.active())return;
      const board=row.proposal.board;this.entries=[{material:row.material,file:row.file,name:materialTitle(row.name),sections:[{locator:'Board photo · AI reading',text:board.text}],issues:board.status==='clear'?[]:[row.proposal.summary]}];this.parts=[];this.selecting=false;this.editor();return;
    }
    if(!receipt){this.context={};this.fixedClass=this.fixedAssessment=null;this.draft=this.access.latest;if(!this.draft?.proposal)throw Error('No saved draft was found.');await this.review();this.message('Showing the most recent preparation request saved for this account.');return;}
    if(!receipt.complete&&!receipt.ids?.length){this.panel('<p>An earlier preparation stopped before all parts were ready. Re-select the same files to reuse prepared text.</p>'+action('new','Choose files',true),'Preparation incomplete');return;}
    if(!receipt.ids.length){this.welcome();this.message('Select the files to retry preparation.');return;}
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
    if(!receipt.complete)this.message('Only completed preparation is shown. Select any missing files again to finish them.');
  }
  async batchReview(){
    const classes=this.portal.data.classes.filter(c=>!c.archivedAt);
    const classesWithUnits=this.unitsForImport&&!this.context?.unitName?await this.unitsForImport():[];
    if(!this.active())return;
    const destinationsByFile=destinations(this.entries,this.parts,classes,classesWithUnits,this.context||{});
    const summaryParts=[];const chosen=this.entries.map((entry,i)=>{
      const parts=this.parts.filter(p=>p.entry===entry),first=parts[0]?.proposal;
      const field=(item,k)=>'<label>'+esc(k==='term'?'Question':'Answer')+'<textarea name="'+k+'" maxlength="'+(k==='term'?160:500)+'">'+esc(item[k])+'</textarea></label>';
      const {subject,unit}=destinationsByFile[i];
      const exams=upcomingTests(this.portal.data.assessments||[],classes.find(c=>c.name===subject)?.id,new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Qatar'}));
      if(this.fixedAssessment&&!exams.some(a=>a.id===this.fixedAssessment.id))exams.unshift(this.fixedAssessment);
      const exam=this.fixedAssessment?.id||this.context?.suggestedAssessmentId||suggestedAssessment(exams,unit,first?.summary||'');
      const items=parts.flatMap(p=>(p.result?[]:p.proposal.items).map((item,j)=>'<fieldset data-job="'+esc(p.id)+'" data-index="'+j+'"><label><input type="checkbox" name="include" '+(missingContext(item.term,item.answer)?'':'checked')+'> '+esc(item.target)+'</label>'+field(item,'term')+field(item,'answer')+'<blockquote>'+esc(item.evidence)+'</blockquote></fieldset>'));
      for(const p of parts.filter(p=>!p.result))summaryParts.push({subject,unit,items:p.proposal.items.filter(i=>!missingContext(i.term,i.answer)).map(item=>({...item,original:item}))});
      const warnings=[...new Set([...entry.issues,...parts.flatMap(p=>p.proposal.warnings)])];
      if(parts.some(p=>p.proposal.items.some(item=>missingContext(item.term,item.answer))))warnings.push('Questions with missing context have been left unchecked. Edit them to include the material needed to answer.');
      if(parts.some(p=>p.proposal.subject!==first?.subject||p.proposal.unit!==first?.unit))warnings.push('Different sections suggested different topics. Check the destination before confirming.');
      const restored=this.restoredCoverage?.find(c=>c.material===entry.material);
      const total=restored?.total??entry.sections.length,missing=restored?.missing??entry.sections.filter(s=>!s.text.trim()).length;
      const coverage=(total-missing)+' of '+total+' source section'+(total===1?'':'s')+' readable';
      if(entry.failure)warnings.push(entry.failure);
      return '<section data-file="'+i+'"><h3>'+esc(entry.name)+'</h3><p>'+esc([subject,unit].filter(Boolean).join(' · '))+'</p><p>'+items.length+' practice item'+(items.length===1?'':'s')+' · '+coverage+'</p>'+warnings.map(w=>'<p>'+esc(w)+'</p>').join('')+(restored?.issues?'<p>The original had extraction warnings. Only the checked text was prepared.</p>':'')+
       (items.length?'<details '+(!subject||!unit?'open':'')+'><summary>Edit destination and questions</summary><label>Class<input name="subject" maxlength="80" list="import-classes" value="'+esc(subject)+'" '+(this.fixedClass?'readonly':'')+'></label><label>Unit<input name="unit" maxlength="160" value="'+esc(unit)+'"></label><label>Assessment<select name="exam"><option value="">No assessment</option>'+exams.map(a=>'<option value="'+esc(a.id)+'" '+(a.id===exam?'selected':'')+'>'+esc(a.name)+'</option>').join('')+'</select></label>'+items.join('')+'</details>':'')+'</section>';
    });
    const count=sharedQuestions(summaryParts);
    if(this.parts.length&&this.parts.every(p=>p.result)){this.savedSet(this.parts.map(p=>p.result),this.parts[0].id);return;}
    const starts=destinationsByFile.map((d,i)=>({name:[d.subject,d.unit].filter(Boolean).join(' · '),entry:this.entries[i]}))
      .filter((d,i,all)=>d.name&&this.parts.some(p=>p.entry===d.entry&&p.proposal.items.length)&&all.findIndex(o=>o.name===d.name)===i);
    const startChoice=starts.length>1?'<label>Study first<select name="startJob">'+starts.map(s=>'<option value="'+esc(this.parts.find(p=>p.entry===s.entry).id)+'">'+esc(s.name)+'</option>').join('')+'</select></label>':'';
    const editable=this.parts.some(p=>!p.result&&p.proposal.items.length);
    const absent=this.restoredCoverage?.filter(c=>c.failed||!this.entries.some(e=>e.material===c.material)).length||0;
    this.panel((editable?action('approve-batch','Confirm & start studying',true)+'<p>'+count+' distinct practice item'+(count===1?'':'s')+' · '+this.entries.length+' file'+(this.entries.length===1?'':'s')+'</p>':'<p>Add more source material to prepare useful practice.</p>')+startChoice+chosen.join('')+this.recovery()+(absent?'<p>'+absent+' file(s) had incomplete preparation. Select them again to finish.</p>':'')+'<datalist id="import-classes">'+classes.map(c=>'<option value="'+esc(c.name)+'"></option>').join('')+'</datalist>'+action('edit-text','Inspect and edit source text')+action('new','Choose other material'),count?'Your practice is ready':editable?'Edit incomplete questions':'No verified questions');
  }
  async approveBatch(){
    const parts=[];
    for(const block of this.dialog.querySelectorAll('[data-file]')){
      const groups=new Map();
      for(const row of block.querySelectorAll('[data-job]')){
        if(!row.querySelector('[name=include]').checked)continue;
        const key=row.dataset.job,item={index:Number(row.dataset.index),term:row.querySelector('[name=term]').value.trim(),answer:row.querySelector('[name=answer]').value.trim()};
        if(missingContext(item.term,item.answer))throw Error('Include the missing information in the question, or leave it out of the set.');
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
    const first=parts.findIndex(p=>p.job===this.dialog.querySelector('[name=startJob]')?.value);
    if(first>0)parts.unshift(...parts.splice(first,1));
    for(const p of parts)for(const item of p.items)item.original=this.parts.find(r=>r.id===p.job)?.proposal.items[item.index];
    sharedQuestions(parts);
    for(const p of parts)for(const item of p.items)delete item.original;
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
    if(id.startsWith('remove-')&&this.selecting&&!this.busy){
      await this.adding;this.selection.splice(Number(id.slice(7)),1);this.showSelection();return;
    }
    if(!id.startsWith('retry-file-')&&!['process','process-boards','edit-text','send-checked','approve-batch','retry-parts','resume'].includes(id))return super.act(id);
    if(this.busy||!this.active())return;
    if(id==='process'||id==='process-boards')await this.adding;
    if(this.busy||!this.active())return;
    this.busy=true;
    try{
      if(id==='process'||id==='process-boards')await this.processSelection(id==='process-boards');
      if(id.startsWith('retry-file-')){
        const entry=this.entries[Number(id.slice(11))];
        if(entry?.prepareFailed){entry.failure=null;entry.prepareFailed=false;await this.generate();}
        else if(entry?.original){await this.readEntry(entry);if(this.active())await this.afterReading();}
      }
      if(id==='edit-text')this.editor();
      if(id==='resume')await this.resumeBatch();
      if(id==='approve-batch')await this.approveBatch();
      if(id==='send-checked'){
        for(const field of this.dialog.querySelectorAll('[data-entry]')){
          const e=this.entries[Number(field.dataset.entry)],i=Number(field.dataset.section);
          e.sections[i]={locator:e.sections[i]?.locator||'Checked notes',text:field.value.trim()};
        }
      }
      if(id==='send-checked')for(const entry of this.entries)if(entry.prepareFailed){entry.failure=null;entry.prepareFailed=false;}
      if(id==='send-checked'||id==='retry-parts')await this.generate();
    }finally{this.busy=false;}
  }
}
