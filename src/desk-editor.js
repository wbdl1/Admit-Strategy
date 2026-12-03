import {btn,esc,icon} from '../preview/ui.js';
import {materialTitle} from './material-picker.js';

const labels={classes:'class',study_units:'unit',assessments:'assessment',review_cards:'term',study_materials:'material'};
const field=(name,label,value,max=160,type='text')=>`<label>${label}<input required name="${name}" type="${type}" maxlength="${max}" value="${esc(value??'')}"></label>`;
const select=(name,label,options,value)=>`<label>${label}<select required name="${name}">${options.map(([key,text])=>`<option value="${esc(key)}"${key===value?' selected':''}>${esc(text)}</option>`).join('')}</select></label>`;
export function showEditor({dialog,store,table,row,course,unit,classes,onSaved}){
  if(!store.canEdit||!Object.hasOwn(labels,table))return;
  let job=null,busy=false,archiving=false;
  const label=labels[table],heading=(row?'Edit ':'Add ')+label;
  let fields='';
  if(table==='classes'||table==='study_units')fields=field('name',table==='classes'?'Class name':'Unit name',row?.name,table==='classes'?80:160);
  if(table==='assessments'){
    if(!row&&!course)fields+=select('class_id','Class',classes.map(c=>[c.id,c.name]));
    fields+=field('name','Assessment name',row?.name)+field('due_date','Date',row?.due_date,10,'date')+
      select('kind','Type',['summative','formative','test','quiz','exam','project','deadline','assignment','presentation','other'].map(k=>[k,k[0].toUpperCase()+k.slice(1)]),row?.kind||'summative');
  }
  if(table==='review_cards')fields=field('term','Term or question',row?.term)+`<label>Answer<textarea required name="answer" maxlength="2000" rows="3">${esc(row?.answer||'')}</textarea></label>`;
  if(table==='study_materials'){
    fields=field('title','Material title',row?materialTitle(row.title):'');
    if(!row?.file_id)fields+=field('external_url','Secure link',row?.external_url,2000,'url');
  }
  dialog.innerHTML=`<form class="desk-form"><div class="section-line"><h2>${heading}</h2><button type="button" class="icon-button" data-close aria-label="Close">${icon('close')}</button></div><fieldset>${fields}</fieldset><p role="status"></p><div class="actions"><button class="button primary" type="submit">${row?'Save changes':'Save '+label}</button>${row?btn('archive','Archive','link') : ''}</div></form>`;
  const form=dialog.querySelector('form'),fieldset=form.querySelector('fieldset'),status=form.querySelector('[role=status]'),submit=form.querySelector('[type=submit]'),archive=form.querySelector('[data-do=archive]');
  const dismiss=()=>{if(!busy)dialog.close();};
  dialog.querySelector('[data-close]').onclick=dismiss;
  dialog.oncancel=e=>{if(busy)e.preventDefault();};
  if(archive)archive.onclick=()=>{
    if(busy||job)return;
    archiving=true;fieldset.disabled=true;fieldset.hidden=true;archive.hidden=true;submit.textContent='Confirm archive';
    status.textContent=table==='study_units'?'Archive this unit and its study items? Review history is kept.':'Remove this '+label+' from your active workspace?';
  };
  form.onsubmit=async e=>{
    e.preventDefault();if(busy||!store.active())return;
    if(!job){
      const values=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]));
      if(!archiving&&Object.values(values).some(v=>!v)){status.textContent='Complete each field before saving.';return;}
      if(values.external_url&&!/^https:\/\//i.test(values.external_url)){status.textContent='Use a link starting with https://.';return;}
      if(!row&&course&&table!=='classes')values.class_id=course.id;
      if(!row&&unit&&table==='review_cards')values.unit_id=unit.id;
      job=store.mutation(table,row,values,{archive:archiving});
    }
    busy=true;fieldset.disabled=true;submit.disabled=true;if(archive)archive.disabled=true;
    status.textContent='Saving…';
    try{
      const result=await store.save(job);
      if(!store.active())return;
      dialog.close();onSaved(result,archiving);
    }catch(error){
      if(!store.active())return;
      status.textContent=error.message;
      if(error.code==='P0409'){
        submit.hidden=true;fieldset.disabled=true;status.textContent+=' Close and reopen to review the latest version.';
        store.invalidate(table);
        dialog.addEventListener('close',()=>onSaved(null,false),{once:true});
      }else if(error.rejected){job=null;fieldset.disabled=archiving;if(archive)archive.disabled=archiving;}
      else{submit.textContent='Retry save';}
    }finally{busy=false;submit.disabled=false;}
  };
  dialog.showModal();
}
