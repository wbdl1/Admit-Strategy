import { build } from "esbuild";
import { mkdir, readdir, copyFile, writeFile, readFile, rename, rm } from "node:fs/promises";
import {createHash} from "node:crypto";
import { resolve } from "node:path";
import {readBuildConfig} from "./build-config.mjs";

const root = resolve(import.meta.dirname, "..");
const target = resolve(root, "dist");
// Reject a misconfigured release before touching the last usable local artifact.
const publicConfig = readBuildConfig(process.env);
await rm(target, { recursive: true, force: true });
await mkdir(resolve(target, "assets"), { recursive: true });
for (const file of await readdir(root)) {
  if (/\.(html|css)$/.test(file) || file === "_headers") await copyFile(resolve(root, file), resolve(target, file));
}
await build({ entryPoints: [resolve(root, "src/runtime.js")], bundle: true, minify: true,
  outfile: resolve(target, "assets/runtime.js"), format: "iife", target: ["safari16", "chrome110", "edge110"] });
await build({entryPoints:[resolve(root,"src/pack-page.js")],bundle:true,minify:true,outfile:resolve(target,"assets/pack.js"),format:"iife",target:["safari16","chrome110","edge110"]});
await build({entryPoints:[resolve(root,"src/desk.js")],bundle:true,minify:true,splitting:true,
  outdir:resolve(target,"assets"),chunkNames:"desk-chunk-[hash]",format:"esm",target:["safari16","chrome110","edge110"]});
