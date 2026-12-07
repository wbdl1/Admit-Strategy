import {createDeskAssistant,askLauncher} from './desk-assistant.js';
import {aiChoices,canUseAI,deskNotice} from './desk-ai-choice.js';
import {methods,studioView} from './desk-studio.js';
import {rememberDeskRoute} from './desk-entry.js';
import {requestStudyPlan} from './desk-plan.js';
import {createClient} from '@supabase/supabase-js';
import {boundedFetch} from './network.js';
import {DeskData} from './desk-data.js';
import {classesView,classView,examsView,materialsView} from './desk-views.js';
import {showEditor} from './desk-editor.js';
import {renderArt} from '../preview/illustrations.js';
import {btn,empty,esc,icon} from '../preview/ui.js';
import {materialTypes} from './material-picker.js';
import {reviewView} from './desk-review.js';
import {DeskPractice} from './desk-practice.js';
import {assessmentSuggestion,calendarOptions,confirmAssessment} from './desk-assessment-setup.js';
import {qatarDay,setupContext,todayView} from './desk-today.js';
import {normalizeRecord} from './portal-data.js';
import {clearOtherStudyDrafts} from './study-session-draft.js';

const config=window.ADMIT_CONFIG;
const ordinaryFetch=boundedFetch(),aiFetch=boundedFetch(fetch,55000);
const deskFetch=(input,options)=>new URL(typeof input==='string'?input:input.url||input.href,location.origin).pathname==='/functions/v1/smart-import'?aiFetch(input,options):ordinaryFetch(input,options);
const client=config.backend==='supabase'?createClient(config.supabaseUrl,config.publishableKey,{global:{fetch:deskFetch},auth:{flowType:'pkce'}}):null;
const main=document.querySelector('main'),dialog=document.querySelector('dialog');
const routes=[['today','Today','today'],['classes','Classes','book'],['assessments','Assessments','calendar'],['materials','Materials','folder'],['study','Study studio','study'],['teach','Teach It','people'],['weak','Weak points','weak'],['boxes','Review boxes','boxes']];
const portalHref='portal.html';
let actor=null,identity=null,store=null,uploads=null,authVersion=0,renderVersion=0,context={},selectedUnit='',lastRoute='',timer,themeVersion=0;
let practice,smart,basic,setupLoad,accessLoad,overviewLoad,flow={goal:'',notes:''};
const theme=window.AdmitAppearance;
function assistantContext(){
  if(!store?.active()||!store.canEdit)return null;
  const page=(location.hash.slice(1)||'today').split('/')[0],studying=page==='practice';
  return {store,label:context.unit?.name||context.exam?.name||context.course?.name||'Study desk',
    scope:{page,class:studying?practice?.session?.session.class_id:context.course?.id,unit:studying?null:context.unit?.id,
      exam:studying?null:context.exam?.id,item:studying?(practice?.feedback?.id||practice?.item?.id):null}};
}
async function commitAssistant(c,id,rpc){
  const saved=await c.store.portal.rpc(rpc,{p_job:id});c.store.assertOpen();
  c.store.invalidate('classes','study_units','review_cards','assessments','study_unit_assessments');overviewLoad=null;
  if(!location.hash.startsWith('#practice/'))await render();
  return saved;
}
const assistant=createDeskAssistant({current:assistantContext,
  async request(c,action,message,request,proactive){
    const accessState=await access(c.store);c.store.assertOpen();
    if(!canUseAI(accessState)||accessState.review_each_upload)throw Error('Ask AI requires an authorized owner workspace and current AI study permission.');
    const {data,error}=await c.store.portal.client.functions.invoke('smart-import',{body:{action,message,request,proactive,scope:c.scope,student:c.store.student.id,deidentified:true}});
    c.store.assertOpen();
    if(error){const out=await error.context?.json?.().catch(()=>null);throw Error(out?.error||'Could not reach Ask AI. You can retry your message.');}
    return data;
  },
  confirm:(c,id)=>commitAssistant(c,id,'confirm_desk_assistant'),undo:(c,id)=>commitAssistant(c,id,'undo_desk_assistant'),
  async launch(c,a){
    let cards=null;
    if(a.method==='weak'){
      cards=(await c.store.rows('review_cards',a.class_id)).filter(r=>r.unit_id===a.unit_id&&['missed','partly'].includes(r.last_rating)).slice(0,20).map(r=>r.id);
      if(!cards.length)throw Error('No missed or partly recalled items in this unit yet.');
    }
    c.store.assertOpen();await startPractice({classId:a.class_id,unitId:a.unit_id,assessmentId:a.assessment_id,method:a.method==='weak'?'learn':a.method,cards});
  }
});
document.addEventListener('keydown',e=>{
  if(e.altKey&&e.shiftKey&&!e.ctrlKey&&!e.metaKey&&e.code==='KeyA'&&!e.repeat&&!e.isComposing&&!dialog.open&&store?.canEdit){e.preventDefault();assistant.open();}
  if(e.key==='Escape'&&document.querySelector('#ask-panel[open]'))assistant.close();
});
function toast(text){
  const target=document.querySelector('#toast');target.textContent=text;target.classList.add('show');
  clearTimeout(timer);timer=setTimeout(()=>target.classList.remove('show'),3500);
}
function closeDialog(){dialog.oncancel=null;if(dialog.open)dialog.close();dialog.replaceChildren();}
function clearWorkspace(){
  ++authVersion;++renderVersion;++themeVersion;assistant.close();
  practice?.dispose();smart?.dispose();basic?.dispose();smart=basic=practice=setupLoad=accessLoad=overviewLoad=null;flow={goal:'',notes:''};
  if(uploads)for(const job of uploads.jobs.values())uploads.pause(job.id);
  store=null;uploads=null;actor=null;identity=null;context={};selectedUnit='';lastRoute='';
  document.body.classList.remove('drawer-open','focused');closeDialog();
  for(const id of ['sidebar','topbar','mobile-nav','toast'])document.getElementById(id).replaceChildren();
  document.title='Study desk · Admit Strategy';main.replaceChildren();
}
function gate(heading,body,action='Open account',href=portalHref){
  main.innerHTML=`<section class="empty"><span class="brandmark"><i></i><i></i><i></i></span><h1>${esc(heading)}</h1><p>${esc(body)}</p><a class="button primary" href="${href}">${esc(action)}</a></section>`;
  document.body.classList.add('desk-gated');
}
function locked(){
  rememberDeskRoute(location.hash);clearWorkspace();theme.set('system');gate('Your study desk','Sign in to open your classes and schoolwork.','Sign in');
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
    if(!result.data){clearWorkspace();location.replace('portal.html?account=1');return;}
    const student=result.data;
    const access=await client.rpc('workspace_access',{p_student_id:student.id});
    if(version!==authVersion)return;
    if(access.error&&access.error.code!=='42501')throw Error('Your workspace permissions could not be checked.');
    actor=user.id;clearOtherStudyDrafts(actor);identity=student.profiles.display_name;
    const opened=new DeskData(client,student,access.data||{},()=>store===opened,locked);store=opened;
    practice=new DeskPractice(opened,actor,config,()=>{
      if(location.hash.startsWith('#practice/')&&opened.active())renderPractice();
    });
    document.body.classList.remove('desk-gated');await render();
    if(opened.active())client.rpc('record_workspace_event',{p_student_id:student.id,p_event:'portal_activated',p_request_key:crypto.randomUUID()}).then(()=>{},()=>{});
  }catch{
    if(version!==authVersion)return;
    clearWorkspace();gate('Connection interrupted','Reconnect to load your workspace.','Retry','desk.html');
  }
}
if(client){
  client.auth.onAuthStateChange((event,session)=>{
    if(!session||event==='SIGNED_OUT'){
      clearOtherStudyDrafts(null);locked();
      rememberDeskRoute(event==='SIGNED_OUT'?'':location.hash);
      location.replace(portalHref);return;
    }
    if(actor&&session.user.id!==actor)clearWorkspace();
    if(['INITIAL_SESSION','SIGNED_IN','USER_UPDATED','TOKEN_REFRESHED'].includes(event))setTimeout(()=>openSession(session),0);
  });
}else gate('Study desk unavailable','Open your account to continue.','Open classic portal','portal.html?classic=1');
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&practice?.lesson.focused){practice.lesson.focused=false;document.body.classList.remove('desk-classroom-full');renderPractice();}});
window.addEventListener('pagehide',clearWorkspace);
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
function shell(section){
  const nav=([id,label,g])=>`<a href="#${id}" class="nav-link${section===id?' active':''}" ${section===id?'aria-current="page"':''}>${icon(g,19)}<span>${label}</span></a>`;
  const links=routes.slice(0,4).map(nav).join('');
  document.querySelector('#sidebar').innerHTML=`<a class="brand" href="#today"><span class="brandmark"><i></i><i></i><i></i></span><span>Admit Strategy</span></a><button class="drawer-close" data-do="drawer" aria-label="Close menu">${icon('close')}</button><nav aria-label="Workspace"><div class="nav-group"><span>Workspace</span>${links}</div><div class="nav-group"><span>Practice</span>${routes.slice(4).map(nav).join('')}</div></nav><div class="sidebar-foot"><button class="nav-link" data-do="account">${icon('today',18)} Account</button><div class="profile"><span class="avatar">${esc(Array.from(identity||'S')[0])}</span><span><b>${esc(identity||'Student')}</b><small>Student workspace</small></span></div></div>`;
  document.querySelector('#topbar').innerHTML=`<div class="crumb"><button class="mobile-menu" data-do="drawer" aria-label="Open navigation">${icon('menu')}</button>${icon('book',16)}<span class="crumb-workspace">Workspace</span><span class="crumb-brand">Admit Strategy</span><i>/</i><strong>${routes.find(r=>r[0]===section)?.[1]||'Classes'}</strong></div><div class="top-actions">${store?.canEdit?askLauncher():''}<button class="icon-button" data-do="theme" aria-label="Appearance">${icon(document.documentElement.dataset.theme==='dark'?'moon':'sun',17)}</button></div>`;
  document.querySelector('#mobile-nav').innerHTML=[routes[0],routes[1],routes[4]].map(nav).join('')+`<button class="nav-link" data-do="drawer">${icon('menu',19)}<span>More</span></button>`;
}
function access(active){
  return accessLoad??=active.portal.rpc('smart_import_access',{p_student:active.student.id}).catch(()=>{
    if(active.active())accessLoad=null;
    return {};
  });
}
function overview(active){
  return overviewLoad??=active.portal.rpc('study_overview',{p_student_id:active.student.id}).catch(e=>{
    if(active.active())overviewLoad=null;throw e;
  });
}
function renderPractice(){
  if(!practice||practice.session?.session?.id!==location.hash.split('/')[1])return;
  assistant.update();main.innerHTML=practice.render(context.classes||[],context.eligible);renderArt(main);
}
async function startPractice(request){
  const active=store;
  if(!active?.canEdit)return;
  const result=await practice.start(request);
  if(!active.active())return;
  overviewLoad=null;
  if(!result?.active)return;
  closeDialog();
  dialog.innerHTML=`<div class="section-line"><h2>Unfinished practice</h2>${btn('close','Close','link')}</div><p class="hint">Continue your saved set or finish it and start this one.</p><div class="actions">${btn('continue-active','Continue studying','primary','arrow')}${btn('replace-active','Start new set','secondary')}</div><p role="status"></p>`;
  dialog.querySelector('[data-do=continue-active]').onclick=()=>{dialog.close();location.hash='practice/'+result.active.id;};
  dialog.querySelector('[data-do=replace-active]').onclick=async e=>{
    const button=e.currentTarget;button.disabled=true;
    try{await practice.start(request,true);if(active.active())dialog.close();}
    catch(error){if(active.active()){dialog.querySelector('[role=status]').textContent=error.message;button.disabled=false;}}
  };
  dialog.showModal();
}
async function importService(active){
  if(setupLoad){
    const service=await setupLoad;
    const [classes,exams]=await Promise.all([active.rows('classes'),active.rows('assessments')]);
    active.assertOpen();
    active.portal.data.classes=classes.map(c=>normalizeRecord('classes',c));
    active.portal.data.assessments=exams.map(e=>normalizeRecord('assessments',e,active.portal.data.classes));
    return service;
  }
  setupLoad=(async()=>{
    const [{DeskImport},{FileUploads},{SourcesWorkspace},classes,exams]=await Promise.all([
      import('./desk-import.js'),import('./files.js'),import('./sources.js'),active.rows('classes'),active.rows('assessments')
    ]);
    active.assertOpen();
    const portal=active.portal;
    portal.data.classes=classes.map(c=>normalizeRecord('classes',c));
    portal.data.assessments=exams.map(e=>normalizeRecord('assessments',e,portal.data.classes));
    const changed=async()=>{
      if(!active.active())return;
      active.invalidate('classes','study_units','review_cards','study_materials','assessments','study_unit_assessments');overviewLoad=null;
    };
    uploads??=new FileUploads({portal,config});
    const options={portal,config,uploads,isActive:()=>active.active(),onChange:changed};
    basic=new SourcesWorkspace(options);
    smart=new DeskImport({...options,openBasic:(material,ctx)=>basic.open(material,ctx),onStart:startPractice});
    return smart;
  })().catch(e=>{
    if(active.active())setupLoad=null;
    if(/failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module/i.test(e.message)){
      throw Error('The upload tools could not load. Check your connection, refresh Study Desk and choose your files again.');
    }
    throw e;
  });
  return setupLoad;
}
async function submitSource(file){
  const active=store,ctx=context;
  if(!active?.canEdit||!file)return;
  if(active.importOpening)return;
  active.importOpening=true;
  try{
    const service=await importService(active);
    active.assertOpen();
    const {subject,assessment}=setupContext(flow.goal,ctx.classes||[],ctx.exams||[]);
    const confirmed=ctx.course?null:flow.confirmedExam;
    await service.launch({classId:ctx.course?.id||confirmed?.class_id||(!ctx.course&&flow.savedPlan?.class_id)||undefined,assessmentId:ctx.exam?.id||confirmed?.id,unitName:ctx.importUnit?.name||(!ctx.course&&flow.savedPlan?.unit)||undefined,suggestedClassId:ctx.course?undefined:subject?.id,suggestedAssessmentId:ctx.course?undefined:assessment?.id},file);
    if(active.active()){active.invalidate('study_materials');accessLoad=null;}
  }finally{active.importOpening=false;}
}
function acceptPlan(conversation,saved){
  conversation.savedPlan=saved;conversation.plan=null;conversation.planError='';
  conversation.confirmedExam=conversation.exam=saved.assessment_id?{id:saved.assessment_id,class_id:saved.class_id,name:saved.assessment}:null;
  conversation.ask='Your plan is saved. Which notes or study guide should we use for '+(saved.unit||saved.subject)+'?';
  store.invalidate('classes','assessments','study_units','study_unit_assessments');
  overviewLoad=null;
}
async function preparePlan(turns){
  const active=store,conversation=flow;
  if(!active?.canEdit||!context.eligible||conversation.planning)return;
  conversation.turns=turns;conversation.planning=true;conversation.planError='';conversation.plan=null;conversation.ask='';
  await render();
  try{
    const plan=await requestStudyPlan(active,config,turns);
    if(flow!==conversation||!active.active())return;
    if(plan.status==='confirmed'&&plan.result)acceptPlan(conversation,plan.result);
    else conversation.plan=plan;
  }catch(error){
    if(flow===conversation&&active.active())conversation.planError=error.message;
  }finally{
    conversation.planning=false;
    if(flow===conversation&&active.active()&&(!location.hash||location.hash==='#today'))await render();
  }
}
async function render(){
  const active=store;if(!active)return;
  const version=++renderVersion,hash=location.hash.slice(1)||'today',[view,id,unitId]=hash.split('/');
  const section=view==='assessment'?'assessments':view==='class'?'classes':routes.some(r=>r[0]===view)?view:'classes';
  const changed=lastRoute!==hash;lastRoute=hash;
  shell(section);if(view==='practice')document.querySelector('.crumb strong').textContent='Study';document.body.classList.remove('drawer-open');
  document.body.classList.toggle('focused',view==='practice');
  if(changed){context={};selectedUnit=unitId||'';main.innerHTML='<div class="pending" role="status"><span class="spinner"></span>Opening your workspace…</div>';window.scrollTo(0,0);}
  try{
    const [classes,allExams]=await Promise.all([active.rows('classes'),['materials','weak','boxes','study','teach'].includes(section)?[]:active.rows('assessments')]);
    if(version!==renderVersion||!active.active())return;
    const activeClasses=new Set(classes.map(c=>c.id));
    const exams=allExams.filter(e=>activeClasses.has(e.class_id)).sort((a,b)=>a.due_date.localeCompare(b.due_date)||a.name.localeCompare(b.name));
    const ctx={classes,exams,write:active.canEdit};
    let content;
    if(view==='today'){
      const [o,a]=await Promise.all([overview(active),access(active)]);
      Object.assign(ctx,{overview:o,identity,eligible:ctx.write&&canUseAI(a),offerAI:a.tester&&a.available&&!a.choice_recorded&&!canUseAI(a),onboarding:a.tester&&a.available&&a.notice===deskNotice&&a.choice_recorded===false?a:null,latest:a.latest?.proposal?a.latest:null});
      content=todayView(ctx,flow);
    }else if(view==='study'||view==='teach'){
      const key=view==='teach'?'teach':id,courseId=view==='teach'?id:unitId;
      const course=classes.find(c=>c.id===courseId);
      const [a,units,cards,diagrams]=await Promise.all([key?access(active):{},course&&key!=='models'?active.rows('study_units',course.id):[],course&&key!=='models'?active.rows('review_cards',course.id):[],course&&key==='models'?active.rows('study_diagrams',course.id):[]]);
      Object.assign(ctx,{course,units,cards,diagrams,eligible:ctx.write&&canUseAI(a)});
      content=studioView(key,ctx);
    }else if(view==='practice'){
      const [,a]=await Promise.all([practice.open(id),access(active)]);
      if(!active.active()||version!==renderVersion)return;
      ctx.eligible=ctx.write&&canUseAI(a);practice.optIn=ctx.eligible;practice.voiceEnabled=ctx.eligible&&a.voice&&a.can_offer_voice;
      await practice.loadImage();if(!active.active()||version!==renderVersion)return;
      content=practice.render(classes,ctx.eligible);
    }else if(view==='class'||view==='assessment'){
      const exam=view==='assessment'?exams.find(e=>e.id===id):null,course=classes.find(c=>c.id===(view==='assessment'?exam?.class_id:id));
      if(!course)content=empty('Item unavailable','It may have been archived or moved.',`<a class="textlink" href="#${section}">Back to ${section}</a>`);
      else{
        const [units,cards,materials,links,a,diagrams]=await Promise.all([active.rows('study_units',course.id),active.rows('review_cards',course.id),active.rows('study_materials',course.id),exam?active.rows('study_unit_assessments',course.id):[],access(active),active.rows('study_diagrams',course.id)]);
        Object.assign(ctx,{course,exam,units,cards,materials,links,diagrams,eligible:ctx.write&&canUseAI(a),unitId:selectedUnit});
        const visible=exam?units.filter(u=>links.some(l=>l.unit_id===u.id&&l.assessment_id===exam.id)):units;
        ctx.importUnit=visible.find(u=>u.id===selectedUnit)||(exam&&visible.length===1?visible[0]:null);
        ctx.unit=ctx.importUnit||(selectedUnit==='unfiled'&&cards.some(c=>!c.unit_id)?null:visible[0]);
        content=classView(ctx);
      }
    }else if(view==='weak'||view==='boxes'){
      ctx.cards=await active.rows('review_cards');content=reviewView(view,ctx.cards,classes,id,ctx.write);
    }else if(section==='materials'){ctx.materials=await active.rows('study_materials');content=materialsView(ctx);}
    else if(section==='assessments')content=examsView(ctx);
    else{ctx.units=await active.rows('study_units');content=classesView(ctx);}
    if(version!==renderVersion||!active.active())return;
    context=ctx;assistant.update();main.innerHTML=content;renderArt(main);if(changed)main.focus({preventScroll:true});
    if(view==='today'&&ctx.write&&ctx.onboarding&&!dialog.open&&active.offeredNotice!==deskNotice){
      active.offeredNotice=deskNotice;dialog.innerHTML=aiChoices(ctx.onboarding);dialog.showModal();
    }
    document.title=(view==='practice'?'Study':ctx.exam?.name||ctx.course?.name||routes.find(r=>r[0]===section)[1])+' · Admit Strategy';
  }catch(e){
    if(version!==renderVersion||!active.active())return;
    context={};main.innerHTML=empty('Couldn’t open this page',e.message,btn('retry','Try again','primary','flip'));
  }
}
function edit(table,id){
  const records={classes:context.classes,assessments:context.exams,study_units:context.units,review_cards:context.cards,study_materials:context.materials};
  const row=records[table]?.find(r=>r.id===id);if(id&&!row)return;
  showEditor({dialog,store,table,row,...context,onSaved:(result,archived)=>{
    overviewLoad=null;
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
    if(d.do==='ask-ai'){await assistant.open();return;}
    if(d.do==='drawer')document.body.classList.toggle('drawer-open');
    if(d.do==='retry')await render();
    if(d.do==='unit')location.hash=location.hash.split('/').slice(0,2).join('/')+'/'+d.id;
    if(d.do==='account'){
      const a=await access(active);if(!active.active())return;
      dialog.innerHTML=`<div class="section-line"><h2>Account</h2>${btn('close','Close','link')}</div><div class="actions">${a.tester?btn('ai-choices','AI study choices','secondary'):''}<a class="button secondary" href="portal.html?account=1">Family workspaces</a><a class="button secondary" href="portal.html?classic=1">Classic portal</a>${btn('sign-out','Sign out','link')}</div><p role="status"></p>`;
      dialog.showModal();
    }
    if(d.do==='ai-choices'){
      const a=await active.portal.rpc('smart_import_access',{p_student:active.student.id});if(!active.active())return;
      dialog.innerHTML=aiChoices(a);if(!dialog.open)dialog.showModal();
    }
    if(d.do==='withdraw-ai'||d.do==='decline-ai')await saveAiChoice(el.closest('form'),false);
    if(d.do==='sign-out'){
      el.disabled=true;
      try{const {error}=await client.auth.signOut();if(error)throw error;}
      catch{if(active.active()){dialog.querySelector('[role=status]').textContent='Sign-out could not finish. Try again.';el.disabled=false;}}
    }
    if(d.do==='theme')appearance();
    if(d.do==='close')dialog.close();
    if(d.do==='edit')edit(d.table,d.id);
    if(d.do==='upload'){
      const a=await access(active);if(!active.active())return;
      if(canUseAI(a)){const s=await importService(active);await s.launch({classId:context.course?.id,assessmentId:context.exam?.id,unitName:context.importUnit?.name});}
      else addFile();
    }
    if(d.do==='paste-notes'){flow.notes=flow.goal;flow.ask='What notes should we prepare?';await render();document.querySelector('#desk-notes')?.focus();}
    if(d.do==='describe'){
      const goal=flow.goal.trim();
      if(!goal){document.querySelector('#desk-goal')?.focus();return;}
      if(goal.length>1200){flow.notes=goal;flow.ask='Use these notes to prepare practice?';await render();return;}
      await preparePlan([goal]);
    }
    if(d.do==='choose-plan-exam'){
      const exam=context.exams.find(e=>e.id===d.id),form=el.closest('[data-study-plan]');
      if(exam&&form){
        form.elements.subject.value=context.classes.find(c=>c.id===exam.class_id).name;
        form.elements.assessment.value=exam.name;form.elements.due_date.value=exam.due_date;
        flow.plan.proposal.kind=exam.kind;
      }
    }
    if(d.do==='retry-plan')await preparePlan(flow.turns);
    if(d.do==='edit-plan'){flow.editPlan=true;await render();}
    if(d.do==='basic-plan'){
      flow.planError='';flow.plan=null;flow.turns=null;
      const goal=flow.goal.trim();if(!goal){document.querySelector('#desk-goal')?.focus();return;}
      if(goal.includes('\n')||goal.length>=350){await submitSource(new File([goal],'Study notes.txt',{type:'text/plain'}));return;}
      const {subject,assessment}=setupContext(goal,context.classes,context.exams);
      flow.exam=assessment;flow.confirmedExam=null;
      flow.proposal=context.classes.length?assessmentSuggestion(goal,{subject,assessment},qatarDay()):null;
      flow.ask=flow.proposal?'Check the class and date, then add your study material.':assessment?'What notes or study guide should we use for '+assessment.name+'?':subject?'What material should we use for '+subject.name+'?':'Which notes or study guide cover the topics you want to practise?';
      await render();document.querySelector('[data-assessment-proposal] h3, #desk-notes')?.focus({preventScroll:true});
    }
    if(d.do==='use-assessment'&&!flow.saving){
      const exam=context.exams.find(e=>e.id===d.id&&e.class_id===flow.proposal?.class_id&&e.due_date===flow.proposal?.due_date&&e.kind===flow.proposal?.kind);
      if(exam){flow.confirmedExam=flow.exam=exam;flow.proposal=null;flow.ask='What notes or study guide should we use for '+exam.name+'?';await render();document.querySelector('#desk-notes')?.focus();}
    }
    if(d.do==='skip-assessment'){flow.proposal=null;flow.ask='Which notes or study guide should we use?';await render();document.querySelector('#desk-notes')?.focus();}
    if(d.do==='setup-reset'){flow={goal:'',notes:''};await render();}
    if(d.do==='prepare-notes'){
      if(!flow.notes.trim()){document.querySelector('#desk-notes')?.focus();return;}
      await submitSource(new File([flow.notes.trim()],'Study notes.txt',{type:'text/plain'}));
    }
    if(d.do==='resume-import'){
      const s=await importService(active);await s.launch({});if(active.active()&&!s.busy)await s.act('resume');
    }
    if(d.do==='review-box')location.hash='boxes/'+Number(d.box);
    if(d.do==='review-concept'){const card=context.cards.find(c=>c.id===d.id);if(card)await startPractice({classId:card.class_id,unitId:card.unit_id,method:'learn',cards:[card.id]});}
    if(d.do==='studio-mode'||d.do==='studio-unit'){
      const key=d.mode,ctx=context;if(!Object.hasOwn(methods,key)||!ctx.write)return;
      const unitId=d.do==='studio-unit'?d.id:ctx.unit?.id;
      const scoped=ctx.cards.filter(c=>(c.unit_id||'unfiled')===(unitId||'unfiled')&&c.answer?.trim());
      if(['teach','recall'].includes(key)&&!ctx.eligible){location.hash=key==='teach'?'teach':'study/recall';return;}
      const request={classId:ctx.course.id,assessmentId:ctx.exam?.id,unitId:unitId==='unfiled'?null:unitId,cards:unitId&&unitId!=='unfiled'?null:scoped.slice(0,100).map(c=>c.id)};
      if(key==='models'){
        const diagrams=ctx.diagrams.filter(row=>row.unit_id===unitId);
        if(diagrams.length===1){await startPractice({classId:ctx.course.id,method:'diagram',diagramId:diagrams[0].id});return;}
        dialog.innerHTML='<div class="section-line"><h2>Models</h2>'+btn('close','Close','link')+'</div>'+(diagrams.length?'<div class="actions">'+diagrams.map(row=>btn('start-model',row.title,'secondary','model',`data-id="${row.id}"`)).join('')+'</div>':'<p>No saved diagram in this unit yet.</p><a class="textlink" href="portal.html?classic=1">Create a model in the classic portal</a>');dialog.showModal();return;
      }
      if(!scoped.length){toast('Add a term or study material to practise this unit.');return;}
      if(key==='quiz'){
        dialog.innerHTML='<div class="section-line"><h2>Quiz</h2>'+btn('close','Close','link')+'</div><div class="actions">'+btn('quiz-format','Written answers','primary','pencil','data-method="quiz_written"')+btn('quiz-format','Multiple choice','secondary','checklist','data-method="quiz_choice"')+'</div>';dialog.showModal();
        for(const choice of dialog.querySelectorAll('[data-do=quiz-format]'))choice.onclick=async()=>{closeDialog();try{await startPractice({...request,method:choice.dataset.method});}catch(e){if(active.active())toast(e.message);}};
      }else await startPractice({...request,method:methods[key]});
    }
    if(d.do==='start-model'&&context.diagrams?.some(row=>row.id===d.id)){closeDialog();await startPractice({classId:context.course.id,method:'diagram',diagramId:d.id});}
    if(d.do==='start-unit')await startPractice({classId:context.course.id,unitId:context.unit?.id,assessmentId:context.exam?.id,method:d.method||'learn',cards:context.unit?null:context.cards.filter(c=>!c.unit_id).slice(0,100).map(c=>c.id)});
    if(d.do==='recommended'){
      const g=context.overview.groups.find(g=>g.class_id===d.cid&&String(g.unit_id||'')===d.uid&&String(g.assessment_id||'')===d.exam);
      if(g)await startPractice({classId:g.class_id,unitId:g.unit_id,assessmentId:g.assessment_id,method:g.weak_count?'learn':g.assessment_id?'quiz_choice':'flashcard'});
    }
    if(d.do.startsWith('practice-')){await practice.action(d.do,d);overviewLoad=null;}
    if(d.do==='material'){
      const row=context.materials?.find(m=>m.id===d.id);if(!row)return;el.disabled=true;
      const url=await active.fileUrl(row);if(!active.active()||!el.isConnected)return;
      const link=document.createElement('a');link.href=url;link.rel='noopener noreferrer';link.target='_blank';document.body.append(link);link.click();link.remove();
    }
  }catch(e){if(active.active())toast(e.message);}finally{if(el.isConnected&&d.do==='material')el.disabled=false;}
});
async function saveAiChoice(form,accept){
  const active=store;if(!active||form.dataset.busy)return;
  form.dataset.busy='1';const status=form.querySelector('[role=status]');status.textContent='Saving your choice…';
  try{
    const a=await active.portal.rpc('set_desk_ai_choice',{p_student:active.student.id,p_notice:deskNotice,p_accept:accept,p_voice:accept&&Boolean(form.elements.voice?.checked)});
    if(!active.active())return;
    accessLoad=Promise.resolve(a);if(smart)smart.access=a;
    practice.optIn=canUseAI(a);practice.voiceEnabled=practice.optIn&&a.voice&&a.can_offer_voice;
    if(!practice.voiceEnabled)practice.lesson.leave();
    closeDialog();await render();toast(accept?'AI choices saved':'AI is off for this account');
  }catch{if(active.active())status.textContent='Your choice could not be confirmed. Reopen Account to check or try again.';}
  finally{delete form.dataset.busy;}
}
document.addEventListener('submit',async e=>{
  if(e.target.matches('[data-ai-choices]')){e.preventDefault();await saveAiChoice(e.target,true);return;}
  const form=e.target;
  if(form.matches('[data-plan-reply]')){
    e.preventDefault();
    const reply=new FormData(form).get('reply').trim();
    if(reply&&flow.turns?.length<4)await preparePlan([...flow.turns,reply]);
    return;
  }
  if(form.matches('[data-study-plan]')){
    e.preventDefault();
    const active=store,conversation=flow,plan=conversation.plan;
    if(!active?.canEdit||!plan||conversation.saving)return;
    const values=Object.fromEntries(new FormData(form)),status=form.querySelector('[role=status]');
    if(values.assessment.trim()&&!values.due_date){status.textContent='Enter the assessment date, or leave the assessment blank.';return;}
    conversation.saving=true;
    form.querySelector('fieldset').disabled=form.querySelector('button').disabled=true;
    status.textContent='Saving your plan…';
    try{
      const saved=await active.portal.rpc('confirm_study_setup',{p_job:plan.id,p_class:values.subject.trim(),p_unit:values.unit.trim(),p_assessment:values.assessment.trim(),p_kind:plan.proposal.kind,p_date:values.assessment.trim()?values.due_date:null});
      if(active.active()&&flow===conversation){acceptPlan(conversation,saved);await render();}
    }catch(error){if(active.active()&&form.isConnected)status.textContent=error.message;}
    finally{conversation.saving=false;form.querySelector('fieldset').disabled=form.querySelector('button').disabled=false;}
    return;
  }
  if(!form.matches('[data-assessment-proposal]'))return;
  e.preventDefault();
  const active=store,conversation=flow,draft=conversation.proposal;
  if(!active?.canEdit||!draft||conversation.saving)return;
  const {name,class_id,due_date}=Object.fromEntries(new FormData(form));
  const status=form.querySelector('[role=status]');
  if(!name.trim()||!context.classes.some(c=>c.id===class_id)){status.textContent='Choose a class and enter an assessment name.';return;}
  const values={name:name.trim(),class_id,due_date,kind:draft.kind};
  conversation.saving=true;
  const controls=form.querySelectorAll('fieldset, button');
  controls.forEach(el=>el.disabled=true);status.textContent='Checking your calendar…';
  try{
    const saved=await confirmAssessment(active,values);
    if(!active.active()||flow!==conversation)return;
    overviewLoad=null;conversation.confirmedExam=conversation.exam=saved;conversation.proposal=null;
    conversation.ask='What notes or study guide should we use for '+saved.name+'?';
    if(form.isConnected){await render();document.querySelector('#desk-notes')?.focus({preventScroll:true});}
  }catch(error){if(active.active()&&form.isConnected)status.textContent=error.message;}
  finally{conversation.saving=false;controls.forEach(el=>el.disabled=false);}
});
document.addEventListener('input',e=>{
  if(e.target.closest('[data-assessment-proposal]')&&flow.proposal&&['name','class_id','due_date'].includes(e.target.name)){
    flow.proposal[e.target.name]=e.target.value;
    if(e.target.name!=='name')e.target.form.querySelector('[data-calendar-options]').innerHTML=calendarOptions(flow.proposal,context.exams);
  }
  if(e.target.id==='desk-goal')flow.goal=e.target.value;
  if(e.target.id==='desk-notes')flow.notes=e.target.value;
  if(e.target.id==='desk-answer')practice?.input(e.target.value);
});
document.addEventListener('change',e=>{
  if(e.target.matches('[data-setup-file]')){const files=[...e.target.files];e.target.value='';if(files.length)submitSource(files).catch(err=>toast(err.message));}
  if(e.target.matches('[data-lesson-audio]')&&context.eligible&&e.target.files[0])practice?.lesson.choose(e.target.files[0]);

});
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&practice?.lesson.focused){practice.lesson.focused=false;document.body.classList.remove('desk-classroom-full');renderPractice();}});
window.addEventListener('pagehide',()=>practice?.lesson.leave());
window.addEventListener('hashchange',()=>{assistant.close();practice?.lesson.leave();closeDialog();render();});
window.addEventListener('keydown',e=>{if(e.key==='Escape')document.body.classList.remove('drawer-open');});
