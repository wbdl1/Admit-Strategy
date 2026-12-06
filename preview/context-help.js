import {esc,icon} from './ui.js';

const prompts={
  bio:[
    ['Separate the solute from the water. Which of those can move through the membrane?', 'Picture two compartments separated by a membrane. One contains more dissolved salt. Mark where the water is more dilute.'],
    ['Imagine particles moving in both directions. Which side starts with more particles able to cross?', 'A drop of dye spreads in still water. Think about whether each individual particle needs a pump.'],
    ['Which direction would the ions tend to move on their own?', 'Consider a cell with more potassium inside than outside. What would it take to bring in one more ion?'],
    ['Think about the properties of the substance trying to cross.', 'Compare a small nonpolar molecule with a charged ion at the same membrane.']
  ],
  geo:[
    ['Think about how the speed of the current changes around a bend.', 'Trace the path of the fastest flow through a curved river channel. Where would it meet a bank?'],
    ['What happens to the sediment load when water slows down?', 'Compare a fast stream carrying sand with the same water entering a quiet pool.'],
    ['During a flood, what land can water reach beyond the channel?', 'Picture a cross section of a river valley. Which nearby surface lies low enough for floodwater to cover?']
  ],
  spa:[
    ['Think of a courteous way to express a wish, then name the drink.', 'How would you ask politely for tea instead of coffee? Try the opening of that request.'],
    ['Think of the item a server brings after a meal. Add a polite closing.', 'You have finished eating and would like to pay. What would you ask your server for?'],
    ['Include both the object you want and the number of people.', 'Imagine arriving at a café with two friends. Which part of your request would change?']
  ]
};
export const askButton=()=>'<button class="ask-launch" type="button" data-do="ask-ai" aria-haspopup="dialog" aria-controls="ask-panel">'+icon('spark',16)+' Ask AI <kbd>⌘ / Ctrl J</kbd></button>';

export function helpContext(service,run,view,id){
  const session=run?.method===view?run:null;
  const item=session?.items[session.index];
  const card=item&&service.cards.find(c=>c.id===item.review_card_id);
  const selectedExam=view==='assessment'?service.assessments.find(a=>a.id===id):null;
  const classId=session?.session.class_id||selectedExam?.class_id||(view==='class'?id:null);
  const course=service.classes.find(c=>c.id===classId);
  const unitId=card?.unit_id||selectedExam?.unit_id;
  const exam=selectedExam||service.assessments.find(a=>a.class_id===classId&&(!unitId||a.unit_id===unitId));
  const unit=service.units.find(u=>u.class_id===classId&&(!unitId||u.id===unitId));
  const material=service.materials.find(m=>m.class_id===classId);
  const weakness=course?service.weak.find(c=>c.class_id===classId&&(!unit||c.unit_id===unit.id)):null;
  const recalling=Boolean(card&&session.session.status!=='completed'&&!session.feedback&&!session.flipped);
  const pair=card&&prompts[classId]?.[Number(card.id.split('-').at(-1))];
  return {key:[view,id,classId,unit?.id,card?.id,recalling].join('/'),course:course?.name,unit:unit?.name,exam:exam?.name,
    source:material?.title,question:card?.prompt,reason:card?.reason,weakness:weakness?.term,recalling,
    hint:pair?.[0],example:pair?.[1]};
}

