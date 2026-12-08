// Shared with the Desk so the import review and study screen use the same rules.
const referent=/\b(?:(?:this|that|these|those|the (?:following|above|accompanying|given)|shown)\s+(?:set of )?(?:data(?:set)?|results?|numbers?|values?|measurements?|passage|text|experiment|scenario|case|sentence|statement|example|equation|expression|system|problem|choices?|options?|figure|chart|graph|diagram|map|table|image|model|picture|illustration)|(?:graph|diagram|table|figure|picture|image|map|passage|text|data|results|sentence|choices|options)\s+(?:above|below|shown|provided|pictured|given|on the (?:left|right))|(?:according to|using|based on|from|shown (?:on|in)|refer to|look at|consult|study)\s+the\s+(?:data(?:set)?|table|graph|map|diagram|picture|figure|passage|results|model)|(?:in|on)\s+(?:the|this)\s+(?:picture|map|figure|graph|diagram|image)|the (?:diagram|image|figure|picture|chart|passage|graph|dataset|data)\b|(?:label|point|region) [A-Z0-9] (?:in|on|represent|show)|(?:según|segun) (?:el gráfico|la tabla|el mapa|el texto)|which of the following|(?:the|this)\s+(?:underlined|highlighted|shaded|labelled|labeled)\s+(?:area|point|region|word|part)|(?:figure|table|diagram)\s+\d+)\b/i;
const numberList=/[-+]?\d+(?:\.\d+)?(?:\s*[,;]\s*[-+]?\d+(?:\.\d+)?){2,}/;
export function missingContext(question,answer=''){
  const text=String(question||'').trim();
  if(!text)return true;
  if(/^what (?:can|could|does|did|would) (?:a|one|the) (?:single |brief |first )?(?:visit|observation|result|experiment|measurement|study) (?:not )?(?:show|prove|establish|demonstrate|tell us|suggest|indicate)[?.!]*$/i.test(text))return true;
  // Display choice also depends on the analytical goal. A list alone cannot settle it.
  if(/dot\s*plot/i.test(text)&&/histogram/i.test(text)&&/best|better|should|would|choose/i.test(text)){
    const individual=/individual (?:values|observations|measurements)|each original value/i.test(text);
    const grouped=/frequenc(?:y|ies) (?:across|in|by) (?:equal )?(?:intervals|bins)|counts (?:per|by) interval/i.test(text);
    if(individual===grouped)return true;
  }
  if(/\b(?:find|solve for|determine|what is)\s+(?:the value of\s+)?[xy]\s*[?.!:]?$/i.test(text)&&!/[=<>]/.test(text))return true;
  if(/^(?:what|why|how) (?:is|does|did|would|was) (?:this|that|it)\b/i.test(text))return true;
  const observations=/\b(?:measur(?:e|ed|ements?)|record(?:ed|ings?)?|observ(?:e|ed|ations?)|at the same|(?:inner|outer)[ -]bank|sampling site|trial)\b/i;
  const quantities=/\b(?:speed|velocity|readings?|measurements?|temperature|depth|height|volume|discharge)\b/i;
  if(!/\d/.test(text)&&observations.test(text)&&quantities.test(text)&&
     (/\b(?:what|which) (?:was|were)\b/i.test(text)||/^\s*[-+−]?\d/.test(answer)))return true;
  if(!referent.test(text))return false;
  // Only allow a textual data reference when the stem supplies the values itself.
  return !numberList.test(text)||!/\b(?:data(?:set)?|numbers?|values?|measurements?)\b/i.test(text)||/graph|figure|diagram|map|passage|image|table|following (?:options|choices)|which of the following/i.test(text);
}

