import { surface, mix } from './art.js';
import { text, width } from './type.js';
import { dialogueView } from './dialogue.js';
import { paintDiscoveries } from './discovery-art.js';
import { paintYardSite } from './yard-art.js';
import { drawArtisan } from './resident-portraits.js';

const ink='201a31', cream='fff1cc', gold='ffca70', red='9d443e', mint='a4e6cc';
const portraits=new Map();
const yardRoles={baker:'R130',picker:'R131',gardener:'R133'};

// Both sizes use the original world sprite, including the resident's tools.
function portrait(role,book) {
  const key=(book?'book:':'talk:')+role;
  if (portraits.has(key)) return portraits.get(key);
  const frame=surface(48,48,b=>{
    if (!role) {
      b.star(24,22,8,gold);
      b.star(24,22,4,cream);
    } else if (['tailor','architect','merchant'].includes(role)) {
      drawArtisan(b,role,24,44,0);
    } else if (yardRoles[role]) {
      paintYardSite(b,24,44,yardRoles[role],true,0);
    } else {
      const site={x:24,y:44,item:role};
      paintDiscoveries(b,{
        t:0,recipeSites:['farmer','herbalist'].includes(role)?{}:{[role]:site},
        workshopSites:['farmer','herbalist'].includes(role)?[site]:[],
        // Keep the elder's trail sign outside this portrait crop.
        residents:[{role:'villager',camp:{x:-1000,y:0}}],
      },0);
    }
  });
  const scale=book?2:3;
  const image=surface(book?96:90,book?96:72,b=>{
    for(let y=0;y<48;y++) for(let x=0;x<48;x++) {
      const color=frame.data[y*48+x];
      if(color)b.r((x-24)*scale+b.w/2,y*scale,scale,scale,color);
    }
  });
  portraits.set(key,image);
  return image;
}

// Wrap by actual glyph widths, including long words, without losing letters.
function lines(value, available) {
  const result=[];
  for(const paragraph of String(value||'').split('\n')) {
    let line='';
    for(const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next=line?line+' '+word:word;
      if(width(next)<=available) { line=next; continue; }
      if(line) result.push(line);
      line='';
      for(const ch of word) {
        if(line && width(line+ch)>available) { result.push(line); line=''; }
        line+=ch;
      }
    }
    if(line) result.push(line);
  }
  return result;
}

function label(b,value,x,y,color,align=0,scale=1) {
  text(b,value,x,y,color,align,scale,0);
}
function paragraph(b,rows,x,y,color) {
  rows.forEach((row,i)=>label(b,row,x,y+11*i,color));
}
function box(b,x,y,w,h,color) {
  b.r(x+3,y,w-6,h,color);
  b.r(x,y+3,w,h-6,color);
  b.r(x+1,y+1,w-2,h-2,color);
}
function frame(b,x,y,w,h,fill,edge) {
  box(b,x,y+3,w,h,'171325');
  box(b,x,y,w,h,ink);
  box(b,x+2,y+2,w-4,h-4,edge);
  box(b,x+3,y+3,w-6,h-6,fill);
}

function conversation(b,v,button) {
  const x=Math.floor((b.w-488)/2), left=x+110;
  const speech=lines(v.speech,360);
  // A riddle already lists the choices. Give the same space to feedback on a miss.
  const goal=lines(v.choices?v.notice:v.objective,360);
  const actions=!!(v.choices || v.primary);
  const height=Math.max(88,26+11*(speech.length+goal.length)+(actions?32:10));
  const y=b.h-height-12;
  b.shade(0,0,b.w,b.h,ink,.14);
  frame(b,x,y,488,height,'2c2039','cd9056');

  const top=y+Math.floor((height-74)/2);
  box(b,x+7,top,91,74,'54334d');
  for(let i=0;i<68;i++)b.r(x+10,top+3+i,85,1,mix('613551','b45b49',i/68));
  for(const [u,w] of [[18,31],[81,7],[22,8],[83,49]])b.star(x+u,top+w,2,gold);
  b.blit(portrait(v.role,false),x+7,top-9);
  box(b,x+9,top+58,87,16,'38243d');
  label(b,v.role==='merchant'?'Торговец':v.name,x+53,top+62,gold,.5);
  label(b,v.title,left,y+11,gold);
  const chapter=v.step+' / '+v.total;
  label(b,v.progress && !v.choices?v.progress+'  ·  '+chapter:chapter,x+470,y+11,'e2bfa5',1);
  paragraph(b,speech,left,y+26,cream);
  paragraph(b,goal,left,y+28+11*speech.length,v.notice?'ffac99':mint);

  const row=y+height-29;
  if(v.choices) {
    v.choices.forEach((choice,i)=>button('answer:'+i,(i+1)+'  '+choice,
      left+i*122,row,116,20,i?'49324e':'784054'));
  } else if(v.primary)button('main','Enter · '+v.primary,left,row,360,20,'784054');
  if(v.service)button('service','S · '+v.service,x+283,y-26,115,18);
  button('close','Esc  Выйти',x+403,y-26,78,18);
}

