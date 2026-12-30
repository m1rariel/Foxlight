import { drawInterior } from './expedition-art.js';
import { hasRelic } from './relics.js';
import { text } from './type.js';
const deck={left:-80,right:208,y:-48};
const rooms={
  127:{palette:['191d2c','333c49','6e7169','a6aa8b','e0cda0'],kind:'village',nodes:[
    [-112,0,'Осмотреть первый дом','На пороге следы глины. Они уходят к верхним домам.'],
    [48,0,'Осмотреть пустой дом','Следы здесь обрываются. Вернись к верхней улице.'],
    [-32,-48,'Осмотреть дом ткача','Нить на пороге ведёт к последнему дому справа.'],
    [160,-48,'Осмотреть последний дом','За ткацкой рамой найден старый очаг. Выход слева.']]},
  128:{palette:['1e1b2b','43394c','78647a','bc9c95','ead8ac'],kind:'library',nodes:[
    [-112,0,'Прочесть запись','Гримуар наверху, на полке со знаком полумесяца.'],
    [48,0,'Осмотреть нижнюю полку','Здесь летописи. Полумесяц ищи на верхнем ярусе.'],
    [-32,-48,'Осмотреть полку с ромбом','Каталог указывает дальше вправо, к полумесяцу.'],
    [160,-48,'Осмотреть гримуар','Гримуар осмотрен на месте. Выход внизу слева.']]},
  129:{palette:['211d2b','49414b','817477','b6a18b','ecd3a0'],kind:'tomb',nodes:[
    [-112,0,'Прочесть надпись','Две черты над верхним проходом ведут к камере.'],
    [48,0,'Осмотреть боковую нишу','Одна черта: боковой коридор. Вернись к развилке.'],
    [-32,-48,'Сверить знак прохода','Две черты совпадают с надписью. Камера справа.'],
    [160,-48,'Осмотреть погребальную камеру','Камера найдена. Путь назад открыт, выход слева.']]},
  131:{palette:['171e2d','343749','697e88','9bd2c9','d7ead6'],kind:'colony',nodes:[
    [-112,0,'Осмотреть светящиеся грибы','Голубые шляпки отмечают верхнюю тропу.'],
    [48,0,'Осмотреть заросшую тропу','В тумане нет огней. Голубая тропа осталась выше.'],
    [-32,-48,'Осмотреть голубые шляпки','Светящиеся грибы продолжаются вправо, до поляны.'],
    [160,-48,'Осмотреть внутреннюю поляну','Внутренняя поляна найдена. Выход внизу слева.']]},
  133:{palette:['201e29','49404a','7a6a60','b49e7c','dfc8a2'],kind:'den',nodes:[
    [-112,0,'Осмотреть отпечатки','Глубокие отпечатки уходят на верхний уступ.'],
    [48,0,'Осмотреть боковой лаз','Здесь нет отпечатков. Вернись к развилке.'],
    [-32,-48,'Сверить след на уступе','Такие же когти оставили след дальше справа.'],
    [160,-48,'Осмотреть лежанку','Лежанка зверя найдена. Выход внизу слева.']]},
  136:{palette:['211d29','49404a','79685e','b39573','e0c6a0'],kind:'forge',nodes:[
    [-112,0,'Осмотреть рудную выработку','Рудная крошка ведёт к вагонетке на верхнем пути.'],
    [48,0,'Осмотреть тупиковую ветку','Здесь пустые тележки. Рудный след остался выше.'],
    [-32,-48,'Осмотреть рудную вагонетку','От вагонетки шлак ведёт вправо, к горну.'],
    [160,-48,'Осмотреть заброшенный горн','Горн найден. Обратный путь ведёт влево к выходу.']]},
};
const room=s=>rooms[s?.portal?.room];
const progress=s=>Number.isSafeInteger(s.progress)&&s.progress>=0?s.progress&15:0;
export const trailCompleted=s=>!!room(s) && !!(progress(s)&8);
function nearby(s) {
  const data=room(s);
  if(!data || Math.abs(s.vy||0)>1e-7) return -1;
  let index=-1,distance=23;
  data.nodes.forEach(([x,y],i)=>{
    const d=Math.abs(s.x-x);
    if(Math.abs(s.y-y)<1e-6 && d<distance) {index=i;distance=d;}
  });
  return index;
}

