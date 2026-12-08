const tidy=value=>String(value||'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
const topicKey=value=>tidy(value).split(/[^\p{L}\p{N}]+/u).filter(w=>w&&!['and','the','of','in','unit','introduction','to','revision','review'].includes(w)).sort().join(' ');

function parentTopic(a,b){
  const [parent,child]=a.length<b.length?[a,b]:[b,a];
  if(topicKey(parent).split(' ').filter(Boolean).length<2)return false;
  const base=tidy(child).split(/\s*[:–—]\s*/)[0];
  return base!==tidy(child)&&topicKey(parent)===topicKey(base);
}

export async function appendFiles(current, incoming, limit=8){
  const next=[...current],messages=[];
  for(const file of incoming){
    const alike=next.filter(prev=>prev.name===file.name&&prev.size===file.size);
    if(alike.length&&file.size<=20*1024*1024){
      const bytes=new Uint8Array(await file.arrayBuffer());
      let same=false;
      for(const prev of alike){
        const other=new Uint8Array(await prev.arrayBuffer());
        if(bytes.every((byte,i)=>byte===other[i])){same=true;break;}
      }
      if(same){messages.push(file.name+' is already selected.');continue;}
    }
    if(next.length===limit){messages.push('Choose up to '+limit+' files at a time.');break;}
    next.push(file);
  }
  return {files:next,message:[...new Set(messages)].join(' ')};
}

export function destinations(entries,parts,classes,units,context){
  const groups=[];
  return entries.map(entry=>{
    const proposals=parts.filter(p=>p.entry===entry).map(p=>p.proposal);
    const first=proposals[0]||{};
    const fixed=classes.find(c=>c.id===context.classId);
    const suggested=classes.find(c=>tidy(c.name)===tidy(first.subject));
    const subject=fixed?.name||context.newClass||suggested?.name||first.subject||'';
    const targets=new Set(proposals.flatMap(p=>p.items.map(i=>tidy(i.target))).filter(Boolean));
    const unit=context.unitName||first.unit||'';
    const matching=units.find(u=>u.class_id===(fixed||suggested)?.id&&topicKey(u.name)&&topicKey(u.name)===topicKey(unit));
    const found=groups.find(g=>tidy(g.subject)===tidy(subject)&&(
      topicKey(g.unit)===topicKey(unit)||(!context.unitName&&!matching&&parentTopic(g.unit,unit))||
      // Two independently shared learning targets support joining differently titled notes.
      (!context.unitName&&!matching&&unit&&[...targets].filter(t=>g.targets.has(t)).length>=2)
    ));
    const result={subject,unit:context.unitName||matching?.name||found?.unit||unit,targets};
    groups.push(result);return result;
  });
}

// Align only equivalent records. Both source jobs still reach the canonical approval
// API, which links both excerpts to the same card and preserves its review schedule.
export function sharedQuestions(parts){
  const seen=new Map(),concepts=new Map();let total=0;
  for(const part of parts){
    for(const item of part.items){
      const scope=JSON.stringify([tidy(part.subject),tidy(part.unit),tidy(item.answer)]);
      const key=JSON.stringify([scope,tidy(item.term).replace(/\?$/,'')]);
      const origin=item.original;
      const concept=origin&&origin.term===item.term&&origin.answer===item.answer&&origin.kind==='vocabulary'
        ?JSON.stringify([scope,tidy(origin.target),tidy(origin.evidence)]):null;
      const previous=seen.get(key)||(concept&&concepts.get(concept));
      if(previous){item.term=previous.term;item.answer=previous.answer;}
      else total++;
      seen.set(key,item);if(concept)concepts.set(concept,item);
    }
  }
  return total;
}
