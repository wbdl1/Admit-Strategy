import test from 'node:test';
import assert from 'node:assert/strict';
import {personalText,splitImport,importCoverage} from '../src/import-coverage.js';
import {zipSync,strToU8} from 'fflate';
import {extractOffice,finishExtraction} from '../src/source-extraction.js';

test('every readable section survives UTF-8 byte and section bounds, including the end of the lesson',()=>{
  const sections=Array.from({length:51},(_,i)=>({locator:'Slide '+(i+1),text:'How does evidence '+(i+1)+' support the student’s conclusion?'}));
  sections[25].text='漢🌙'.repeat(8000);
  const batches=splitImport(sections),all=batches.flat();
  assert.ok(batches.length>2);
  for(const part of batches){assert.ok(part.length<=24);assert.ok(Buffer.byteLength(JSON.stringify(part))<=17500);}
  for(const {locator,text} of sections){
    const matching=all.filter(s=>s.locator===locator||s.locator.startsWith(locator+' · continued '));
    assert.equal(matching.map(s=>s.text).join(''),text);
    assert.ok(matching.every(s=>s.text.isWellFormed()));
  }
});
test('empty pages, omitted notes, visual content, and apparent identifiers call for review',()=>{
  const result=importCoverage({sections:[{locator:'Page 1',text:'Main idea'},{locator:'Page 2',text:''}],visualSections:['Page 1'],omittedParts:['speaker notes']});
  assert.equal(result.issues.length,3);
  for(const term of ['Page 1','Page 2','speaker notes'])assert.ok(result.issues.join(' ').includes(term));
  assert.equal(personalText('Student name: Example'),true);
  assert.equal(personalText('The canal crosses the isthmus.'),false);
  assert.ok(importCoverage({photo:true,text:'printed text'}).issues.length);
});
test('Office tables retain row meaning and flag embedded visuals before generation',()=>{
  const row=cells=>'<w:tr>'+cells.map(c=>'<w:tc><w:p><w:t>'+c+'</w:t></w:p></w:tc>').join('')+'</w:tr>';
  const source='<w:document><w:tbl>'+row(['Mineral','Hardness','Observation'])+row(['Quartz','7','Scratches glass'])+'</w:tbl><w:drawing/></w:document>';
  const extraction=finishExtraction(extractOffice(zipSync({'word/document.xml':strToU8(source)}),'docx'));
  const {sections,issues}=importCoverage(extraction);
  assert.match(sections[0].text,/Quartz \| 7 \| Scratches glass/);
  assert.match(issues.join(' '),/drawings/);
});
