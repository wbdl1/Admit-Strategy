import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {unzipSync,zipSync,strFromU8,strToU8} from 'fflate';
import {extractOffice,finishExtraction} from '../src/source-extraction.js';
import {sourceMath,missingContext,workedMath} from '../src/question-quality.js';
import {visualFigure} from '../src/desk-coordinate-plot.js';
import {importCoverage} from '../src/import-coverage.js';
const file=readFileSync(new URL('./catchment-field-assessment.pptx',import.meta.url));
const prepare=bytes=>importCoverage(finishExtraction(extractOffice(bytes,'pptx')));
const mutate=(part,change)=>{
  const parts=unzipSync(file);const before=strFromU8(parts[part]),after=change(before);
  assert.notEqual(after,before);parts[part]=strToU8(after);return prepare(zipSync(parts));
};
test('school slides recover native graph readings, units and arrow direction into answerable study items',()=>{
  const {sections,issues}=prepare(file);assert.deepEqual(issues,[]);
  const items=sourceMath(sections);assert.equal(items.length,2);
  assert.deepEqual(items.map(i=>i.answer),['14:00','Stream']);
  for(const i of items){assert.ok(sections[i.section].text.includes(i.evidence));assert.equal(missingContext(i.term),false);}
  const graph=workedMath(items[0].term);assert.deepEqual(graph.points,[['12:00',6],['13:00',11],['14:00',19],['15:00',12]]);
  const fig=visualFigure(graph,String);assert.match(fig,/polyline/);assert.match(fig,/Discharge \(m³\/s\)/);assert.match(fig,/<td>19<\/td>/);
  assert.deepEqual(workedMath(items[1].term).labels,['Rainfall','Surface runoff','Stream']);
});
test('external chart relationships and missing chart points trigger coverage review',()=>{
  const rel=mutate('ppt/slides/_rels/slide1.xml.rels',x=>x.replace('Target="../charts/', 'TargetMode="External" Target="../charts/'));
  const sparse=mutate('ppt/charts/chart1.xml',x=>x.replace('<c:pt idx="1">','<c:pt idx="0">'));
  for(const extract of [rel,sparse]){
    assert.match(extract.issues.join(' '),/chart/);assert.equal(sourceMath(extract.sections).length,1);
  }
});
test('reversed arrowheads change derived direction, and unmarked connectors produce a coverage issue',()=>{
  const reversed=mutate('ppt/slides/slide2.xml',x=>x.replaceAll('a:tailEnd','a:headEnd'));
  assert.deepEqual(workedMath(sourceMath(reversed.sections).at(-1).term).labels,['Stream','Surface runoff','Rainfall']);
  const undirected=mutate('ppt/slides/slide2.xml',x=>x.replaceAll('type="triangle"','type="none"'));
  assert.match(undirected.issues.join(' '),/connector/);
  assert.equal(sourceMath(undirected.sections).length,1);
});
