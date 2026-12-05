import {btn,attrs,esc,icon,empty} from '../preview/ui.js';
export function reviewView(view,cards,classes,selected,write){
  const courses=new Map(classes.map(c=>[c.id,c.name])),visible=cards.filter(c=>courses.has(c.class_id));
  const weak=view==='weak',box=[1,2,3,4,5].includes(Number(selected))?Number(selected):1;
  const group=weak?visible.filter(c=>['missed','partly'].includes(c.last_rating)):visible.filter(c=>c.box===box);
  group.sort((a,b)=>(a.next_review||'').localeCompare(b.next_review||'')||a.term.localeCompare(b.term));
  const tabs=weak?'':'<div class="box-tabs">'+[1,2,3,4,5].map(n=>`<button data-do="review-box" data-box="${n}" class="${n===box?'on':''}" ${n===box?'aria-current="page"':''}>${icon('boxes',22)}<strong>Box ${n}</strong><small>${visible.filter(c=>c.box===n).length} ${visible.filter(c=>c.box===n).length===1?'concept':'concepts'}</small></button>`).join('')+'</div>';
  const rows=group.map(c=>`<div class="evidence-row"><span class="mode-icon">${icon(weak?'sprout':'boxes')}</span><div><strong>${esc(c.term)}</strong><small>${esc(courses.get(c.class_id))} · ${esc(weak?(c.last_rating==='partly'?'Partly recalled':'Missed last time'):c.next_review?'Review '+c.next_review:'Ready to study')}</small></div>${write?btn('review-concept','Practice','subtle','arrow',attrs({id:c.id})):''}</div>`).join('');
  return `<header class="page-title"><p class="eyebrow">${weak?'Based on your answers':'Spaced review'}</p><h1>${weak?'Weak points':'Review boxes'}</h1></header>${tabs}<div class="list-panel">${rows||empty(weak?'Nothing to revisit yet':'This box is empty',weak?'Concepts appear here after a missed or partly correct answer.':'Your saved practice answers move concepts between boxes.')}</div>`;
}