const units='minutes|seconds|hours|metres|meters|centimetres|centimeters|kilometres|kilometers|grams|kilograms|points|mm|cm|km|kg|m|g|°C';
const equation=/^(-?\d{0,2})x\s*([+−-])\s*(\d{1,3})\s*=\s*(-?\d{1,4})$/i;
function linear(text){
  const e=equation.exec(text.trim());if(!e)return null;
  const a=e[1]==='-'?-1:Number(e[1]||1),b=Number(e[3])*(e[2]==='+'?1:-1),c=Number(e[4]);
  if(!a||!b||(c-b)%a)return null;
  return {a,b,c,x:(c-b)/a};
}
const listText='-?\\d{1,4}(?:\\.\\d{1,2})?(?:\\s*[,;]\\s*-?\\d{1,4}(?:\\.\\d{1,2})?){2,15}';
const dataLine=new RegExp('^(?:data(?:set)?|measurements|observations|values|times|scores|temperatures)(?:\\s*\\(('+units+')\\))?\\s*:\\s*('+listText+')\\s*\\.?$','i');
const medianPrompt=new RegExp('^What is the median of ('+listText+')\\?(?: Give the answer in ('+units+')\\.)?$','i');
const freqHeader=/^([\w ()°/-]{1,28})\s*\|\s*(?:frequency|count)$/i;
const countRow=/^([\w .°-]{1,20}?)\s*\|\s*(\d{1,4})$/;
const coord='\\(\\s*(-?\\d{1,2})\\s*,\\s*(-?\\d{1,2})\\s*\\)';
const pointsLine=new RegExp('^(?:points|coordinates)\\s*:\\s*'+coord+'\\s*(?:and|;)\\s*'+coord+'\\.?$','i');
const slopePrompt=new RegExp('^A line passes through '+coord+' and '+coord+'\\. What is its slope\\?$');
const showEq=(a,b,c)=>(a===1?'':a===-1?'-':a)+'x '+(b<0?'−':'+')+' '+Math.abs(b)+' = '+c;
// Canonical prompts carry the readings or arrows so they also work in text-only study modes.
const chartStem=/^(Line graph|Bar chart): ([^|;=]+?) \| ([^|;=]+?) — (.+)\. Which label has the highest reading\?$/u;
const flowStem=/^Flow: (.+)\. What comes immediately after (.+)\?$/u;
const validLabel=s=>s.length<=50&&/^[\p{L}\p{N}][\p{L}\p{N} .,:/%()°³²–−_-]*$/u.test(s);
function chartReadings(rows,separator){
  const points=[];
  for(const row of rows){
    const parts=row.split(separator);
    if(parts.length!==2||!validLabel(parts[0])||! /^-?\d{1,8}(?:\.\d{1,6})?$/.test(parts[1]))return null;
    points.push([parts[0],Number(parts[1])]);
  }
  if(points.length<2||new Set(points.map(p=>p[0].toLowerCase())).size!==points.length)return null;
  return points;
}
export function visualExercise(term){
  const chart=chartStem.exec(term);
  if(chart){
    const [,type,x,y,rows]=chart,points=chartReadings(rows.split('; '),'=');
    if(!validLabel(x)||!validLabel(y)||!points||points.length>8)return null;
    const peak=Math.max(...points.map(p=>p[1])),matches=points.filter(p=>p[1]===peak);
    if(matches.length!==1)return null;
    return {type,x,y,points,question:'Which label has the highest reading?',answer:matches[0][0],alternatives:[],
      steps:'Compare the '+y+' readings. The highest is '+peak+', at '+matches[0][0]+'.'};
  }
  const flow=flowStem.exec(term);
  if(!flow)return null;
  const labels=flow[1].split(' → '),i=labels.indexOf(flow[2]);
  if(labels.length<2||labels.length>8||labels.some(s=>!validLabel(s))||new Set(labels).size!==labels.length||i<0||i+1>=labels.length)return null;
  return {type:'Flow',labels,question:'What comes immediately after '+labels[i]+'?',answer:labels[i+1],alternatives:[],
    steps:'Follow the outgoing arrow from '+labels[i]+'. Its arrowhead points to '+labels[i+1]+'.'};
}
function visualSource(text){
  const lines=text.split('\n');
  if(/^(Line graph|Bar chart): /.test(lines[0])){
    const type=lines[0].split(':')[0],start=lines[1]?.startsWith('Series: ')?2:1;
    const axes=lines[start]?.split(' | '),rows=lines.slice(start+1);
    if(axes?.length!==2||!axes.every(validLabel)||!chartReadings(rows,' | '))return null;
    return {term:type+': '+axes.join(' | ')+' — '+rows.map(r=>r.replace(' | ','=')).join('; ')+'. Which label has the highest reading?',target:'Interpret a labelled '+type.toLowerCase()};
  }
  if(lines[0]!=='Directed connections'||lines.length<2||lines.length>8)return null;
  const next=new Map(),incoming=new Set();
  for(const row of lines.slice(1)){
    const edge=row.split(' → ');
    if(edge.length!==2||!edge.every(validLabel)||next.has(edge[0])||incoming.has(edge[1]))return null;
    next.set(edge[0],edge[1]);incoming.add(edge[1]);
  }
  const starts=[...next.keys()].filter(s=>!incoming.has(s));
  if(starts.length!==1)return null;
  const labels=[starts[0]];
  while(next.has(labels.at(-1))&&labels.length<=next.size)labels.push(next.get(labels.at(-1)));
  if(labels.length!==next.size+1||new Set(labels).size!==labels.length)return null;
  return {term:'Flow: '+labels.join(' → ')+'. What comes immediately after '+labels.at(-2)+'?',target:'Trace a directed relationship'};
}