export function mountHelp(context){
  const panel=document.createElement('dialog');
  panel.id='ask-panel';panel.setAttribute('aria-labelledby','ask-title');
  panel.innerHTML='<header><div class="ask-emblem">'+icon('spark',23)+'</div><div><h2 id="ask-title">Ask AI</h2><small>Simulated study assistant</small></div><button type="button" data-close class="icon-button" aria-label="Close assistant">'+icon('close',18)+'</button></header><div class="ask-scroll"><div data-scope></div><div data-thread role="log" aria-live="polite"></div><div data-options></div></div><form><label class="sr" for="ask-message">Ask about this activity</label><input id="ask-message" maxlength="300" autocomplete="off" placeholder="Ask about this activity…"><button class="send" aria-label="Send question">'+icon('send',16)+'</button></form>';
  document.body.append(panel);
  const scope=panel.querySelector('[data-scope]'),thread=panel.querySelector('[data-thread]'),options=panel.querySelector('[data-options]'),input=panel.querySelector('input');
  let key,opener,hints=0;
  const buttons=(items)=>items.map(([intent,label])=>'<button type="button" class="button secondary" data-help="'+intent+'">'+esc(label)+'</button>').join('');
  function sync(){
    if(!panel.open)return;
    const c=context();if(c.key===key)return;
    key=c.key;thread.replaceChildren();input.value='';hints=0;
    scope.innerHTML='<p class="eyebrow">Current activity</p><h3>'+esc(c.unit||c.course||'Study desk')+'</h3>'+(c.exam?'<p>'+esc(c.exam)+'</p>':'')+(c.source?'<small>'+icon('file',14)+esc(c.source)+'</small>':'');
    options.innerHTML=buttons(c.recalling?[['hint','Give me a hint'],['example','Try an example']]:c.course?[['explain','Explain the idea'],['next','What should I practice?']]:[['next','Find a starting point']]);
  }
  function add(label,text){
    const section=document.createElement('section'),heading=document.createElement('strong'),p=document.createElement('p');
    heading.textContent=label;p.textContent=text;section.append(heading,p);thread.append(section);
    panel.querySelector('.ask-scroll').scrollTop=panel.querySelector('.ask-scroll').scrollHeight;
  }
  function respond(intent,question){
    const c=context();
    add('You',question);
    let message;
    if(!c.course)message='Open one of your sample classes, an assessment, or a question. I can then use that activity’s study material.';
    else if(c.recalling&&intent!=='example'){
      message=(hints++===0?c.hint:c.example)||'Choose one detail from the question that would help you reason through it.';
      if(hints>2)message='Try stating your prediction and why it follows. Check your response in the question to compare it with the source.';
    }else if(intent==='example')message=c.example||'Open a practice question from this unit for a worked scenario.';
    else if(intent==='next')message=c.weakness?'Your sample practice marks '+c.weakness+' for review. Open Learn in '+c.unit+' and try explaining it in your own words.':'Practice a question from '+(c.unit||c.course)+' to get a first learning signal.';
    else if(c.reason)message=c.reason;
    else message='Open '+(c.source||'the approved notes')+' in '+c.course+' and identify the main relationship. Start a unit question for a source-specific explanation.';
    add('Study assistant',message);
  }
  function open(){
    if(panel.open){close();return;}
    opener=document.activeElement;
    if(matchMedia('(max-width: 860px)').matches)panel.showModal();else panel.show();
    document.body.classList.add('with-ask');sync();input.focus({preventScroll:true});
  }
  function close(){if(panel.open)panel.close();}
  panel.addEventListener('close',()=>{document.body.classList.remove('with-ask');if(opener?.isConnected)opener.focus({preventScroll:true});});
  panel.addEventListener('click',e=>{const b=e.target.closest('[data-help]');if(b)respond(b.dataset.help,b.textContent);if(e.target.closest('[data-close]'))close();});
  panel.querySelector('form').addEventListener('submit',e=>{
    e.preventDefault();const q=input.value.trim();if(!q)return;input.value='';
    const intent=/example|scenario/i.test(q)?'example':/next|practice|revisit/i.test(q)?'next':'explain';respond(intent,q);
  });
  document.addEventListener('keydown',e=>{
    if((e.metaKey||e.ctrlKey)&&!e.altKey&&e.key.toLowerCase()==='j'){e.preventDefault();if(!document.querySelector('#controls[open]'))open();}
    if(e.key==='Escape'&&panel.open){e.preventDefault();close();}
  });
  return {open,sync};
}
