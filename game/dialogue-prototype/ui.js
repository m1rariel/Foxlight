// Временный прототип. Где читать реплики на игровой сцене? ?variant=A, B, C.
import {createGame} from '../world.js';
import {renderer} from '../render.js';
import {surface,Screen,mix} from '../art.js';
import {text,width} from '../type.js';
import {drawArtisan} from '../resident-portraits.js';
import {stories} from '../resident-stories.js';
import {villageSeller} from '../village-trade.js';
const $=s=>document.querySelector(s), canvas=$('canvas'), ctx=canvas.getContext('2d');
const labels=['A · У нижнего края','B · Живая реплика','C · Книга встреч'];
let index=Math.max(0,['A','B','C'].indexOf(new URLSearchParams(location.search).get('variant')));
let role,stage,scene,face,hover='',hits=[],b,name,title,speech,answers,service;
const ink='201a31',cream='fff1cc',gold='ffca70',red='9d443e';
const world=renderer(()=>{});
function setup(){
 role=$('select').value;
 const g=createGame(null,'fox',{seed:42,size:'small',generatorVersion:9});
 const site=g.recipeSites[role]??villageSeller(g,role);
 Object.assign(g.h,{x:site.x-43,y:g.map.ground(site.x-43),face:1,grounded:true});
 g.cam=site.x-277;g.camY=site.y-182;g.t=2;
 scene=world(g,{mode:'dialogue',px:-1,py:-1});
 face=surface(40,44,p=>drawArtisan(p,role,20,43,0));
 service={tailor:'Примерка',merchant:'Торговля',architect:'Чертежи'}[role];
 name=role==='merchant'?'Торговец':stories[role][0];
 stage='quiz';hover='';draw();
}
function box(x,y,w,h,fill){
 b.r(x+3,y,w-6,h,fill);b.r(x,y+3,w,h-6,fill);b.r(x+1,y+1,w-2,h-2,fill);
}
function frame(x,y,w,h,fill,edge){
 box(x,y+3,w,h,'171325');box(x,y,w,h,ink);box(x+2,y+2,w-4,h-4,edge);box(x+3,y+3,w-6,h-6,fill);
}
function say(t,x,y,color=cream,a=0,k=1){text(b,t,x,y,color,a,k,0)}
function wrap(t,x,y,w,color,a=0){
 let line='';
 for(const word of t.split(' ')){
  if(width(line+' '+word)>w){say(line,x,y,color,a);line='';y+=12}
  line+=(line?' ':'')+word;
 }
 say(line,x,y,color,a);
}
function sprite(x,y,s,rows=44){
 for(let j=0;j<rows;j++)for(let i=0;i<40;i++){
  const color=face.data[j*40+i];if(color)b.r(x+(i-20)*s,y+j*s,s,s,color);
 }
}
function button(key,label,x,y,w,h,fill='40304a'){
 hits.push({key,x,y,w,h});
 box(x,y+2,w,h,ink);box(x,y,w,h,hover===key?gold:fill);
 say(label,x+w/2,y+Math.floor((h-7)/2),hover===key?ink:cream,.5);
}
function tools(x,y){
 button('s',stage==='service'?'S  Назад':'S  '+service,x,y,93,18);
 button('esc','Esc  Выйти',x+98,y,75,18);
}
function VariantA(){
 b.shade(0,0,512,288,ink,.14);
 frame(12,188,488,88,'2c2039','cd9056');
 box(19,195,91,74,'54334d');
 for(let i=0;i<68;i++)b.r(22,198+i,85,1,mix('613551','b45b49',i/68));
 for(const [x,y] of [[30,226],[93,202],[34,203],[95,244]])b.star(x,y,2,gold);
 sprite(64,186,3,28);
 box(21,253,87,16,'38243d');say(name,65,257,gold,.5);
 say(title,122,199,gold);
 wrap(speech,122,216,360,cream);
 answers.forEach(([key,label],i)=>button(key,label,122+i*122,247,answers.length===1?360:116,20,i?'49324e':'784054'));
 tools(320,162);
}
function VariantB(){
 frame(102,34,308,90,'fff1cf','c57b43');
 for(let i=0;i<14;i++){b.r(254+i,122+i,23-i,1,ink);if(i<11)b.r(257+i,119+i,18-i,1,cream)}
 box(196,24,120,21,'226059');say(name,256,31,cream,.5);
 wrap(speech,256,58,272,ink,.5);
 say(title,256,105,red,.5);
 const n=answers.length;
 answers.forEach(([key,label],i)=>button(key,label,256-n*69+i*138+3,205,132,26,'20534f'));
 tools(170,246);
}
function VariantC(){
 b.shade(0,0,512,288,'16122b',.64);
 frame(29,30,454,224,'783c3e','f4aa57');
 box(42,40,427,205,'bd8352');
 for(const [x,w] of [[40,181],[223,249]]){
  box(x,37,w,203,'f7dfad');b.r(x+5,42,w-10,1,'d7a671');b.r(x+5,234,w-10,1,'d7a671');
  for(let i=0;i<8;i++)b.r(x===40?x+w-1-i:x+i,39,1,199,mix('c38957','f7dfad',i/8));
 }
 for(let i=0;i<6;i++)b.r(217,58+i*32,10,2,'814f3c');
 b.r(63,32,14,30,red);for(let i=0;i<6;i++){b.r(63,62+i,6-i,1,red);b.r(71+i,62+i,6-i,1,red)}
 say('Книга встреч',139,52,red,.5);
 for(let i=0;i<4;i++)b.oval(130,131,55-i,58-i,['b7754e','ffe8af','71444a','343451'][i]);
 for(let i=0;i<24;i++)b.p(130+Math.sin(i*3)*43,132+Math.cos(i*3)*44,gold);
 sprite(130,87,2);
 say(name,130,198,ink,.5,2);say('Глава '+(stage==='next'?2:1)+' из 6',130,219,red,.5);
 say(title,246,57,red,0,width(title)>100?1:2);
 wrap(speech,246,86,202,ink);
 b.r(246,139,201,1,'c58b5a');b.star(346,139,4,red);
 answers.forEach(([key,label],i)=>button(key,label,246,151+i*26,201,20,'75403d'));
 tools(266,247);
}
const states={quiz:'Загадка',wrong:'Попробуй ещё раз',reply:'Верный ответ',next:'Следующая просьба',service:'Услуга',closed:'Разговор закрыт',taken:'Задание принято'};
function draw(){
 const [first,second]=stories[role][1],q=first[2];
 title=first[0];speech=first[1];answers=q.choices.map((v,i)=>[String(i+1),(i+1)+'  '+v]);
 if(stage==='wrong')title='Попробуй ещё раз';
 if(stage==='reply'){speech=first[3];answers=[['enter','Дальше  >']]}
 if(stage==='next'){title=second[0];speech=second[1];answers=[['enter','Взять задание']]}
 if(stage==='service'){title=service;speech={tailor:'Примерим шарф? У меня есть малиновый, лазурный и мятный.',merchant:'Хочешь посмотреть, какие чертежи я привёз?',architect:'Показать тебе чертежи домов?'}[role];answers=[['s','Вернуться к разговору']]}
 hits=[];b=new Screen();b.data.set(scene.data);
 if(['closed','taken'].includes(stage))button('e','E  Поговорить',188,232,136,24);
 else [VariantA,VariantB,VariantC][index]();
 ctx.putImageData(new ImageData(b.bytes,512,288),0,0);
 $('output').textContent=labels[index];
 $('#state').textContent=name+'　/　'+states[stage]+'　·　Прогресс не сохраняется';
 canvas.style.cursor=hover?'pointer':'default';
}
let previous;
function act(key){
 if(key==='esc')stage='closed';
 else if(['closed','taken'].includes(stage)){if(key==='e'||key==='enter')stage='quiz'}
 else if(key==='s'){if(stage==='service')stage=previous;else{previous=stage;stage='service'}}
 else if(key==='enter'&&stage==='reply')stage='next';
 else if(key==='enter'&&stage==='next')stage='taken';
 else if(['quiz','wrong'].includes(stage)&&['1','2','3'].includes(key))stage=Number(key)-1===stories[role][1][0][2].answer?'reply':'wrong';
 hover='';draw();
}
function cycle(dir){
 index=(index+dir+3)%3;
 const url=new URL(location.href);url.searchParams.set('variant','ABC'[index]);
 if(location.protocol!=='file:')history.replaceState(null,'',url);
 hover='';draw();
}
function hit(e){
 const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*512/r.width,y=(e.clientY-r.top)*288/r.height;
 return hits.find(h=>x>=h.x&&x<h.x+h.w&&y>=h.y&&y<h.y+h.h)?.key||'';
}
canvas.onpointermove=e=>{const key=hit(e);if(key!==hover){hover=key;draw()}};
canvas.onpointerleave=()=>{hover='';draw()};
canvas.onclick=e=>{const key=hit(e);if(key)act(key)};
$('#prev').onclick=()=>cycle(-1);$('#next').onclick=()=>cycle(1);
$('select').onchange=()=>{setup();$('select').blur()};$('#reset').onclick=setup;
onkeydown=e=>{
 if(e.target.matches('input,textarea,select,[contenteditable]'))return;
 if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();cycle(e.key==='ArrowRight'?1:-1);return}
 const key={KeyS:'s',KeyE:'e',Enter:'enter',Escape:'esc',Digit1:'1',Digit2:'2',Digit3:'3'}[e.code];
 if(key){e.preventDefault();act(key)}
};
setup();
