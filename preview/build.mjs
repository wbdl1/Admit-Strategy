import {build} from 'esbuild';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const source=dirname(fileURLToPath(import.meta.url));
const output=resolve(process.argv[2]||resolve(source,'../dist-preview'));
const [template,css,bundle]=await Promise.all([
 readFile(resolve(source,'index.html'),'utf8'),readFile(resolve(source,'preview.css'),'utf8'),
 build({entryPoints:[resolve(source,'app.js')],bundle:true,write:false,minify:true,format:'iife',target:['safari16','chrome110']})
]);
const html=template.replace('PREVIEW_STYLES',()=>css).replace('PREVIEW_SCRIPT',()=>bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'));
await mkdir(output,{recursive:true});await writeFile(resolve(output,'index.html'),html);
console.log('Built standalone study preview.');