export function workedMath(prompt){
  const visual=visualExercise(prompt);if(visual)return visual;
  const eq=prompt.match(/^Solve for x:\s*(.+?)\.?$/i);
  if(eq){const v=linear(eq[1]);if(!v)return null;
    const {a,b,c,x}=v;
    return {answer:String(x),alternatives:['x = '+x,x+'.0','x='+x],steps:(b<0?'Add ':'Subtract ')+Math.abs(b)+(b<0?' to':' from')+' both sides to get '+a+'x = '+(c-b)+'. Divide both sides by '+a+' to get x = '+x+'. Check by substitution: '+a+' × ('+x+') '+(b<0?'−':'+')+' '+Math.abs(b)+' = '+c+'.'};
  }
  const coords=slopePrompt.exec(prompt);
  if(coords){
    const [x1,y1,x2,y2]=coords.slice(1).map(Number),dx=x2-x1,dy=y2-y1;if(!dx)return null;
    const gcd=(a,b)=>b?gcd(b,a%b):Math.abs(a);
    const divisor=gcd(Math.abs(dy),Math.abs(dx)),n=dy/divisor*Math.sign(dx),d=Math.abs(dx)/divisor;
    const answer=d===1?String(n):n+'/'+d,decimal=String(n/d);
    const alternatives=d===1?[answer+'.0']:[(2*n)+'/'+(2*d),...(decimal.length<10?[decimal]:[])];
    return {answer,alternatives,points:[[x1,y1],[x2,y2]],steps:'Subtract the y-coordinates in the same order as the x-coordinates. Rise = '+y2+' − ('+y1+') = '+dy+'. Run = '+x2+' − ('+x1+') = '+dx+'. Slope = rise ÷ run = '+answer+'.'};
  }
  const m=medianPrompt.exec(prompt);
  if(m){const values=m[1].split(/[,;]/).map(Number).sort((a,b)=>a-b),mid=Math.floor(values.length/2);
    const v=values.length%2?values[mid]:Number(((values[mid-1]+values[mid])/2).toFixed(3)),answer=String(v),unit=m[2]||'';
    const alternatives=unit?[answer+' '+unit,answer+' '+unit.replace(/s$/,'' )]:[Number.isInteger(v)?answer+'.0':answer+'0'];
    return {answer,alternatives:[...new Set(alternatives)],steps:'Order the values: '+values.join(', ')+'. '+(values.length%2?'The middle value is '+answer:'Average the two middle values: ('+values[mid-1]+' + '+values[mid]+') ÷ 2 = '+answer)+(unit?' '+unit:'')+'.'};
  }
  const freq=/^Frequency counts \(([^)]+)\): (.+)\. Which category occurs most often\?$/.exec(prompt);
  if(freq){
    const pairs=freq[2].split('; ').map(row=>/^([\w .°-]{1,20}) = (\d{1,4})$/.exec(row));
    if(pairs.length<2||pairs.some(p=>!p))return null;
    const ranks=pairs.map(p=>({label:p[1],n:Number(p[2])})).sort((a,b)=>b.n-a.n);
    if(ranks[0].n===ranks[1].n)return null;
    return {answer:ranks[0].label,alternatives:[],steps:'Compare the frequencies, keeping each count with its category. The highest count is '+ranks[0].n+', for '+ranks[0].label+'.'};
  }
  return null;
}
export function sourceMath(sections){
  const items=[],seen=new Set();
  const add=(term,section,evidence,target)=>{
    if(term.length>160||evidence.length>1000||seen.has(term)||items.length>=4)return;
    const solution=workedMath(term);if(!solution)return;
    seen.add(term);items.push({kind:'application',target,term,answer:solution.answer,alternatives:solution.alternatives,distractors:[],section,evidence,basis:'new_practice'});
  };
  for(const [section,s] of sections.entries()){
    const visual=visualSource(s.text);
    if(visual)add(visual.term,section,s.text,visual.target);
    // Paired readings in prose can supply a comparison even without a chart.
    const paired=/\b(?:the )?([\p{L}]+(?:[ -][\p{L}]+){0,2}) reading was (\d+(?:\.\d+)?) (m\/s|cm|mm|kg|°C|mL),? and (?:the )?([\p{L}]+(?:[ -][\p{L}]+){0,2}) reading was (\d+(?:\.\d+)?) (m\/s|cm|mm|kg|°C|mL)(?=[.,;\s]|$)/giu;
    for(const match of s.text.matchAll(paired)){
      const [,left,a,unit,right,b,other]=match;
      if(unit!==other||left.toLowerCase()===right.toLowerCase())continue;
      add('Bar chart: Location | Reading ('+unit+') — '+left+'='+a+'; '+right+'='+b+'. Which label has the highest reading?',section,match[0],'Compare two field measurements');
    }
    const lines=s.text.split(/\r?\n/);
    for(const [i,raw] of lines.entries()){
      const line=raw.trim(),l=linear(line.replace(/^(?:\d{1,2}[.)]\s+|(?:solve(?: for x)?|equation):\s*)/i,'').replace(/[.?]$/,''));
      if(l){
        add('Solve for x: '+showEq(l.a,l.b,l.c),section,line,'Solve a two-step linear equation');
        if(Math.abs(l.c+l.a)<=9999)add('Solve for x: '+showEq(l.a,l.b,l.c+l.a),section,line,'Apply inverse operations to a related equation');
      }
      const points=pointsLine.exec(line);
      if(points){const [x1,y1,x2,y2]=points.slice(1).map(Number);add('A line passes through ('+x1+', '+y1+') and ('+x2+', '+y2+'). What is its slope?',section,line,'Interpret the slope of a line');}
      const d=dataLine.exec(line);
      if(d)add('What is the median of '+d[2]+'?'+(d[1]?' Give the answer in '+d[1]+'.':''),section,line,'Interpret a numerical distribution');
      const h=freqHeader.exec(line);
      if(h){const rows=[];let j=i+1;while(j<lines.length&&countRow.test(lines[j].trim()))rows.push(countRow.exec(lines[j++].trim()));
        if(rows.length>=2&&rows.length<=6&&new Set(rows.map(r=>r[1].trim().toLowerCase())).size===rows.length){
          add('Frequency counts ('+h[1].trim()+'): '+rows.map(r=>r[1].trim()+' = '+r[2]).join('; ')+'. Which category occurs most often?',section,lines.slice(i,j).join('\n'),'Read a frequency table');
        }
      }
    }
    if(items.length>=4)break;
  }
  return items;
}

