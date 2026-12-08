// Keep private record identifiers in this tab while authentication is in progress.
const key='admit-desk-return';
const uuid='[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}';
const route=new RegExp('^#(?:today|classes|assessments|materials|study(?:/(?:quiz|learn|flash|recall|models)(?:/'+uuid+')?)?|teach(?:/'+uuid+')?|weak|boxes(?:/[1-5])?|class/'+uuid+'(?:/'+uuid+')?|(?:assessment|practice)/'+uuid+')$','i');

export function rememberDeskRoute(hash){
  try{
    if(route.test(hash))sessionStorage.setItem(key,hash);
    else sessionStorage.removeItem(key);
  }catch{}
}
export function takeDeskDestination(){
  let hash='';
  try{hash=sessionStorage.getItem(key)||'';sessionStorage.removeItem(key);}catch{}
  return 'desk.html'+(route.test(hash)?hash:'');
}
export function accountIntent(href,pack){
  const params=new URL(href).searchParams;
  if(params.get('classic')==='1'||params.get('book')==='1'||params.has('diagnosis')||pack)return 'classic';
  if(params.get('account')==='1')return 'account';
  return 'desk';
}
