export const MAX_SOURCE_BYTES = 20 * 1024 * 1024;

export function excerptSections(sections, start = 0) {
  const result = [];
  const bytes = new TextEncoder();
  for (const section of sections.slice(start, start + 24)) {
    const text = section.text.trim();
    if (!text) continue;
    let end = Math.min(text.length, 18000);
    let low = 0, high = end;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      const size = bytes.encode(JSON.stringify([...result, {locator:section.locator,text:text.slice(0,mid)}])).length;
      if (size <= 19500) low = mid;
      else high = mid - 1;
    }
    end = low;
    if (end) result.push({locator:section.locator,text:text.slice(0,end)});
    if (end < text.length) break;
  }
  return result;
}

export function upcomingTests(assessments, classId, today) {
  return assessments.filter(a => a.classId === classId && !a.archivedAt &&
    a.date >= today && String(a.status).toLowerCase() === 'upcoming' &&
    String(a.classificationStatus).toLowerCase() === 'confirmed').sort((a,b)=>a.date.localeCompare(b.date));
}
export function suggestedAssessment(tests, unit, summary) {
  const words = text => new Set(String(text || '').toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);
  const generic=new Set(['study','guide','assessment','summative','quiz','test','unit','class','the','and','for','with','from','your','exam','notes','topics','practice','review','about','that','this']);
  const topic = words(unit + ' ' + summary);
  const ranked = tests.map(test=>({test,score:[...words(test.topics+' '+test.name)].filter(w=>!generic.has(w)&&topic.has(w)).length})).sort((a,b)=>b.score-a.score);
  return ranked[0]?.score && ranked[0].score > (ranked[1]?.score || 0) ? ranked[0].test.id : '';
}