export function trailPrompt(s) {
  const i=nearby(s);
  return trailClue(s,i);
}
export function trailClue(s,i) {
  if(i<0 || !room(s)) return null;
  const node=room(s).nodes[i];
  return progress(s)&(1<<i)?node[3]:'E · '+node[2];
}

import { walkingRate } from './vitals.js';
import { jumpVelocity } from './mimic-loot.js';
export function tickTrailRoom(s,input,dt,h,runRate=1) {
  if(!room(s)||!Number.isFinite(dt)||dt<=0) return;
  const dir=+!!input.right-+!!input.left;
  if(!Number.isFinite(s.x)) s.x=-176;
  if(!Number.isFinite(s.y)||s.y>0) s.y=0;
  if(!Number.isFinite(s.vy)) s.vy=0;
  const supported=s.y===0 || s.y===deck.y && s.x>=deck.left && s.x<=deck.right;
  if(input.jump && supported && !s.vy) s.vy=jumpVelocity(h,-300);
  const steps=Math.min(240,Math.ceil(dt*120)),step=dt/steps;
  for(let i=0;i<steps;i++) {
    s.x=Math.max(-224,Math.min(224,s.x+dir*140*walkingRate(h,!s.vy)*(!s.vy?runRate:1)*step));
    const old=s.y;
    s.vy+=780*step;
    let next=old+s.vy*step;
    if(!input.down && s.vy>=0 && old<=deck.y && next>=deck.y && s.x>=deck.left && s.x<=deck.right) {
      next=deck.y;s.vy=0;
    }
    if(next>=0) {next=0;s.vy=0;}
    s.y=next;
  }
  if(input.press && input.use) {
    const i=nearby(s);
    if(i>=0) {
      s.progress=progress(s)|(1<<i);
      return i;
    }
  }
}