// Reuse the approved visual baseline and the portal's pre-paint account theme.
const appearance=(await readFile(resolve(root,"portal.html"),"utf8")).match(/<script>\s*\(function\(\)\{\s*const media=matchMedia\('[^']+'\)[\s\S]*?<\/script>/)?.[0];
if(!appearance)throw Error("The portal appearance bootstrap is missing.");
for(const page of ['desk.html','family-beta.html']){
  const path=resolve(target,page);
  await writeFile(path,(await readFile(path,'utf8')).replace('<!-- DESK_APPEARANCE -->',()=>appearance));
}
await build({entryPoints:[resolve(root,'src/family-beta.js')],bundle:true,minify:true,outfile:resolve(target,'assets/family-beta.js'),format:'esm',target:['safari16','chrome110','edge110']});
await writeFile(resolve(target,"desk.css"),(await readFile(resolve(root,"preview/preview.css"),"utf8"))+"\n"+(await readFile(resolve(root,"desk.css"),"utf8")));
await build({entryPoints:[resolve(root,"src/guest.js")],bundle:true,minify:true,splitting:true,
  outdir:resolve(target,"assets"),format:"esm",target:["safari16","chrome110","edge110"]});
await build({entryPoints:[resolve(root,"src/marketing.js")],bundle:true,minify:true,splitting:true,
  outdir:resolve(target,"assets"),format:"esm",target:["safari16","chrome110","edge110"]});
await build({entryPoints:[resolve(root,"src/calendar-worker.js")],bundle:true,minify:true,
  outfile:resolve(target,"assets/calendar-worker.js"),format:"iife",target:["safari16","chrome110","edge110"]});
const workerPath=resolve(target,"assets/calendar-worker.js");
const workerName="calendar-worker-"+createHash("sha256").update(await readFile(workerPath)).digest("hex").slice(0,12)+".js";
await rename(workerPath,resolve(target,"assets",workerName));
// Extraction libraries are loaded only in a dedicated worker, never on portal startup.
await build({entryPoints:[resolve(root,'src/source-worker.js')],bundle:true,minify:true,
 outfile:resolve(target,'assets/source-worker.js'),format:'esm',target:['safari16','chrome110','edge110']});
await copyFile(resolve(root,'node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs'),resolve(target,'assets/pdf-worker.js'));
const sourceWorkers={};
for(const name of ['source-worker','pdf-worker']){
 const path=resolve(target,'assets',name+'.js'),filename=name+'-'+createHash('sha256').update(await readFile(path)).digest('hex').slice(0,12)+'.js';
 await rename(path,resolve(target,'assets',filename));sourceWorkers[name]='assets/'+filename;
}
// Self-host every OCR dependency. No photo or language request goes to a CDN.
// A content-addressed directory keeps nested worker/core references immutable.
const ocrFiles=[
 ['node_modules/tesseract.js/dist/worker.min.js','worker.min.js'],
 ['node_modules/tesseract.js/dist/worker.min.js.LICENSE.txt','worker.min.js.LICENSE.txt'],
 ['node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz','eng.traineddata.gz'],
 ['node_modules/tesseract.js/LICENSE.md','TESSERACT-LICENSE.txt'],
 ['node_modules/tesseract.js-core/LICENSE','CORE-LICENSE.txt'],
 ...(await readdir(resolve(root,'node_modules/tesseract.js-core'))).filter(n=>n.endsWith('.wasm.js')).sort().map(n=>['node_modules/tesseract.js-core/'+n,n])
];
const ocrHash=createHash('sha256');for(const [file,name] of ocrFiles)ocrHash.update(name).update(await readFile(resolve(root,file)));
const ocrDir='assets/ocr-'+ocrHash.digest('hex').slice(0,12);await mkdir(resolve(target,ocrDir));
for(const [file,name] of ocrFiles)await copyFile(resolve(root,file),resolve(target,ocrDir,name));
await build({entryPoints:[resolve(root,'src/photo-worker.js')],bundle:true,minify:true,outfile:resolve(target,'assets/photo-worker.js'),format:'esm',target:['safari16','chrome110','edge110']});
const photoName='photo-worker-'+createHash('sha256').update(await readFile(resolve(target,'assets/photo-worker.js'))).digest('hex').slice(0,12)+'.js';
await rename(resolve(target,'assets/photo-worker.js'),resolve(target,'assets',photoName));
const config = { ...publicConfig, calendarWorkerUrl:"assets/"+workerName, sourceWorkerUrl:sourceWorkers['source-worker'], pdfWorkerUrl:sourceWorkers['pdf-worker'],photoWorkerUrl:'assets/'+photoName,ocrWorkerUrl:ocrDir+'/worker.min.js',ocrCorePath:ocrDir,ocrLangPath:ocrDir };
await writeFile(resolve(target, "assets/config.js"), "window.ADMIT_CONFIG = " + JSON.stringify(config).replace(/</g, "\\u003c") + ";\n");
console.log("Static site built. Environment:", config.environment, "Backend:", config.backend);
// HTML URLs stay stable; changing scripts/config receive new URLs so a cached
// earlier client cannot silently run against a newer deployment.
for(const entry of ["runtime","marketing","config","pack","guest","desk","family-beta"]){
  const original=resolve(target,"assets",entry+".js");
  const digest=createHash("sha256").update(await readFile(original)).digest("hex").slice(0,12);
  const filename=entry+"-"+digest+".js";await rename(original,resolve(target,"assets",filename));
  for(const page of (await readdir(target)).filter(n=>n.endsWith(".html"))){
    const path=resolve(target,page),html=await readFile(path,"utf8");
    await writeFile(path,html.replaceAll("assets/"+entry+".js","assets/"+filename));
  }
}

for(const stylesheet of ['design-system','portal-ux','launch','desk']){
  const css=await readFile(resolve(target,stylesheet+'.css'));
  const cssName=stylesheet+'-'+createHash('sha256').update(css).digest('hex').slice(0,12)+'.css';
  await rename(resolve(target,stylesheet+'.css'),resolve(target,'assets',cssName));
  for(const page of (await readdir(target)).filter(n=>n.endsWith('.html'))){
    const path=resolve(target,page);
    await writeFile(path,(await readFile(path,'utf8')).replace('href="'+stylesheet+'.css"','href="assets/'+cssName+'"'));
  }
}