function journal(b,v,button) {
  const x=Math.floor((b.w-454)/2), y=Math.floor((b.h-228)/2);
  const cx=x+101, left=x+217;
  b.shade(0,0,b.w,b.h,'16122b',.64);
  frame(b,x,y,454,224,'783c3e','f4aa57');
  box(b,x+13,y+10,427,205,'bd8352');
  for(const [u,w] of [[11,181],[194,249]]) {
    box(b,x+u,y+7,w,203,'f7dfad');
    for(const dy of [12,204])b.r(x+u+5,y+dy,w-10,1,'d7a671');
    for(let i=0;i<8;i++)b.r(x+u+(u===11?w-1-i:i),y+9,1,199,mix('c38957','f7dfad',i/8));
  }
  for(let i=0;i<6;i++)b.r(x+188,y+28+i*32,10,2,'814f3c');
  b.r(x+34,y+2,14,30,red);
  for(let i=0;i<6;i++){
    b.r(x+34,y+32+i,6-i,1,red);
    b.r(x+42+i,y+32+i,6-i,1,red);
  }
  label(b,'Дневник жителей',cx+10,y+22,red,.5);
  ['b7754e','ffe8af','71444a','343451'].forEach((color,i)=>b.oval(cx,y+94,55-i,58-i,color));
  for(let i=0;i<24;i++)b.p(cx+Math.sin(i*3)*43,y+95+Math.cos(i*3)*44,gold);
  b.blit(portrait(v.role,true),cx-48,y+47);
  label(b,v.name,cx,y+159,ink,.5,width(v.name)>80?1:2);
  if(v.location)label(b,v.location,cx,y+180,red,.5);
  label(b,v.total?'Глава '+v.step+' из '+v.total:'Пока нет записей',cx,y+192,red,.5);

  label(b,v.title,left,y+24,red,0,width(v.title)>101?1:2);
  const speech=lines(v.speech,202);
  paragraph(b,speech,left,y+50,ink);
  const divider=y+Math.max(104,58+speech.length*11);
  b.r(left,divider,201,1,'c58b5a');
  b.star(left+100,divider,4,red);
  label(b,v.done?'История завершена':v.progress||'Задание',left,divider+12,red);
  paragraph(b,lines(v.objective,202),left,divider+28,ink);
  if(v.count)label(b,'Житель '+(v.index+1)+' / '+v.count,left+100,y+190,red,.5);
  if(v.count>1) {
    button('prev','< Предыдущий',x+17,y+216,119,20,'75403d');
    button('next','Следующий >',x+318,y+216,119,20,'75403d');
  }
  button('close','Esc  Назад',x+174,y+216,106,20);
}

export function drawDialogue(b,g,app,buttonHit) {
  function button(id,value,x,y,w,h,fill='40304a') {
    const hover=buttonHit(app,'talk-'+id,x,y,w,h);
    box(b,x,y+2,w,h,ink);
    box(b,x,y,w,h,hover?gold:fill);
    label(b,value,x+w/2,y+Math.floor((h-7)/2),hover?ink:cream,.5);
  }
  const draw=app.mode==='resident-book'?journal:conversation;
  draw(b,dialogueView(g,app),button);
}