function brick(b,x,y,w,h,p) {
  b.r(x,y,w,h,p[1]);
  for(let row=0;row<h;row+=8)for(let col=-(row%16?7:0);col<w;col+=15) {
    const left=Math.max(0,col),right=Math.min(w,col+13);
    if(right<=left)continue;
    b.r(x+left,y+row+1,right-left,Math.min(6,h-row-1),p[2]);
    b.r(x+left,y+row+1,right-left,1,p[3]);
  }
}
function arch(b,x,y,p,wide=20) {
  brick(b,x-wide,y-35,7,35,p);brick(b,x+wide-7,y-35,7,35,p);
  b.poly(p[1],x-wide,y-35,x-wide+8,y-45,x+wide-8,y-45,x+wide,y-35);
  b.line(x-wide+5,y-35,x-wide+10,y-41,p[3]);b.line(x-wide+10,y-41,x+wide-10,y-41,p[3]);
}
function footprints(b,x,y,p,count=5) {
  for(let i=0;i<count;i++) {
    const u=x+i*9,v=y-(i%2?1:4);
    b.oval(u,v,2,1,p[3]);b.p(u+2,v-2,p[3]);b.p(u,v-3,p[3]);
  }
}
function house(b,x,y,p,goal,found) {
  brick(b,x-25,y-37,50,37,p);
  b.poly(p[1],x-31,y-36,x-20,y-49,x+17,y-49,x+31,y-36);
  b.line(x-20,y-47,x+17,y-47,p[3]);
  b.r(x-7,y-24,14,24,p[0]);b.r(x-4,y-22,8,20,goal&&found?p[2]:p[1]);
  for(const u of [-18,13]) {b.r(x+u,y-27,6,8,p[0]);b.r(x+u+2,y-26,1,6,p[3]);}
  b.r(x-10,y-2,20,2,p[3]);
  if(goal) {
    b.r(x+11,y-14,9,10,p[1]);b.line(x+11,y-14,x+20,y-4,p[3]);b.line(x+20,y-14,x+11,y-4,p[3]);
    if(found) {b.r(x-5,y-11,10,9,p[2]);b.r(x-3,y-7,6,5,p[0]);b.r(x-6,y-12,12,2,p[3]);}
  }
}
function bookshelf(b,x,y,p,moon,found=false) {
  b.r(x-22,y-42,44,42,p[1]);
  for(const row of [-42,-28,-14]) {
    b.r(x-20,y+row,40,12,p[0]);
    for(let i=0;i<8;i++) {const h=6+i%3*2;b.r(x-18+i*5,y+row+12-h,3,h,i%2?p[2]:p[3]);b.p(x-17+i*5,y+row+13-h,p[4]);}
    b.r(x-22,y+row+12,44,2,p[3]);
  }
  if(moon) {b.oval(x,y-49,4,4,p[4]);b.oval(x+2,y-51,3,3,p[0]);}
  else b.poly(p[3],x,y-53,x+4,y-49,x,y-45,x-4,y-49);
  if(found) {b.poly(p[4],x-12,y-9,x-1,y-13,x,y-5,x-11,y-2);b.poly(p[3],x,y-5,x+1,y-13,x+12,y-9,x+11,y-2);}
}
function mushroom(b,x,y,p,lit,t) {
  b.r(x-1,y-15,3,15,p[2]);b.oval(x,y-17,12,6,p[1]);b.oval(x,y-18,10,4,lit?p[3]:p[2]);
  b.r(x-8,y-17,16,1,p[4]);
  for(const u of [-5,2,6])b.p(x+u,y-20,p[4]);
  if(lit)b.glow(x,y-16,28,'78c5c3',.16);
  for(let i=0;i<4;i++)b.p(x-16+i*11,y-30-Math.round(5*Math.sin(t*.4+i)),lit?p[3]:p[2]);
}
function ore(b,x,y,p) {
  for(let i=0;i<5;i++) {const u=x-20+i*9;b.poly(p[2],u,y,u-3,y-8-i%2*4,u+4,y-13,u+8,y-2);b.line(u,y-7,u+3,y-10,p[3]);}
}

export function drawTrailRoom(b,s,t=0) {
  const data=room(s);if(!data)return;
  const p=data.palette,center=Math.floor(b.w/2),floor=Math.floor(b.h/2)+64;
  drawInterior(b,s.portal.room,center,floor);
  b.r(center-232,floor,464,4,p[2]);
  b.r(center-232,floor,464,2,p[3]);
  for(const u of [-76,64,200]) {
    const x=center+u;
    for(const d of [-1,1]) {
      if(u===-76 && d<0 || u===200 && d>0)continue;
      b.line(x,floor-19,x+21*d,floor-40,p[1],5);
      b.line(x,floor-21,x+18*d,floor-39,p[2]);
    }
    b.r(x-6,floor-6,13,6,p[1]);b.r(x-6,floor-6,13,1,p[2]);
  }
  brick(b,center+deck.left,floor+deck.y,deck.right-deck.left,8,p);
  for(const x of [-76,64,200]) {b.r(center+x-3,floor-40,7,36,p[1]);b.r(center+x-2,floor-40,1,34,p[2]);}
  // Small ledge teeth expose the jump route without adding a new control.
  for(const x of [-91,-85,-79])b.r(center+x,floor-4-(x+91)*3,4,3,p[3]);
  data.nodes.forEach(([u,v],i)=>drawTrailNode(b,s,i,center+u,floor+v,t));
  const notice=s.relicNotice,i=nearby(s);
  const hint=notice && t<notice.until ? notice.message :
    hasRelic(s,i) && progress(s)&(1<<i) ? 'E · Забрать реликвию' : '';
  if(hint)text(b,hint,center,b.h-48,'ffdc79',.5,1,2);
  // The continuous rail and paired clues connect the lower fork to the deck.
  if(data.kind==='colony')for(const x of [-72,-8,56,120])mushroom(b,center+x,floor-48,p,true,t+x*.01);
  if(data.kind==='village'||data.kind==='den')footprints(b,center-80,floor-48,p,24);
  if(data.kind==='forge')for(const v of [-8,-4])b.line(center-80,floor-48+v,center+202,floor-48+v,p[2]);
}


