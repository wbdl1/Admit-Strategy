import {createClient} from '@supabase/supabase-js';
import {boundedFetch} from './network.js';
import {DeskData} from './desk-data.js';
import {classesView,classView,examsView,materialsView} from './desk-views.js';
import {showEditor} from './desk-editor.js';
import {renderArt} from '../preview/illustrations.js';
import {btn,empty,esc,icon} from '../preview/ui.js';
import {materialTypes} from './material-picker.js';

const config=window.ADMIT_CONFIG;
const client=config.backend==='supabase'?createClient(config.supabaseUrl,config.publishableKey,{global:{fetch:boundedFetch()},auth:{flowType:'pkce'}}):null;
const main=document.querySelector('main'),dialog=document.querySelector('dialog');
const routes=[['classes','Classes','book'],['assessments','Assessments','calendar'],['materials','Materials','folder']];
const portalHref='portal.html?desk=1';
let actor=null,identity=null,store=null,uploads=null,authVersion=0,renderVersion=0,context={},selectedUnit='',lastRoute='',timer,themeVersion=0;
const theme=window.AdmitAppearance;
function toast(text){
  const target=document.querySelector('#toast');target.textContent=text;target.classList.add('show');
  clearTimeout(timer);timer=setTimeout(()=>target.classList.remove('show'),3500);
}
function closeDialog(){dialog.oncancel=null;if(dialog.open)dialog.close();dialog.replaceChildren();}
function clearWorkspace(){
  ++authVersion;++renderVersion;++themeVersion;
  if(uploads)for(const job of uploads.jobs.values())uploads.pause(job.id);
  store=null;uploads=null;actor=null;identity=null;context={};selectedUnit='';lastRoute='';
  document.body.classList.remove('drawer-open');closeDialog();
  for(const id of ['sidebar','topbar','mobile-nav','toast'])document.getElementById(id).replaceChildren();
  document.title='Study desk · Admit Strategy';main.replaceChildren();
}
function gate(heading,body,action='Open account',href=portalHref){
  main.innerHTML=`<section class="empty"><span class="brandmark"><i></i><i></i><i></i></span><h1>${esc(heading)}</h1><p>${esc(body)}</p><a class="button primary" href="${href}">${esc(action)}</a></section>`;
  document.body.classList.add('desk-gated');
}
function locked(){
  clearWorkspace();theme.set('system');gate('Your study desk','Sign in to open your classes and schoolwork.','Sign in');
}
async function openSession(session){
  if(!session?.user){locked();return;}
  if(actor&&actor!==session.user.id)clearWorkspace();
  const version=++authVersion;
  try{
    const {data,error}=await client.auth.getUser();
    if(version!==authVersion)return;
    if(error||!data?.user||data.user.id!==session.user.id){locked();return;}
    const user=data.user;theme.set(user.user_metadata?.portal_theme);
    if(store&&actor===user.id)return;
    const result=await client.from('students').select('id,profile_id,profiles!inner(display_name,auth_user_id)').eq('profiles.auth_user_id',user.id).is('archived_at',null).maybeSingle();
    if(version!==authVersion)return;
    if(result.error)throw Error('Your workspace could not be loaded.');
    if(!result.data){clearWorkspace();gate('Your study desk','Open your account to finish setup or choose a family workspace.','Open account','portal.html');return;}
    const student=result.data;
    const access=await client.rpc('workspace_access',{p_student_id:student.id});
    if(version!==authVersion)return;
    if(access.error&&access.error.code!=='42501')throw Error('Your workspace permissions could not be checked.');
    actor=user.id;identity=student.profiles.display_name;
    const opened=new DeskData(client,student,access.data||{},()=>store===opened,locked);store=opened;
    document.body.classList.remove('desk-gated');await render();
  }catch{
    if(version!==authVersion)return;
    clearWorkspace();gate('Connection interrupted','Reconnect to load your workspace.','Retry','desk.html');
  }
}
if(client){
  client.auth.onAuthStateChange((event,session)=>{
    if(!session||event==='SIGNED_OUT'){locked();return;}
    if(actor&&session.user.id!==actor)clearWorkspace();
    if(['INITIAL_SESSION','SIGNED_IN','USER_UPDATED','TOKEN_REFRESHED'].includes(event))setTimeout(()=>openSession(session),0);
  });
}else gate('Study desk unavailable','Open your account to continue.','Open portal','portal.html');
window.addEventListener('pagehide',clearWorkspace);
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
function shell(section){
  const nav=([id,label,g])=>`<a href="#${id}" class="nav-link${section===id?' active':''}" ${section===id?'aria-current="page"':''}>${icon(g,19)}<span>${label}</span></a>`;
  const links=routes.map(nav).join('');
  document.querySelector('#sidebar').innerHTML=`<a class="brand" href="#classes"><span class="brandmark"><i></i><i></i><i></i></span><span>Admit Strategy</span></a><button class="drawer-close" data-do="drawer" aria-label="Close menu">${icon('close')}</button><nav aria-label="Workspace"><div class="nav-group"><span>Workspace</span>${links}</div></nav><div class="sidebar-foot"><a class="nav-link" href="portal.html">${icon('today',18)} Full portal</a><div class="profile"><span class="avatar">${esc(Array.from(identity||'S')[0])}</span><span><b>${esc(identity||'Student')}</b><small>Student workspace</small></span></div></div>`;
  document.querySelector('#topbar').innerHTML=`<div class="crumb"><button class="mobile-menu" data-do="drawer" aria-label="Open navigation">${icon('menu')}</button>${icon('book',16)}<span class="crumb-workspace">Workspace</span><span class="crumb-brand">Admit Strategy</span><i>/</i><strong>${routes.find(r=>r[0]===section)?.[1]||'Classes'}</strong></div><button class="icon-button" data-do="theme" aria-label="Appearance">${icon(document.documentElement.dataset.theme==='dark'?'moon':'sun',17)}</button>`;
  document.querySelector('#mobile-nav').innerHTML=links+`<button class="nav-link" data-do="drawer">${icon('menu',19)}<span>More</span></button>`;
}
async function render(){
  const active=store;if(!active)return;
  const version=++renderVersion,hash=location.hash.slice(1)||'classes',[view,id,unitId]=hash.split('/');
  const section=view==='assessment'?'assessments':view==='class'?'classes':routes.some(r=>r[0]===view)?view:'classes';
  const changed=lastRoute!==hash;lastRoute=hash;
  shell(section);document.body.classList.remove('drawer-open');
  if(changed){context={};selectedUnit=unitId||'';main.innerHTML='<div class="pending" role="status"><span class="spinner"></span>Opening your workspace…</div>';window.scrollTo(0,0);}
  try{
    const [classes,allExams]=await Promise.all([active.rows('classes'),section==='materials'?[]:active.rows('assessments')]);
    if(version!==renderVersion||!active.active())return;
    const activeClasses=new Set(classes.map(c=>c.id));
    const exams=allExams.filter(e=>activeClasses.has(e.class_id)).sort((a,b)=>a.due_date.localeCompare(b.due_date)||a.name.localeCompare(b.name));
    const ctx={classes,exams,write:active.canEdit};
    let content;
    if(view==='class'||view==='assessment'){
      const exam=view==='assessment'?exams.find(e=>e.id===id):null,course=classes.find(c=>c.id===(view==='assessment'?exam?.class_id:id));
      if(!course)content=empty('Item unavailable','It may have been archived or moved.',`<a class="textlink" href="#${section}">Back to ${section}</a>`);
      else{
        const [units,cards,materials,links]=await Promise.all([active.rows('study_units',course.id),active.rows('review_cards',course.id),active.rows('study_materials',course.id),exam?active.rows('study_unit_assessments',course.id):[]]);
        Object.assign(ctx,{course,exam,units,cards,materials,links,unitId:selectedUnit});
        const visible=exam?units.filter(u=>links.some(l=>l.unit_id===u.id&&l.assessment_id===exam.id)):units;
        ctx.unit=visible.find(u=>u.id===selectedUnit)||(selectedUnit==='unfiled'&&cards.some(c=>!c.unit_id)?null:visible[0]);
        content=classView(ctx);
      }
    }else if(section==='materials'){ctx.materials=await active.rows('study_materials');content=materialsView(ctx);}
    else if(section==='assessments')content=examsView(ctx);
    else{ctx.units=await active.rows('study_units');content=classesView(ctx);}
    if(version!==renderVersion||!active.active())return;
    context=ctx;main.innerHTML=content;renderArt(main);if(changed)main.focus({preventScroll:true});
    document.title=(ctx.exam?.name||ctx.course?.name||routes.find(r=>r[0]===section)[1])+' · Admit Strategy';
  }catch(e){
    if(version!==renderVersion||!active.active())return;
    context={};main.innerHTML=empty('Couldn’t open this page',e.message,btn('retry','Try again','primary','flip'));
  }
}
function edit(table,id){
  const records={classes:context.classes,assessments:context.exams,study_units:context.units,review_cards:context.cards,study_materials:context.materials};
  const row=records[table]?.find(r=>r.id===id);if(id&&!row)return;
  showEditor({dialog,store,table,row,...context,onSaved:(result,archived)=>{
    if(result)toast(archived?'Archived':'Saved ✓');
    if(archived&&(row?.id===context.course?.id||row?.id===context.exam?.id))location.hash=table==='classes'?'classes':'assessments';
    else if(!row&&table==='classes'&&result?.record?.id)location.hash='class/'+result.record.id;
    else if(!row&&table==='study_units'&&result?.record?.id)location.hash='class/'+context.course.id+'/'+result.record.id;
    else render();
  }});
}
function appearance(){
  const active=store;dialog.innerHTML=`<div class="section-line"><h2>Appearance</h2>${btn('close','Close','link')}</div><fieldset><legend>Theme</legend><div class="actions">${['light','dark','system'].map(t=>btn('set-theme',t[0].toUpperCase()+t.slice(1),theme.preference===t?'primary':'secondary','',`data-theme-choice="${t}"`)).join('')}</div></fieldset><p role="status"></p>`;dialog.oncancel=null;dialog.showModal();
  for(const b of dialog.querySelectorAll('[data-theme-choice]'))b.onclick=async()=>{
    if(!active.active())return;
    const previous=theme.preference,choice=b.dataset.themeChoice,op=++themeVersion;
    dialog.querySelectorAll('[data-theme-choice]').forEach(n=>n.disabled=true);theme.set(choice);
    const {error}=await client.auth.updateUser({data:{portal_theme:choice}});
    if(!active.active()||op!==themeVersion)return;
    if(error){theme.set(previous);dialog.querySelector('[role=status]').textContent='Could not save appearance.';dialog.querySelectorAll('button').forEach(n=>n.disabled=false);}
    else{dialog.close();shell(location.hash.startsWith('#assessment')?'assessments':location.hash==='#materials'?'materials':'classes');}
  };
}
function addFile(){
  if(!store.canEdit)return;
  const active=store,course=context.course;
  dialog.innerHTML=`<div class="section-line"><h2>Add study material</h2>${btn('close','Close','link')}</div><p class="hint">${course?esc(course.name)+' · ':''}Private file · Up to 20 MB</p><label class="attachment">${icon('clip',18)} Choose a file<input data-upload type="file" accept="${materialTypes}"></label><p role="status"></p><div class="actions" data-recovery></div>`;
  const status=dialog.querySelector('[role=status]'),input=dialog.querySelector('[data-upload]'),recovery=dialog.querySelector('[data-recovery]');
  let current;
  const busy=()=>current&&!['saved','paused','failed','dismissed'].includes(current.state);
  dialog.querySelector('[data-do=close]').onclick=e=>{e.stopPropagation();if(!busy())dialog.close();};
  dialog.oncancel=e=>{if(busy())e.preventDefault();};
  dialog.showModal();
  input.onchange=async()=>{
    const file=input.files[0];if(!file)return;input.disabled=true;status.textContent='Preparing file…';
    try{
      const {FileUploads}=await import('./files.js');
      if(!active.active()||!dialog.open||!input.isConnected)return;
      uploads??=new FileUploads({portal:active.portal,config});
      current=uploads.add(file,course?.id);
      const finish=async()=>{
        if(!active.active())return;
        if(current.state==='saved'){
          active.invalidate('study_materials');dialog.close();toast('Material saved ✓');await render();return;
        }
        status.textContent=current.error?.message||'Upload interrupted.';recovery.replaceChildren();
        if(current.error?.retryable!==false){const b=document.createElement('button');b.className='button secondary';b.textContent='Retry upload';b.onclick=async()=>{b.disabled=true;status.textContent='Retrying…';await uploads.retry(current.id);await finish();};recovery.append(b);}
        else input.disabled=false;
      };
      status.textContent='Uploading and checking your file…';await current.done;await finish();
    }catch(e){if(active.active()){status.textContent=e.message;input.disabled=false;}}
  };
}
document.addEventListener('click',async event=>{
  if(event.target.closest('.skip')){event.preventDefault();main.focus();return;}
  const el=event.target.closest('[data-do]');if(!el||!store)return;
  const d=el.dataset,active=store;
  try{
    if(d.do==='drawer')document.body.classList.toggle('drawer-open');
    if(d.do==='retry')await render();
    if(d.do==='unit')location.hash=location.hash.split('/').slice(0,2).join('/')+'/'+d.id;
    if(d.do==='theme')appearance();
    if(d.do==='close')dialog.close();
    if(d.do==='edit')edit(d.table,d.id);
    if(d.do==='upload')addFile();
    if(d.do==='material'){
      const row=context.materials?.find(m=>m.id===d.id);if(!row)return;el.disabled=true;
      const url=await active.fileUrl(row);if(!active.active()||!el.isConnected)return;
      const link=document.createElement('a');link.href=url;link.rel='noopener noreferrer';link.target='_blank';document.body.append(link);link.click();link.remove();
    }
  }catch(e){if(active.active())toast(e.message);}finally{if(el.isConnected&&d.do==='material')el.disabled=false;}
});
window.addEventListener('hashchange',()=>{closeDialog();render();});
window.addEventListener('keydown',e=>{if(e.key==='Escape')document.body.classList.remove('drawer-open');});
