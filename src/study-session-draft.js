// Restrict tab recovery to the authenticated actor, workspace and active session.
const namespace='admit-study-tab:v2:';

export function clearOtherStudyDrafts(actor,storage){
 try{
  const tab=storage||sessionStorage;
  for(let i=tab.length-1;i>=0;i--){
   const key=tab.key(i);
   if(key?.startsWith(namespace)&&(!actor||!key.startsWith(namespace+actor+':')))tab.removeItem(key);
  }
 }catch{/* Browsers can disable tab storage. */}
}

function fields(state){
 const {session,items,cards,prompts=[]}=state;
 const entries=[];
 for(const item of items){
  if(item.answered_at||item.skipped_at)continue;
  const card=cards.find(c=>c.id===item.review_card_id);
  if(card&&session.method==='feynman')entries.push({key:'lesson-'+item.id,name:'turn',version:card.row_version,limit:2000});
  if(card)entries.push({key:'response-'+item.id,name:'response',version:card.row_version,limit:4000});
 }
 if(!session.reflection_revealed_at&&['feynman','blurting'].includes(session.method)){
  entries.push({key:'reflection-'+session.id,name:'reflection',version:session.row_version,limit:30000});
  for(const q of prompts)if(!q.answered_at)entries.push({key:'teaching-response-'+q.id,name:'response',version:q.row_version,limit:4000,prompt:q.id});
 }
 return entries;
}

export class StudySessionDrafts{
 constructor(actor,student,storage){
  this.prefix=actor&&student?namespace+actor+':'+student+':':null;
  this.storage=storage;
 }
 access(fn){
  if(!this.prefix)return;
  try{return fn(this.storage||sessionStorage);}catch{/* Continue with memory and server saves. */}
 }
 write(s){
  const state=s.session;
  if(!state?.session)return;
  const key=this.prefix+state.session.id;
  this.access(tab=>{
   if(state.session.status!=='active'){tab.removeItem(key);return;}
   const entries={};
   for(const field of fields(state)){
    const draft=s.drafts.get(field.key);
    const value=draft?.[field.name];
    if(typeof value==='string'&&value.length&&value.length<=field.limit){
     entries[field.key]={value,version:field.version};
     if(field.prompt&&['knew','partly','missed'].includes(draft.rating))entries[field.key].rating=draft.rating;
    }
   }
   if(Object.keys(entries).length)tab.setItem(key,JSON.stringify({entries,prompt:s.questionId||null}));
   else tab.removeItem(key);
  });
 }
 restore(s){
  const state=s.session,key=this.prefix+state.session.id;
  this.access(tab=>{
   if(state.session.status!=='active'){tab.removeItem(key);return;}
   const saved=JSON.parse(tab.getItem(key));
   if(!saved?.entries)return;
   for(const field of fields(state)){
    const entry=saved.entries[field.key];
    if(typeof entry?.value!=='string'||entry.value.length>field.limit)continue;
    if(entry.version!==field.version){
     s.drafts.delete(field.key);
     s.recoveredText=entry.value;
     continue;
    }
    s.drafts.set(field.key,{[field.name]:entry.value,...(field.prompt?{rating:entry.rating||''}:{})});
    if(field.prompt&&saved.prompt===field.prompt){s.questionId=field.prompt;s.teachingStep='questions';}
   }
  });
 }
 remove(id){if(id)this.access(tab=>tab.removeItem(this.prefix+id));}
}
