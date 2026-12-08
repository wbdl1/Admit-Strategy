const size=v=>new TextEncoder().encode(JSON.stringify(v)).length;
export const maxParts=8;
export function personalText(text){
 return /[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b(?:student\s*(?:id|name)|name|date of birth|guardian contact|coach notes?|home address|phone)\s*[:#]\s*\S|\bsk-(?:proj-)?[a-z0-9_-]{16,}|\+974[\s-]*\d{4}[\s-]*\d{4}/i.test(text);
}
// Every nonblank character is assigned to a request. Never slice off a tail.
export function splitImport(sections){
 const batches=[];let batch=[];
 for(const section of sections){
  let rest=section.text.trim(),part=0;
  while(rest){
   let end=Math.min(12000,rest.length);
   while(size(rest.slice(0,end))>15000)end=Math.floor(end*.8);
   if(end<rest.length){
    const space=rest.lastIndexOf(' ',end);if(space>end*.7)end=space;
    if(/[\uD800-\uDBFF]/.test(rest[end-1]))end--;
   }
   const entry={locator:section.locator.slice(0,98)+(part?' · continued '+(part+1):''),text:rest.slice(0,end).trim()};
   if(batch.length===24||size([...batch,entry])>17500){batches.push(batch);batch=[];}
   batch.push(entry);rest=rest.slice(end).trimStart();part++;
  }
 }
 if(batch.length)batches.push(batch);return batches;
}
export function importCoverage(extraction){
 const raw=extraction.photo?[{locator:'Photo',text:extraction.text||''}]:(extraction.aiSections||extraction.sections);
 const sections=raw.map(({locator,text})=>({locator,text:text.trim()})),issues=[];
 const blank=sections.filter(s=>!s.text).map(s=>s.locator);
 if(!sections.length)issues.push('This file has no readable sections. Choose another file or add checked notes.');
 if(sections.length&&!blank.length&&sections.map(s=>s.text).join(' ').length<12)issues.push('Add more checked text to prepare useful practice.');
 if(blank.length)issues.push('No readable text in '+blank.join(', ')+'.');
 if(extraction.photo)issues.push('Check the printed text from this photo. Diagram positions and handwriting need your review.');
 if(extraction.visualSections?.length)issues.push('Images or drawings in '+extraction.visualSections.join(', ')+'. Only their readable text can be prepared.');
 if(extraction.omittedParts?.length)issues.push('Additional document content was not read: '+extraction.omittedParts.join(', ')+'.');
 if(sections.some(s=>s.text.includes('\uFFFD')))issues.push('Some characters could not be read reliably.');
 return {sections,issues};
}