export function drawTrailNode(b,s,i,x,y,t) {
  const data=room(s);
  if(!data)return;
  const p=data.palette,goal=i===3,found=trailCompleted(s);
  if(data.kind==='village') {
    house(b,x,y,p,goal,found);if(i!==1)footprints(b,x-24,y,p,5);
  } else if(data.kind==='library') {
    if(i===0) {b.r(x-13,y-16,26,3,p[3]);b.r(x-2,y-13,4,13,p[2]);b.poly(p[4],x-9,y-18,x,y-21,x+9,y-18,x,y-15);}
    else bookshelf(b,x,y,p,goal,goal&&found);
  } else if(data.kind==='tomb') {
    arch(b,x,y,p,goal?26:21);
    if(goal) {brick(b,x-19,y-18,38,17,p);b.r(x-15,y-20,30,3,found?p[4]:p[3]);}
    for(let j=0;j<(i===1?1:2);j++)b.r(x-5+j*7,y-40,3,7,p[4]);
  } else if(data.kind==='colony') {
    mushroom(b,x,y,p,i!==1,t);if(goal){mushroom(b,x-22,y,p,true,t+1);mushroom(b,x+22,y,p,true,t+2);}
    if(i===1)for(let j=0;j<7;j++)b.oval(x-28+j*9,y-25+Math.round(Math.sin(t*.3+j)*4),10,4,p[1]);
  } else if(data.kind==='den') {
    arch(b,x,y,p,goal?28:21);
    if(goal) {b.oval(x,y-3,23,6,p[2]);for(let j=0;j<6;j++)b.line(x-20+j*7,y-6,x-14+j*7,y-2,found?p[4]:p[3]);}
    else {b.line(x-13,y-18,x-9,y-25,p[2]);b.line(x-7,y-18,x-3,y-25,p[2]);}
    if(i!==1)footprints(b,x-24,y,p,5);
  } else {
    if(goal) {
      brick(b,x-22,y-38,44,38,p);brick(b,x+7,y-58,12,20,p);
      b.poly(p[0],x-13,y-4,x-13,y-19,x-7,y-27,x+7,y-27,x+13,y-19,x+13,y-4);
      b.r(x-10,y-4,20,2,found?p[4]:p[2]);b.r(x-30,y-9,14,4,p[3]);b.r(x-26,y-5,5,5,p[2]);
    } else if(i===0)ore(b,x,y,p);
    else {b.poly(p[2],x-19,y-17,x+19,y-17,x+14,y-5,x-14,y-5);b.r(x-20,y-18,40,3,p[3]);for(const u of [-12,12])b.oval(x+u,y-3,3,3,p[1]);if(i===2)ore(b,x,y-16,p);}
    if(i!==1)for(let j=0;j<4;j++)b.r(x-20+j*11,y-1,3,1,p[3]);
  }
  if(hasRelic(s,i)){
    const u=x+15,v=y-17-Math.round(2*Math.sin(4*t));
    b.line(u-2,v,u+2,v,'ffdc79');b.line(u,v-3,u,v+3,'ffdc79');b.p(u,v,'ffffff');
  }
  if(progress(s)&(1<<i)) {b.p(x-3,y-5,p[4]);b.p(x-2,y-4,p[4]);b.line(x-1,y-5,x+3,y-9,p[4]);}
}
