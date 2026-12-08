import {DOMParser} from '@xmldom/xmldom';
import {strFromU8} from 'fflate';

const drawing='http://schemas.openxmlformats.org/drawingml/2006/main';
const chart='http://schemas.openxmlformats.org/drawingml/2006/chart';
const slide='http://schemas.openxmlformats.org/presentationml/2006/main';
const ref='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const pkg='http://schemas.openxmlformats.org/package/2006/relationships';
const all=(node,ns,name)=>Array.from(node?.getElementsByTagNameNS(ns,name)||[]);
const direct=(node,ns,name)=>Array.from(node?.childNodes||[]).filter(n=>n.namespaceURI===ns&&n.localName===name);
const first=(node,ns,name)=>direct(node,ns,name)[0];
const short=s=>s?.trim().replace(/\s+/gu,' ')||'';
function parse(xml){
  if(!xml||xml.length>1500000||/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('Unsupported visual markup');
  return new DOMParser({onError(){throw Error('Incomplete visual markup');}}).parseFromString(xml,'application/xml');
}
function label(node){
  return all(node,drawing,'p').map(p=>short(all(p,drawing,'t').map(t=>t.textContent).join(''))).filter(Boolean).join(' ');
}
function cacheValues(parent,numeric){
  if(!parent)return null;
  const cache=all(parent,chart,numeric?'numCache':'strCache')[0]||first(parent,chart,numeric?'numLit':'strLit');
  const count=Number(first(cache,chart,'ptCount')?.getAttribute('val'));
  const points=direct(cache,chart,'pt');
  if(!Number.isInteger(count)||count<2||count>32||points.length!==count)return null;
  const values=new Map();
  for(const point of points){
    const key=point.getAttribute('idx'),value=first(point,chart,'v')?.textContent.trim();
    if(!/^\d+$/.test(key)||Number(key)>=count||values.has(Number(key))||!value||value.length>100||/[\r\n|]/.test(value))return null;
    if(numeric&&(!/^-?\d+(?:\.\d+)?$/.test(value)||!Number.isFinite(Number(value))))return null;
    values.set(Number(key),value);
  }
  // A cached fraction may represent a percentage, currency or date. Avoid changing its meaning.
  const format=first(cache,chart,'formatCode')?.textContent;
  if(numeric&&format&&!/^(?:General|0(?:\.0+)?|#,##0(?:\.0+)?)$/i.test(format))return null;
  return Array.from({length:count},(_,i)=>values.get(i));
}
function chartText(xml){
  const doc=parse(xml),plots=all(doc,chart,'plotArea');
  if(plots.length!==1)return '';
  const types=Array.from(plots[0].childNodes).filter(n=>n.nodeType===1&&/Chart$/.test(n.localName));
  if(types.length!==1||types[0].namespaceURI!==chart||!['barChart','lineChart'].includes(types[0].localName))return '';
  if(['dispUnits','logBase','extLst','dTable','trendline','errBars','dateAx','manualLayout'].some(n=>all(doc,chart,n).length))return '';
  if(all(doc,chart,'numFmt').some(n=>! /^(?:General|0(?:\.0+)?|#,##0(?:\.0+)?)$/i.test(n.getAttribute('formatCode')||'')))return '';
  if(!['standard','clustered',null].includes(first(types[0],chart,'grouping')?.getAttribute('val')??null))return '';
  const series=direct(types[0],chart,'ser');
  if(series.length!==1)return '';
  const categories=cacheValues(first(series[0],chart,'cat'),false);
  const values=cacheValues(first(series[0],chart,'val'),true);
  if(!categories||!values||categories.length!==values.length||new Set(categories).size!==categories.length)return '';
  const title=label(first(all(doc,chart,'chart')[0],chart,'title'));
  const x=label(first(all(plots[0],chart,'catAx')[0],chart,'title'))||'Category';
  const y=label(first(all(plots[0],chart,'valAx')[0],chart,'title'));
  const seriesName=short(all(first(series[0],chart,'tx'),chart,'v')[0]?.textContent);
  const measure=y||seriesName;
  if(!measure||[title,x,measure,seriesName].some(s=>s.length>120||s.includes('|')))return '';
  const rows=categories.map((name,i)=>name+' | '+values[i]);
  const type=types[0].localName==='lineChart'?'Line graph':'Bar chart';
  return [type+': '+(title||measure),seriesName&&seriesName!==measure?'Series: '+seriesName:'',x+' | '+measure,...rows].filter(Boolean).join('\n');
}
function arrows(doc){
  const shapes=new Map(),texts=[],issues=[];
  for(const shape of all(doc,slide,'sp')){
    const props=first(first(shape,slide,'nvSpPr'),slide,'cNvPr');
    const id=props?.getAttribute('id'),text=label(first(shape,slide,'txBody'));
    if(id)shapes.set(id,!shapes.has(id)&&!['1','true'].includes(props.getAttribute('hidden'))&&text.length<=100?text:'');
  }
  for(const edge of all(doc,slide,'cxnSp')){
    const props=first(edge,slide,'nvCxnSpPr'),connection=first(props,slide,'cNvCxnSpPr');
    const from=shapes.get(first(connection,drawing,'stCxn')?.getAttribute('id')),to=shapes.get(first(connection,drawing,'endCxn')?.getAttribute('id'));
    const line=first(first(edge,slide,'spPr'),drawing,'ln');
    const tip=tag=>first(line,drawing,tag)?.getAttribute('type')||'none';
    const head=tip('headEnd'),tail=tip('tailEnd'),arrow=['triangle','stealth','arrow'];
    if(['1','true'].includes(first(props,slide,'cNvPr')?.getAttribute('hidden')))continue;
    if(from&&to&&from!==to&&!all(line,drawing,'noFill').length){
      if(head==='none'&&arrow.includes(tail)){texts.push(from+' → '+to);continue;}
      if(tail==='none'&&arrow.includes(head)){texts.push(to+' → '+from);continue;}
    }
    issues.push('a connector with unclear labels or direction');
  }
  return {texts,issues};
}
export function officeVisuals(name,xml,files){
  const texts=[],issues=[],insideSlides=name.startsWith('ppt/');
  const hasChart=/<(?:[\w.-]+:)?chart\b/.test(xml);
  const hasConnectors=insideSlides&&/<(?:[\w.-]+:)?cxnSp\b/.test(xml);
  if(!hasChart&&!hasConnectors)return {texts,issues,charts:0};
  try{
    const doc=parse(xml);
    const charts=all(doc,chart,'chart');
    if(hasConnectors){const edges=arrows(doc);if(edges.texts.length)texts.push('Directed connections\n'+edges.texts.join('\n'));issues.push(...edges.issues);}
    if(charts.length){
      const dir=name.slice(0,name.lastIndexOf('/')+1),rels=files[dir+'_rels/'+name.slice(dir.length)+'.rels'];
      const links=rels?all(parse(strFromU8(rels)),pkg,'Relationship'):[];
      for(const object of charts){
        const id=object.getAttributeNS(ref,'id'),link=links.filter(r=>r.getAttribute('Id')===id);
        const target=link[0]?.getAttribute('Target')||'';
        const expected=insideSlides?/^\.\.\/charts\/(chart\d+\.xml)$/:/^charts\/(chart\d+\.xml)$/;
        const part=expected.exec(target)?.[1];
        const chartFile=part&&files[(insideSlides?'ppt':'word')+'/charts/'+part];
        const text=link.length===1&&link[0].getAttribute('Type')===ref+'/chart'&&!link[0].hasAttribute('TargetMode')&&chartFile?chartText(strFromU8(chartFile)):'';
        if(text)texts.push(text);else issues.push('a chart without a supported labelled data series');
      }
    }
    return {texts,issues,charts:charts.length};
  }catch{return {texts:[],issues:['a chart or diagram that could not be read reliably'],charts:0};}
}
