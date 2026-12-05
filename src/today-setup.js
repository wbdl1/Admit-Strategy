import {materialTypes} from './material-picker.js';

const words=value=>String(value||'').normalize('NFKC').toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
const phrase=value=>' '+words(value).join(' ')+' ';

export function findSetupContext(description,data,today){
  const text=phrase(description);
  const named=name=>words(name).length>0&&text.includes(phrase(name));
  const classes=data.classes.filter(c=>!c.archivedAt&&named(c.name));
  const upcoming=data.assessments.filter(a=>a.date>=today&&!a.archivedAt&&
    a.status==='Upcoming'&&a.classificationStatus==='Confirmed'&&named(a.name)&&
    (!classes.length||classes.some(c=>c.id===a.classId)));
  const assessment=upcoming.length===1?upcoming[0]:null;
  const subject=assessment?data.classes.find(c=>c.id===assessment.classId&&!c.archivedAt):classes.length===1?classes[0]:null;
  return {subject,assessment};
}

export function mountTodaySetup(root,{data,add,resume}){
  root.innerHTML='<section class="today-composer" aria-labelledby="today-setup-title"><h3 id="today-setup-title">What are you studying?</h3>'+
    '<label class="setup-input-label" for="today-goal">Describe an assessment or paste your notes.</label>'+
    '<textarea id="today-goal" rows="2" maxlength="18000" placeholder="I have a Biology summative on cell transport next Friday."></textarea>'+
    '<div class="setup-response" aria-live="polite" hidden></div>'+
    '<div class="setup-actions"><label class="setup-attach"><span aria-hidden="true">＋</span> Add schoolwork<input type="file" aria-label="Add schoolwork"></label>'+
    '<button type="button" data-setup-continue class="btn">Continue</button></div>'+
    '<div class="setup-secondary"><small>Use de-identified schoolwork. OpenAI receives an excerpt when you prepare notes or add a file.</small></div>'+
    '<p class="setup-status" role="status"></p></section>';
  const description=root.querySelector('#today-goal'),reply=root.querySelector('.setup-response');
  const file=root.querySelector('input[type=file]'),next=root.querySelector('[data-setup-continue]'),status=root.querySelector('[role=status]');
  file.accept=materialTypes;
  if(resume){
    const saved=document.createElement('button');saved.type='button';saved.className='setup-link';saved.textContent='Last import';
    saved.onclick=()=>resume().catch(e=>{status.textContent=e.message;});root.querySelector('.setup-secondary').append(saved);
  }
  const looksLikeNotes=text=>text.includes('\n')||text.length>=350;
  const context=()=>{
    if(looksLikeNotes(description.value.trim()))return {};
    const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Qatar',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    return findSetupContext(description.value,data,today);
  };
  const submit=async source=>{
    const {subject,assessment}=context();
    try{await add({suggestedClassId:subject?.id,suggestedAssessmentId:assessment?.id},source);}
    catch(e){status.textContent=e.message;}
  };
  file.onchange=()=>{const source=file.files[0];file.value='';if(source)void submit(source);};
  root.ondragover=e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault();};
  root.ondrop=e=>{
    if(!e.dataTransfer.types.includes('Files'))return;
    e.preventDefault();
    const files=e.dataTransfer.files;
    if(files.length!==1){status.textContent='Add one document at a time.';return;}
    void submit(files[0]);
  };
  description.oninput=()=>{
    reply.hidden=true;reply.replaceChildren();status.textContent='';
    next.textContent=looksLikeNotes(description.value.trim())?'Prepare notes':'Continue';
  };
  next.onclick=()=>{
    const text=description.value.trim();
    if(!text){status.textContent='Describe your assessment, paste notes, or choose a file.';description.focus();return;}
    if(!reply.hidden||looksLikeNotes(text)){
      const notes=reply.hidden?text:reply.querySelector('textarea').value.trim();
      if(!notes){status.textContent='Add class notes or choose your study guide.';reply.querySelector('textarea').focus();return;}
      void submit(new File([notes],'Study notes.txt',{type:'text/plain'}));return;
    }
    const {subject,assessment}=context();
    const label=document.createElement('label');label.htmlFor='today-source-notes';
    label.textContent=assessment?'For '+assessment.name+', which material should we use?':subject?'What material should we use for '+subject.name+'?':'What material should we use?';
    const notes=document.createElement('textarea');notes.id=label.htmlFor;notes.rows=3;notes.maxLength=18000;
    notes.placeholder='Paste your teacher’s notes or add schoolwork below.';
    const reuse=document.createElement('button');reuse.type='button';reuse.className='setup-link';reuse.textContent='Use my original text as notes';
    reuse.onclick=()=>{notes.value=text;notes.focus();reuse.remove();};
    reply.replaceChildren(label,notes,reuse);reply.hidden=false;next.textContent='Prepare notes';status.textContent='';notes.focus();
  };
}
