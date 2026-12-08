import {askButton,helpContext,mountHelp} from './context-help.js';
import {PreviewService,modes} from './demo-service.js';
import {renderArt} from './illustrations.js';
import {icon,esc,btn,attrs} from './ui.js';
import {createTutor} from './tutor.js';
import {createPractice} from './practice.js';
import {createWorkspace} from './workspace.js';
const main=document.querySelector('#main'),dialog=document.querySelector('#controls'),service=new PreviewService();
const scenarios={failNext:false,slow:false};
let current='',drawer=false,timer,theme='system';
try{theme=localStorage.getItem('admit-design-preview-theme')||'system';}catch{}
const mq=matchMedia('(prefers-color-scheme:dark)');
function appearance(value){theme=value;document.documentElement.dataset.theme=value==='system'?(mq.matches?'dark':'light'):value;try{localStorage.setItem('admit-design-preview-theme',value);}catch{}}
mq.addEventListener('change',()=>appearance(theme));appearance(theme);
const navGroups=[['Workspace',[['today','Today','today'],['classes','Classes','book'],['assessments','Assessments','calendar']]],['Practice',[['study','Study studio','study'],['tutor','Tutor','spark'],['teach','Teach It','people'],['weak','Weak points','weak'],['boxes','Review boxes','boxes']]]];
const titles=Object.fromEntries([...navGroups.flatMap(([,rows])=>rows.map(([id,title])=>[id,title])),...modes.map(([id,title])=>[id,title]),['class','Classes'],['assessment','Assessments']]);
const emit=(message)=>{const toast=document.querySelector('#toast');toast.textContent=message;toast.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>toast.classList.remove('show'),3000);};
const navigate=path=>{if(location.hash.slice(1)===path){draw();return;}location.hash=path;};
const practice=createPractice(service,draw,navigate);
const tutor=createTutor(service,practice,draw);
const workspace=createWorkspace(service,draw,navigate,(...args)=>practice.start(...args),scenarios);
const help=mountHelp(()=>{const [view,id]=(location.hash.slice(1)||'today').split('/');return view==='tutor'?helpContext(service,null,'class',id||service.classes[0]?.id):helpContext(service,practice.current,view,id,workspace.selectedUnit);});
const brand=`<a class="brand" href="#today" aria-label="Admit Strategy Today"><span class="brandmark"><i></i><i></i><i></i></span><span>Admit Strategy</span></a>`;
const navLink=([id,title,g],selected)=>`<a href="#${id}" class="nav-link ${id===selected?'active':''}" ${id===selected?'aria-current="page"':''}>${icon(g,19)}<span>${title}</span></a>`;
function navigation(view){
 const selected=view==='class'?'classes':view==='assessment'?'assessments':modes.some(([id])=>id===view)&&view!=='teach'?'study':view;
 document.querySelector('#sidebar').innerHTML=brand+`<button class="drawer-close" data-do="drawer" aria-label="Close menu">${icon('close')}</button><nav aria-label="Workspace navigation">${navGroups.map(([label,rows])=>`<div class="nav-group"><span>${label}</span>${rows.map(row=>navLink(row,selected)).join('')}</div>`).join('')}</nav><div class="sidebar-foot"><button class="nav-link" data-do="controls">${icon('sliders',18)} Preview controls</button><div class="profile"><span class="avatar">M</span><span><b>Maya Ellis</b><small>Demo workspace</small></span></div></div>`;
 document.querySelector('#topbar').innerHTML=`<div class="crumb"><button class="mobile-menu" aria-label="Open navigation" data-do="drawer">${icon('menu')}</button>${icon('book',16)}<span class="crumb-workspace">Workspace</span><span class="crumb-brand">Admit Strategy</span><i>/</i><strong>${esc(titles[view]||'Today')}</strong></div><div class="top-actions">${askButton()}<button class="preview-indicator" data-do="controls"><span></span> Design preview</button><button class="icon-button" data-do="theme" aria-label="Change theme">${icon(document.documentElement.dataset.theme==='dark'?'moon':'sun',17)}</button></div>`;
 document.querySelector('#mobile-nav').innerHTML=[['today','Today','today'],['classes','Classes','book'],['study','Study','study']].map(r=>navLink(r,selected)).join('')+`<button data-do="drawer" class="nav-link">${icon('menu',19)}<span>More</span></button>`;
 document.body.classList.toggle('drawer-open',drawer);
 document.body.classList.toggle('focused',modes.some(([m])=>m===view));
}
function draw(){
 let [view,id]=(location.hash.slice(1)||'today').split('/');if(!Object.hasOwn(titles,view))view='today';
 const changed=current!==location.hash;current=location.hash;
 if(changed){drawer=false;window.scrollTo(0,0);}
 navigation(view);
 let content;
 if(view==='tutor')content=tutor.render(id);
 else if(modes.some(([key])=>key===view)){content=practice.render(view);content=tutor.returnLink(practice.current?.session.id)+content;}
 else if(view==='class'||view==='assessment')content=workspace.classPage(view==='class'?id:null,view==='assessment'?id:null);
 else content=(workspace[view]||workspace.today)();
 main.innerHTML=content;renderArt(main);help.sync();document.title=(titles[view]||'Today')+' · Admit Strategy preview';
 if(changed)main.focus({preventScroll:true});
}
function controls(themeOnly=false){
 dialog.innerHTML=`<div class="section-line"><h2>${themeOnly?'Appearance':'Preview controls'}</h2><button class="icon-button" aria-label="Close" data-do="close">${icon('close')}</button></div><p class="hint">Fictional workspace. AI and voice responses are simulated. Changes last until you reload.</p><fieldset><legend>Theme</legend><div class="actions">${['light','dark','system'].map((t,i)=>btn('set-theme',t[0].toUpperCase()+t.slice(1),t===theme?'primary':'secondary',['sun','moon','monitor'][i],attrs({theme:t}))).join('')}</div></fieldset>${themeOnly?'':`<fieldset><legend>Try a workspace state</legend><div class="scenario-buttons">${[['populated','Sample workspace','book'],['empty','Empty workspace','folder'],['loading','Preparation in progress','clock'],['error','Recoverable preparation error','flag']].map(([s,t,g])=>btn('scenario',t,'secondary',g,attrs({state:s}))).join('')}</div></fieldset>`}`;
 if(!dialog.open)dialog.showModal();
}
function doAction(a,d){
 if(a==='ask-ai'){help.open();return;}
 if(a==='controls'||a==='theme'){controls(a==='theme');return;}
 if(a==='close'){dialog.close();return;}
 if(a==='set-theme'){appearance(d.theme);draw();controls(false);return;}
 if(a==='drawer'){drawer=!drawer;document.body.classList.toggle('drawer-open',drawer);return;}
 if(a==='scenario'){
  dialog.close();scenarios.slow=d.state==='loading';
  if(d.state==='loading'){workspace.scenarioLoading();return;}if(d.state==='error'){workspace.scenarioError();return;}
  service.reset(d.state==='empty');workspace.clear();practice.reset();tutor.reset();navigate('today');draw();return;
 }
 const result=tutor.action(a,d)||workspace.action(a,d)||practice.action(a,d);if(typeof result==='string')emit(result);
}
document.addEventListener('click',e=>{
 if(e.target.closest('.skip')){e.preventDefault();main.focus();return;}
 const el=e.target.closest('[data-do]');if(el){doAction(el.dataset.do,el.dataset);return;}
 if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();return;}
 if(drawer&&(e.target.closest('a')||!e.target.closest('#sidebar'))){drawer=false;document.body.classList.remove('drawer-open');}
});
document.addEventListener('input',e=>{const d=e.target.dataset;if(d.input)workspace.input(d.input,e.target.value);if(d.text)practice.input(d.text,e.target.value);if(d.edit)workspace.edit(d.edit,e.target.value);});
document.addEventListener('change',e=>{if(e.target.matches('[data-file]'))workspace.file(e.target.files?.[0]);if(e.target.matches('[data-pick]'))workspace.pick(Number(e.target.dataset.pick),e.target.checked);});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&drawer){drawer=false;document.body.classList.remove('drawer-open');}if(e.key==='Enter'&&!e.shiftKey&&e.target.id==='goal'){e.preventDefault();doAction('describe',{});}});
document.addEventListener('fullscreenchange',()=>{const button=main.querySelector('[data-do=fullscreen]');if(button)button.innerHTML=icon('full',17)+(document.fullscreenElement?'Exit fullscreen':'Fullscreen');});
window.addEventListener('hashchange',()=>{document.body.classList.remove('cinema');if(document.fullscreenElement&&location.hash!=='#teach')document.exitFullscreen?.().catch(()=>{});draw();});draw();
