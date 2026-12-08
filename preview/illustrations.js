function paint(canvas,width,height,draw){
 const scale=Math.min(2,window.devicePixelRatio||1);canvas.width=width*scale;canvas.height=height*scale;
 const c=canvas.getContext('2d');c.scale(scale,scale);c.lineJoin='round';c.lineCap='round';draw(c,width,height);
}
function path(c,coords,fill,stroke,width=1){
 c.beginPath();coords.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));if(fill){c.closePath();c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function curve(c,d,fill,stroke,w=1){const p=new Path2D(d);if(fill){c.fillStyle=fill;c.fill(p);}if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke(p);}}
function oval(c,x,y,rx,ry,color){c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill();}
function lines(c,x,y,num,w,skew,color){for(let i=0;i<num;i++)path(c,[[x,y+i*6],[x+w-(i%3)*7,y+i*6+skew]],null,color,1.3);}
function book(c,x,y,s,cover,pages){
 c.save();c.translate(x,y);c.scale(s,s);
 path(c,[[0,11],[105,-22],[196,12],[90,51]],cover);
 path(c,[[0,9],[91,45],[91,58],[0,22]],cover);
 path(c,[[91,45],[195,8],[195,20],[91,58]],pages);
 for(let i=0;i<3;i++)path(c,[[94,47+i*3],[191,12+i*3]],null,'#93866a',.55);
 path(c,[[0,6],[105,-29],[196,6],[91,45]],cover);
 path(c,[[10,7],[105,-24],[183,6],[91,39]],null,'#fbefc545',1);
 c.restore();
}
function books(c){
 c.save();c.translate(13,12);
 for(let i=0;i<4;i++){c.strokeStyle='#b9d6af26';c.lineWidth=1;c.setLineDash([3,5]);c.beginPath();c.ellipse(173,96,121+i*15,49+i*7,-.28,0,Math.PI*2);c.stroke();}c.setLineDash([]);
 for(const [x,y,r] of [[38,45,3],[252,38,5],[267,130,3],[69,148,3],[210,11,2]]){path(c,[[x-r,y],[x+r,y]],null,'#d7ddae',1);path(c,[[x,y-r],[x,y+r]],null,'#d7ddae',1);}
 oval(c,153,151,88,14,'#052d286b');
 book(c,51,110,.96,'#bd8b59','#e8cba2');book(c,45,95,.94,'#8daca0','#cfe0cc');book(c,60,84,.9,'#b6a3bd','#e4d9df');
 c.save();c.translate(51,36);
 curve(c,'M6 34 Q46 12 90 35 L167 8 L201 40 Q152 49 112 72 Q71 56 26 68 Z','#bead7d','#254f43',1.2);
 curve(c,'M3 29 Q46 8 88 32 L110 66 Q62 47 22 62 Z','#fff1cc','#446553',1);
 curve(c,'M88 32 Q113 5 165 1 L195 33 Q144 38 110 66 Z','#e9dfbd','#446553',1);
 curve(c,'M3 29 Q45 8 88 32 Q98 46 110 66',null,'#a99e77',1.4);
 lines(c,24,29,4,39,-5,'#aba781');lines(c,129,18,3,27,-7,'#a29b78');
 curve(c,'M70 43 Q60 25 45 25 Q48 38 70 43 M65 39 Q62 27 60 23 Q74 25 75 46','#769778','#537962',1);
 path(c,[[117,47],[128,43],[139,58],[135,57],[132,62]],'#c4784f');c.restore();
 c.save();c.translate(179,24);c.rotate(-.37);path(c,[[0,0],[6,-2],[18,64],[13,67]],'#e3b75f','#746849',.8);path(c,[[13,67],[18,64],[18,77]],'#e5d4a6');path(c,[[17,73],[18,72],[18,77]],'#243c35');c.restore();
 c.restore();
}
function leaf(c,x,y,size,angle,base,vein){
 c.save();c.translate(x,y);c.rotate(angle);c.scale(size,size);
 curve(c,'M0 0 C-40 -24 -46 -60 -18 -103 C10 -83 37 -31 0 0Z',base,vein,1.3);
 curve(c,'M1 5 Q1 -38 -18 -100',null,vein,1.5);
 for(let i=1;i<=6;i++){const t=i/8,cy=-98*t,cx=-18*t*t;
  curve(c,`M${cx} ${cy} Q${cx-13} ${cy-2} ${cx-23*Math.sin(Math.PI*t)} ${cy-13}`,null,vein,.9);
  curve(c,`M${cx} ${cy} Q${cx+11} ${cy-7} ${cx+20*Math.sin(Math.PI*t)} ${cy-20}`,null,vein,.9);
 }
 c.restore();
}
function subjectArt(c,w,h,type){
 const bg={fern:'#d8e7c9',clay:'#efceb0',iris:'#dfd9ec'}[type]||'#d8e7c9';c.fillStyle=bg;c.fillRect(0,0,w,h);
 for(let x=8;x<w;x+=13)for(let y=8;y<h;y+=13)oval(c,x,y,.55,.55,'#3042333d');
 if(type==='fern'){
  c.save();c.translate(w/2,h/2);c.scale(h/145,h/145);curve(c,'M-49 80 C-20 40 8 4 39 -72',null,'#385c43',2);
  leaf(c,-23,39,.76,-.8,'#95af77','#496a4e');leaf(c,-5,18,.78,.92,'#c2ce94','#577652');
  leaf(c,11,-9,.72,-.65,'#a6bc84','#48694d');leaf(c,25,-38,.47,.85,'#bdd09a','#4d6c50');c.restore();
 }else if(type==='clay'){
  for(let i=0;i<15;i++)curve(c,`M${-80+i*14} ${h+30} C${w*.85+i*5} ${h*.5},${-w*.3+i*14} ${h*.4},${w*.44+i*15} -20`,null,i===7?'#628e92':'#b2825d',i===7?8:.9);
 }else{
  c.save();c.translate(w*.16,h*.14);c.fillStyle='#d3c6df';c.fillRect(0,0,w*.65,h*.7);
  c.translate(w*.1,h*.1);curve(c,'M0 18 Q38 8 72 18 L60 57 Q41 74 16 56 Z','#fcf0d9','#675868',2);
  curve(c,'M70 24 C98 11 96 52 65 51',null,'#675868',4);curve(c,'M21 11 Q13 0 23 -12 M42 9 Q32 -1 42 -13',null,'#977e96',2);
  c.restore();
 }
}
function student(c,x,y,s,index,raise){
 const skins=['#b57b58','#d7a27e','#97684e','#e3b18d','#ad775f'],hair=['#3a332e','#4a332b','#302c2b','#754d37','#38302e'],shirts=['#9babc5','#d0a65f','#90ab8e','#b39aaa','#cc896d'];
 c.save();c.translate(x,y);c.scale(s,s);const skin=skins[index],ink=hair[index];
 if(raise){c.save();c.translate(16,24);c.rotate((1-raise)*1.85);c.translate(-16,-24);curve(c,'M17 30 Q31 32 37 13 L40 -14 Q45 -22 42 -27 Q40 -29 38 -20 Q38 -31 35 -29 L33 -18 Q29 -22 28 -17 L29 -7 L25 13 L13 17Z',skin,ink,.8);c.restore();}
 curve(c,'M-25 46 L-23 22 Q-21 12 -9 11 L8 11 Q21 13 24 25 L26 47Z',shirts[index],ink,1);
 oval(c,0,10,6,7,skin);oval(c,0,-3,14,18,ink);oval(c,0,-2,11.5,14,skin);
 if(index===1||index===3){curve(c,'M-14 1 Q-17 -24 2 -21 Q18 -20 15 7 L10 0 L7 -9 Q-2 -7 -10 -12 L-11 5Z',ink);}
 else{curve(c,'M-14 -3 Q-19 -18 -7 -21 Q-2 -25 9 -20 Q18 -15 12 -4 Q6 -9 1 -12 Q-6 -6 -13 -8Z',ink);}
 for(const dx of [-4,4])oval(c,dx,-2,.9,1.1,'#3d3431');
 curve(c,'M-3 4 Q0 7 4 4',null,'#764c3d',.9);
 if(index===2){c.strokeStyle='#393c39';c.lineWidth=1.1;for(const xx of [-5,5]){c.beginPath();c.arc(xx,-2,4,0,2*Math.PI);c.stroke();}path(c,[[-1,-2],[1,-2]],null,'#393c39');}
 path(c,[[-32,37],[32,37],[37,42],[-38,42]],'#d0ab78','#856e54',1);path(c,[[-38,42],[37,42],[36,48],[-37,48]],'#a47d55');path(c,[[-31,48],[-30,60]],null,'#776653',3);path(c,[[30,48],[29,60]],null,'#776653',3);c.restore();
}
function classroom(c,w,h,raised,topic,lift=1){
 c.fillStyle='#e5dfcf';c.fillRect(0,0,w,h);c.fillStyle='#d2c7ae';c.fillRect(0,172,w,h-172);
 for(let k=0;k<9;k++){path(c,[[k*94,172],[k*148-190,h]],null,'#c2b496',1);}
 path(c,[[0,188],[w,188]],null,'#c7b99e',1);
 c.fillStyle='#a18565';c.fillRect(130,24,337,109);c.fillStyle='#32584c';c.fillRect(135,29,327,98);
 c.save();c.fillStyle='#eee7ca';c.font='italic 21px Georgia';c.fillText(topic||'Cell transport',160,62);c.strokeStyle='#b9c8a6';c.lineWidth=1.2;
 for(let j=0;j<2;j++){c.beginPath();c.ellipse(382+j*7,78,28,20,.4,0,Math.PI*2);c.stroke();}
 for(let k=0;k<7;k++){oval(c,345+(k%3)*7,60+k*5,1.4,1.4,'#d1ddbf');}path(c,[[342,93],[369,88],[364,85]],null,'#d1ddbf',1.3);
 lines(c,162,79,3,75,0,'#a7bba6');c.restore();
 c.fillStyle='#c6b69a';c.fillRect(14,23,91,104);c.fillStyle='#c9e1dc';c.fillRect(18,27,83,96);
 curve(c,'M18 103 Q42 68 63 92 Q87 69 101 81 L101 122 L18 122Z','#9cb69a');path(c,[[59,27],[59,123]],null,'#ebe5d3',4);path(c,[[18,74],[102,74]],null,'#ebe5d3',4);
 c.fillStyle='#d9c8aa';c.fillRect(503,47,51,68);c.fillStyle='#f4ebd6';c.fillRect(507,51,43,60);leaf(c,532,103,.4,.3,'#9ab193','#637f64');
 student(c,192,143,.88,3,false);student(c,367,144,.88,4,false);
 student(c,112,190,1.23,0,raised===0?lift:0);student(c,282,190,1.23,1,raised===1?lift:0);student(c,451,190,1.23,2,raised===2?lift:0);
}
function cell(c,w,h){
 c.fillStyle='#e7eee6';c.fillRect(0,0,w,h);c.save();c.translate(w/2,h/2);c.scale(1.16,1.16);
 for(let i=0;i<3;i++){c.beginPath();c.ellipse(0,0,86-i*4,54-i*3,-.13,0,2*Math.PI);c.fillStyle=['#587d6c','#a0b9a1','#d8e4cf'][i];c.fill();}
 oval(c,8,1,25,20,'#9e8da8');oval(c,13,0,8,7,'#76637a');
 for(let i=0;i<12;i++){const a=i*2.39;oval(c,Math.cos(a)*53,Math.sin(a)*30,2.4,2.1,'#82977f');}
 path(c,[[-143,6],[-89,6],[-99,0]],null,'#387668',3);path(c,[[-89,6],[-99,12]],null,'#387668',3);c.restore();
}
export function renderArt(root){
 root.querySelectorAll('canvas[data-art]').forEach(el=>{
 const type=el.dataset.art;
 if(type==='books')paint(el,310,185,books);
 else if(type==='classroom'){
  const raised=Number(el.dataset.raised??-1),animate=raised>=0&&!matchMedia('(prefers-reduced-motion:reduce)').matches;
  const frame=lift=>paint(el,572,266,(c,w,h)=>classroom(c,w,h,raised,el.dataset.topic,lift));
  frame(animate ? .04 : 1);
  if(animate){const start=performance.now();const tick=now=>{if(!el.isConnected)return;const t=Math.min(1,(now-start)/420);frame(.04+.96*(1-(1-t)**3));if(t<1)requestAnimationFrame(tick);};requestAnimationFrame(tick);}
 }
 else if(type==='cell')paint(el,450,195,cell);
 else paint(el,240,145,(c,w,h)=>subjectArt(c,w,h,type));
 });
}
