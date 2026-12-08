import {escapeStudy} from '../src/study-vision.js';
export const esc=escapeStudy;
const glyphs={
 today:'M3 11l9-8 9 8 M5 10v10h5v-6h4v6h5V10',book:'M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-5-3-9-1z M12 6v14',
 calendar:'M4 6h16v15H4z M8 3v6 M16 3v6 M4 11h16',study:'M3 9l9-5 9 5-9 5z M6 11v5q6 5 12 0v-5',
 people:'M6 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6 M2 20v-2q0-4 4-4t4 4v2 M16 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M12 20v-3q0-4 5-4t5 4v3',
 weak:'M3 19l5-7 4 3 7-10 M14 5h5v5',boxes:'M3 7l9-4 9 4-9 4z M3 7v10l9 4 9-4V7 M12 11v10',leaf:'M4 19c0-10 3-15 15-15 1 9-2 15-12 14 M4 20l10-10',
 mountain:'M2 19l7-14 5 10 3-7 5 11z',chat:'M4 4h16v12H9l-5 4z M8 9h8',arrow:'M4 12h15 M13 6l6 6-6 6',down:'M6 9l6 6 6-6',left:'M20 12H5 M11 6l-6 6 6 6',
 sun:'M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 moon:'M19 16A8 8 0 0 1 8 5a8 8 0 1 0 11 11z',monitor:'M2 4h20v13H2z M12 17v3 M7 21h10',
 spark:'M12 2l2.3 7.7L21 12l-6.7 2.3L12 22l-2.4-7.7L3 12l6.6-2.3z',clip:'M8 13l6-6a3 3 0 0 1 4 4l-8 8a5 5 0 0 1-7-7l8-8',send:'M12 19V5 M5 12l7-7 7 7',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 7v6l4 2',check:'M4 12l5 5L20 6',checklist:'M4 6l2 2 4-5 M12 6h8 M4 15l2 2 4-5 M12 15h8',
 cards:'M3 6l3-2 3 14-3 1z M10 3h10v16H10z',sprout:'M12 21V11 M12 15C6 15 4 12 4 7c5 0 8 3 8 8 M12 12c0-7 4-9 9-9 0 6-3 9-9 9',
 pencil:'M4 16L16 4l4 4L8 20l-5 1z M14 6l4 4',model:'M5 7h6v6H5z M14 15h5v5h-5z M10 12l4 3 M13 5h6',
 file:'M5 3h9l5 5v13H5z M14 3v6h5 M8 13h8 M8 17h6',mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0z M5 11v1a7 7 0 0 0 14 0v-1 M12 19v3',
 full:'M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6',menu:'M3 6h18 M3 12h18 M3 18h18',close:'M5 5l14 14 M19 5L5 19',
 sliders:'M3 7h7 M15 7h6 M3 17h3 M11 17h10 M10 4h5v6h-5z M6 14h5v6H6z',flip:'M3 10q3-8 13-5l3 2 M19 3v5h-5 M21 14q-3 8-13 5l-3-2 M5 21v-5h5',
 folder:'M3 6h7l2 2h9v12H3z',plus:'M12 4v16 M4 12h16',flag:'M5 21V3q4-2 8 1t7 0v10q-4 2-8 0t-7 0',volume:'M4 10h4l5-5v14l-5-5H4z M16 8q4 4 0 8',
 hand:'M7 13V7q0-2 2-2l1 7V4q0-2 2-1l1 9V4q2-2 3 1v8l1-6q2-1 2 2v7q0 6-6 6-3 0-5-3l-5-6q1-3 4 0z',
 image:'M3 4h18v16H3z M5 17l5-6 3 3 3-4 4 6 M7 8h1',tune:'M3 6h18 M3 12h18 M3 18h18 M8 4v4 M16 10v4 M10 16v4'
};
export const icon=(name,size=20)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${glyphs[name]||glyphs.book}"/></svg>`;
export const art=(type,alt,extra='')=>`<canvas data-art="${esc(type)}" role="img" aria-label="${esc(alt)}" ${extra}></canvas>`;
export const btn=(action,label,style='primary',glyph='',params='')=>`<button type="button" data-do="${esc(action)}" class="button ${style}" ${params}>${glyph?icon(glyph,17):''}${esc(label)}</button>`;
export const tag=(text,color='fern')=>`<span class="tag ${esc(color)}">${esc(text)}</span>`;
export const attrs=obj=>Object.entries(obj).map(([k,v])=>`data-${k}="${esc(v)}"`).join(' ');
export const route=(to,label,glyph='arrow')=>`<a class="textlink" href="#${esc(to)}">${esc(label)} ${icon(glyph,15)}</a>`;
export const bar=(n,total)=>`<div class="progress" role="progressbar" aria-label="Study progress" aria-valuenow="${n}" aria-valuemax="${total}"><i style="width:${total?Math.min(100,n*100/total):0}%"></i></div>`;
export const empty=(title,body,action='')=>`<div class="empty">${icon('sprout',32)}<h3>${esc(title)}</h3><p>${esc(body)}</p>${action}</div>`;
