import {modes} from '../preview/study-modes.js';
import {attrs,btn,empty,esc,icon,route} from '../preview/ui.js';

export const methods={quiz:'quiz_written',learn:'learn',flash:'flashcard',teach:'feynman',recall:'blurting',models:'diagram'};
export function studioCards(scoped=false){
  return '<div class="mode-grid">'+modes.map(([key,title,desc,glyph],i)=>{
    const body='<span class="mode-icon '+['fern','clay','iris'][i%3]+'">'+icon(glyph,26)+'</span><h2>'+title+'</h2><p>'+desc+'</p>'+icon('arrow',17);
    return scoped?'<button type="button" class="mode-card" data-do="studio-mode" '+attrs({mode:key})+'>'+body+'</button>':'<a class="mode-card" href="#'+(key==='teach'?'teach':'study/'+key)+'">'+body+'</a>';
  }).join('')+'</div>';
}
export function studioView(key,{classes,course,units=[],cards=[],diagrams=[],write,eligible}){
  const mode=modes.find(([id])=>id===key);
  if(!mode)return '<header class="page-title"><p class="eyebrow">Practice, your way</p><h1>Study studio</h1></header>'+studioCards();
  const path=key==='teach'?'teach':'study/'+key;
  const heading='<div class="focus-top">'+route('study','Study studio','left')+'</div><header class="page-title"><p class="eyebrow">'+esc(mode[2])+'</p><h1>'+esc(mode[1])+'</h1></header>';
  if(!write)return heading+empty('Read-only workspace','You can view your saved material in Classes.',route('classes','Open classes'));
  if(['teach','recall'].includes(key)&&!eligible)return heading+empty('AI feedback is unavailable for this account','You can practise with your approved material in the classic portal.','<a class="textlink" href="portal.html?classic=1">Open classic portal</a>');
  if(!course)return heading+(classes.length?'<section><div class="section-title"><h2>Choose a class</h2></div><div class="list-panel">'+classes.map(c=>'<a class="material-row" href="#'+path+'/'+esc(c.id)+'">'+icon('book',18)+' '+esc(c.name)+'</a>').join('')+'</div></section>':empty('Add your first study material','Use Today to get started.',route('today','Open Today')));
  const rows=key==='models'?diagrams.map(d=>btn('start-model',d.title,'subtle','model',attrs({id:d.id}))):
    [...units,{id:'unfiled',name:'Unfiled concepts'}].filter(u=>cards.some(c=>(c.unit_id||'unfiled')===u.id&&c.answer?.trim())).map(u=>btn('studio-unit',u.name,'subtle','book',attrs({id:u.id,mode:key})));
  return heading+'<div class="section-title"><h2>'+esc(course.name)+'</h2>'+route(path,'Change class')+'</div>'+
    (rows.length?'<div class="actions">'+rows.join('')+'</div>':empty(key==='models'?'No saved models':'No practice material yet',key==='models'?'Add a labelled diagram in the classic portal.':'Add schoolwork or a term to this class.',key==='models'?'<a class="textlink" href="portal.html?classic=1">Open classic portal</a>':route('class/'+course.id,'Open class')));
}
