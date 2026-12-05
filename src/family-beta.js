import {createClient} from '@supabase/supabase-js';
import {boundedFetch} from './network.js';
import {esc} from '../preview/ui.js';

const notice='qa-family-text-2026-12-04';
const target=document.querySelector('#family-choices'),check=document.querySelector('#check-family');
let client,version=0;
function clear(){++version;target.replaceChildren();check.disabled=false;}
function renderChoices(rows){
  if(!rows.length){target.textContent='There is no family invitation for this account.';return;}
  target.innerHTML=rows.map(r=>{
    const guardian=r.cohort==='qa_13_17_guardian';
    const permitted=r.may_consent&&r.notice===notice;
    const choice=permitted&&!r.granted?'<label><input type="checkbox" required> '+(guardian?'I am the parent or legal guardian for this family reference and give permission for my child to use the text AI features described above.':'I am the adult student for this reference and agree to the text AI features described above.')+'</label><button class="button primary">Save my choice</button>':'';
    return '<form class="family-choice" data-id="'+esc(r.id)+'"><strong>Family reference '+esc(r.reference)+'</strong><p>'+(r.granted?'Permission recorded.':permitted?'Review the notice above before choosing.':'This invitation is closed.')+'</p>'+choice+(r.can_withdraw?'<button type="button" data-withdraw class="button secondary">Withdraw permission</button>':'')+'</form>';
  }).join('');
}
async function load(){
  const ongoing=++version;check.disabled=true;target.textContent='Checking your invitation…';
  try{
    if(!client){
      const c=window.ADMIT_CONFIG;
      if(c?.backend!=='supabase')throw Error();
      client=createClient(c.supabaseUrl,c.publishableKey,{global:{fetch:boundedFetch()}});
      client.auth.onAuthStateChange((event,session)=>{
        if(event==='SIGNED_OUT'||(client.actor&&client.actor!==session?.user?.id))clear();
        client.actor=session?.user?.id;
      });
    }
    const {data:{user}}=await client.auth.getUser();
    if(ongoing!==version)return;
    if(!user){target.innerHTML='Sign in with the account associated with your invitation, then return here. <a href="portal.html?account=1">Open account</a>';return;}
    const {data,error}=await client.rpc('family_ai_choices');
    if(error)throw Error();
    if(ongoing===version)renderChoices(data);
  }catch{if(ongoing===version)target.textContent='Your invitation could not be checked. Try again.';}
  finally{if(ongoing===version)check.disabled=false;}
}
async function choose(form,consent){
  if(form.dataset.busy)return;
  form.dataset.busy='1';const epoch=version;
  const controls=form.querySelectorAll('input,button');controls.forEach(c=>c.disabled=true);
  try{
    const {error}=await client.rpc('set_family_ai_choice',{p_invitation:form.dataset.id,p_notice:notice,p_consent:consent});
    if(error)throw Error();
    if(epoch===version)await load();
  }catch{
    if(epoch===version){form.querySelector('p').textContent='We could not confirm the change. Check your invitation again.';controls.forEach(c=>c.disabled=false);}
  }finally{delete form.dataset.busy;}
}
check.addEventListener('click',load);
target.addEventListener('submit',e=>{e.preventDefault();if(e.target.matches('.family-choice'))choose(e.target,true);});
target.addEventListener('click',e=>{if(e.target.closest('[data-withdraw]'))choose(e.target.closest('form'),false);});
window.addEventListener('pagehide',clear);