export function mathResponse(expected,alternatives,response){
  if(typeof response!=='string'||response.length>70||!alternatives?.length)return null;
  const number=/^([+-]?\d{1,8}(?:\.\d{1,6})?)(?:\s*\/\s*([+-]?\d{1,8}))?$/;
  if(!number.test(expected)||!alternatives.some(a=>/^(?:x\s*=\s*[-+0-9]|[-+]?\d+\.\d+$|[-+]?\d+\/\d+$|[-+]?[\d.]+ [\p{L}°]+$)/u.test(a)))return null;
  let text=response.trim().toLowerCase().replaceAll('−','-');
  if(/^x\s*=/.test(text)){
    if(!alternatives.some(a=>/^x\s*=/.test(a)))return null;
    text=text.replace(/^x\s*=\s*/,'');
  }
  const unit=text.match(/ ([\p{L}°]+)$/u)?.[1];
  if(unit){if(!alternatives.some(a=>a.toLowerCase().endsWith(' '+unit)))return null;text=text.slice(0,-unit.length-1);}
  const value=number.exec(text);if(!value)return null;
  function rational(match){
    const digits=(match[1].split('.')[1]||'').length;
    return [BigInt(match[1].replace('.','')),10n**BigInt(digits)*BigInt(match[2]||1)];
  }
  const [a,b]=rational(number.exec(expected)),[c,d]=rational(value);return b!==0n&&d!==0n&&a*d===b*c;
}
