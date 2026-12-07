import {evaluate} from './demo-service.js';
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

function exercise(card){
  if(!card)return null;
  const [course,index]=String(card.example_id||card.id).split('-');
  const [hint,example]=prompts[course]?.[index]||[];
  return {card,hint,example};
}

export function helpContext(service,run,view,id,selectedUnit){
  const session=run?.method===view?run:null;
  const item=session?.items[session.index];
  const active=item&&service.cards.find(c=>c.id===item.review_card_id&&c.class_id===session.session.class_id);
  const assessment=view==='assessment'?service.assessments.find(a=>a.id===id):null;
  const classId=session?.session.class_id||assessment?.class_id||(view==='class'?id:null);
  const course=service.classes.find(c=>c.id===classId);
  const units=service.units.filter(u=>u.class_id===classId);
  const unitId=active?.unit_id||assessment?.unit_id||(view==='class'?selectedUnit:null);
  const unit=units.find(u=>u.id===unitId)||(!active&&!assessment?units[0]:null);
  const inUnit=record=>Boolean(unit)&&record.class_id===classId&&record.unit_id===unit.id;
  const assessmentInUnit=assessment||service.assessments.find(inUnit);
  const material=service.materials.find(inUnit);
  const weak=service.weak.filter(inUnit);
  const cards=service.cards.filter(inUnit);
  const ordered=[...new Set([...(active&&inUnit(active)?[active]:[]),...weak,...cards])];
  const recalling=Boolean(active&&session.session.status!=='completed'&&!session.feedback&&!session.flipped);
  return {key:[view,id,classId,unit?.id,active?.id,recalling,ordered[0]?.id].join('/'),course:course?.name,unit:unit?.name,
    exam:assessmentInUnit?.name,source:material?.title,recalling,activities:ordered.map(exercise),weakness:weak[0]?.term};
}

export function unitInvitation(context){
  const card=context.activities[0]?.card;
  if(!card)return '';
  return '<button type="button" class="unit-invitation" data-do="ask-ai" aria-haspopup="dialog" aria-controls="ask-panel"><span class="ask-emblem">'+icon('spark',18)+'</span><span><small>Ask AI · '+esc(context.unit)+'</small><strong>'+esc(card.prompt)+'</strong></span>'+icon('arrow',17)+'</button>';
}

export function mountHelp(context){
  const panel=document.createElement('dialog');
  panel.id='ask-panel';panel.setAttribute('aria-labelledby','ask-title');
  panel.innerHTML='<header><div class="ask-emblem">'+icon('spark',23)+'</div><div><h2 id="ask-title">Ask AI</h2><small>Simulated study assistant</small></div><button type="button" data-close class="icon-button" aria-label="Close assistant">'+icon('close',18)+'</button></header><div class="ask-scroll"><div data-scope></div><div data-thread role="log" aria-live="polite"></div><div data-options></div></div><form><label class="sr" for="ask-message">Ask about this activity</label><input id="ask-message" maxlength="300" autocomplete="off" placeholder="Ask about this activity…"><button class="send" aria-label="Send question">'+icon('send',16)+'</button></form>';
  document.body.append(panel);
  const scope=panel.querySelector('[data-scope]'),thread=panel.querySelector('[data-thread]'),options=panel.querySelector('[data-options]'),input=panel.querySelector('input');
  let key,opener,index=0,hints=0;
  const buttons=(items)=>items.map(([intent,label])=>'<button type="button" class="button secondary" data-help="'+intent+'">'+esc(label)+'</button>').join('');
  function add(label,text){
    const section=document.createElement('section'),heading=document.createElement('strong'),p=document.createElement('p');
    heading.textContent=label;p.textContent=text;section.append(heading,p);thread.append(section);
    const scroll=panel.querySelector('.ask-scroll');scroll.scrollTop=scroll.scrollHeight;
  }
  function ask(c){
    const problem=c.activities[index];
    if(!problem){
      add('Study assistant',c.unit?'There are no study questions in this unit yet. Add material to get started.':'Open a unit or a practice question so we can work from your study material.');
      options.replaceChildren();return;
    }
    add('Study assistant',c.recalling?(problem.hint||'Which detail in the question could help you make a prediction?'):problem.card.prompt);
    options.innerHTML=buttons([['hint','Give me a hint'],...(problem.example?[['example','Try an example']]:[]),...(!c.recalling&&index+1<c.activities.length?[['next','Another unit question']]:[])]);
  }
  function sync(){
    if(!panel.open)return;
    const c=context();if(c.key===key)return;
    key=c.key;thread.replaceChildren();input.value='';hints=0;index=0;
    scope.innerHTML='<p class="eyebrow">'+esc(c.course||'Current activity')+'</p><h3>'+esc(c.unit||'Study desk')+'</h3>'+(c.exam?'<p>'+esc(c.exam)+'</p>':'')+(c.source?'<small>'+icon('file',14)+esc(c.source)+'</small>':'');
    input.placeholder=c.activities.length?'Reply or ask for a hint…':'Ask about this activity…';
    ask(c);
  }
  function respond(intent,question){
    sync();
    const c=context(),problem=c.activities[index];
    if(!problem)return;
    add('You',question);
    if(intent==='next'&&!c.recalling&&index+1<c.activities.length){index++;hints=0;ask(c);return;}
    let message;
    if(intent==='hint'||intent==='example'){
      const next=intent==='example'||c.recalling||hints>0?problem.example:problem.hint;hints++;
      message=next||problem.hint||'Identify one detail in the question, then predict what follows from it.';
    }else{
      const result=evaluate(problem.card,question);
      if(c.recalling){
        message=result.rating==='knew'?'What detail in the question supports your reasoning? Try adding that to your study answer.':problem.example||problem.hint||'Which part of the question supports your reasoning?';
      }else if(result.rating==='knew'){
        message=problem.card.reason;
      }else if(result.rating==='missed'&&question.length>=5){
        message='Revisit this detail from the unit. '+problem.card.reason;
      }else{
        message='Can you make your reasoning more specific? '+(problem.hint||problem.card.prompt);
      }
    }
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
    const intent=/^(?:give me |can i (?:have|try) )?(?:an? )?example\b/i.test(q)?'example':/^(?:give me |i need |can i have )?(?:a )?hint\b|^i (?:don't|don’t|do not) know\b/i.test(q)?'hint':/^(?:another|next) (?:unit )?question\b/i.test(q)?'next':'answer';respond(intent,q);
  });
  document.addEventListener('keydown',e=>{
    if((e.metaKey||e.ctrlKey)&&!e.altKey&&e.key.toLowerCase()==='j'){e.preventDefault();if(!document.querySelector('#controls[open]'))open();}
    if(e.key==='Escape'&&panel.open){e.preventDefault();close();}
  });
  return {open,sync};
}
