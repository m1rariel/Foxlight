import { runSpeed } from './mob-tactics.js';
import { layout } from './dungeon-plans.js';
import { shielded } from './vitals.js';
import { heroNumber } from './combat-numbers.js';
import { tickBreath, airCapacity } from './breath.js';
import { contactFluid } from './water.js';

export const railStart=256,railEnd=1620;
// A save may capture momentum after a bonus expires. Bound the launch
// speed by six jewels, food and potion, the Fang and athletics.
export const maxSlide=runSpeed*(1+.6+.15)*1.05*1.1;
const maxGlide=maxSlide*1.35;
const clamp=(v,min,max)=>Number.isFinite(v)?Math.max(min,Math.min(v,max)):min;
const point=(kind,x,y,w,label='',active=false)=>({kind,x,y,w,label,active});
const area=(kind,x,y,w,h,active=true,warning=false)=>({kind,x,y,w,h,active,warning});
export const overlaps=(s,r)=>Math.abs(s.x-r.x)<r.w/2+5;
export const touchesHazard=(s,r)=>r.active && overlaps(s,r) && s.y>r.y && s.y-30<r.y+r.h;
const plots={
  blue:['beacon',[[246,0],[882,32],[1920,-32]]],
  gold:['scale',[[587,96],[767,-176]]],
  127:['house',[[269,0],[641,-32],[1310,32]]],
  128:['book',[[327,0],[1060,0],[578,-136]]],
  131:['spring',[[357,32],[614,-96],[906,-192]]],
  133:['tracks',[[343,80],[742,200],[1179,120]]],
  136:['anvil',[[1570,40]]],
};
const numerals=['I','II','III'];
const pairs=[[363,0,1248,48],[1400,48,857,-128],[504,160,358,0],[989,144,1220,48]];
export function features(s,id) {
  const t=s.elapsed??0,items=[];
  if(plots[id]){
    const [kind,places]=plots[id];
    places.forEach(([x,y],i)=>{
      const label=id===127?['','✦',''][i]:numerals[i];
      items.push({...point(kind,x,y,kind==='house'?66:kind==='spring'?74:48,label,!!(s.seals&(1<<i))),i});
    });
  }
  switch(id) {
    case 'green': {
      const travel=Math.max(0,Math.min(1,1.3*Math.sin(t*.91)+.5));
      items.push(point('lift',742,128-264*travel,116));break;
    }
    case 'black':
      pairs.forEach(([x,y,u,v],i)=>{
        items.push({...point('rift',x,y,42,String(i+1)),to:[u,v]});
        if(i<2)items.push({...point('rift',u,v,42,String(i+1)),to:[x,y]});
      });break;
    case 126:items.push(point('cart',s.railX??railStart,0,46,'',!!s.railDir));break;
    case 129:
      for(const [i,x] of [420,705,1030,1330,1680].entries()){
        const phase=(t+i*.54)%2.4;
        items.push(area('spikes',x,layout(id).ground[Math.floor(x/64)]-21,64,21,phase>1.55,phase>1&&phase<=1.55));
      }
      break;
    case 130:
      items.push(area('water',480,-16,448,160),area('water',1152,-16,512,192),
        area('sluice',480,-126,54,190),area('sluice',1090,-126,48,211),area('sluice',1248,-126,48,180));
      break;
    case 132:
      for(const [x,y,w] of [[448,-32,384],[896,32,384],[1344,96,384],[1760,32,320],[2112,-32,256]])
        items.push(area('ice',x,y,w,12));
      break;
    case 134:items.push(point('orbit',575+153*Math.sin(t*.86),-68+148*Math.cos(t*.86),124));break;
    case 135:
      items.push(area('wind',325,-155,113,195),area('wind',595,-255,116,335),area('wind',953,-365,135,405));break;
    case 136:
      for(const [i,x] of [374,1100,1370].entries()){
        const phase=(t+i*.61)%2.8;
        items.push(area('press',x,-112,48,s.seals?20:phase>2?112:phase>1.42?52:24,!s.seals&&phase>2,!s.seals&&phase>1.42&&phase<=2));
      }
      break;
    case 137:
      for(const [i,[x,w]] of [[512,256],[1056,320],[1600,256]].entries()){
        const y=38+38*Math.cos(t*1.6+i*2);
        items.push(area('lava',x,y,w,80-y,true,y<22));
      }
  }
  return items;
}

export function open(s,id) {
  if(id==='purple')return !!s.enemies?.length&&s.enemies.every(m=>m.hp<=0);
  const mask={blue:7,gold:3,127:2,128:7,133:7,136:1}[id];
  return !mask||(s.seals&mask)===mask;
}

const near=(s,r)=>s.grounded&&Math.abs(s.y-r.y)<2&&overlaps(s,r);
const labels={house:'Осмотреть дом',book:'Прочесть том',rift:'Пройти через разлом',beacon:'Зажечь маяк',cart:'Ехать',anvil:'Запустить горн'};
export function prompt(s,id) {
  if(s.railDir)return 'E · Сойти с вагонетки';
  if(s.notice && s.elapsed<s.notice.until)return s.notice.text;
  const r=features(s,id).find(r=>labels[r.kind]&&near(s,r));
  if(r)return 'E · '+labels[r.kind]+(r.label?' '+r.label:'');
  if(id==='blue'&&s.until>s.elapsed&&!open(s,id))return 'Маяки · осталось '+Math.ceil(s.until-s.elapsed)+' с';
  if(id==='purple')return 'Стражи · '+(s.enemies?.filter(m=>m.hp>0).length??0)+'   X · Удар   Shift · Блок';
  if(open(s,id)&&plots[id]&&id!==131)return 'Путь открыт · к двери';
  return layout(id).goal;
}

function notify(s,text){s.notice={text,until:s.elapsed+2};}
export function operate(s,id,items) {
  if(s.railDir){s.railDir=0;return;}
  const r=items.find(r=>labels[r.kind]&&near(s,r));
  if(!r)return;
  switch(r.kind){
    case 'rift':
      [s.x,s.y]=r.to;s.vy=0;break;
    case 'cart':
      s.railDir=r.x>950?-1:1;s.x=r.x;break;
    case 'house':
      s.seals|=1<<r.i;
      notify(s,['Следы нити идут к дому со звездой','Дом ткача · путь по крышам открыт','Ищи дом ткача слева'][r.i]);break;
    case 'anvil':s.seals=1;notify(s,'Горн зажжён · прессы остановлены');break;
    case 'book':case 'beacon':
      if(open(s,id))break;
      if(s.seals!==(1<<r.i)-1){
        if(r.kind==='book')s.seals=0;
        notify(s,r.kind==='book'?'Порядок нарушен · начни с I':'Зажигай маяки от I до III');
        break;
      }
      if(id==='blue'&&!r.i)s.until=s.elapsed+16;
      s.seals|=1<<r.i;
      notify(s,open(s,id)?'Путь открыт':r.label+' · дальше '+numerals[r.i+1]);break;
  }
}

// Only the state of this visit crosses the door. The clocks stop inside the hall.
export function saveMechanisms(s){
  const {elapsed,until,seals,railX,railDir,glide,trapDelay}=s;
  return {elapsed,until,seals,railX,railDir,glide,trapDelay};
}
export function restoreMechanisms(s,raw){
  raw ??= {};
  s.elapsed=clamp(raw.elapsed,0,1e9);
  s.seals=Number.isInteger(raw.seals)?raw.seals&7:0;
  s.until=clamp(raw.until,0,s.elapsed+16);
  s.railX=clamp(raw.railX,railStart,railEnd);
  s.railDir=raw.railDir===1||raw.railDir===-1?raw.railDir:0;
  s.glide=Number.isFinite(raw.glide)?clamp(raw.glide,-maxGlide,maxGlide):0;
  s.trapDelay=clamp(raw.trapDelay,0,1);
}

export function advanceMechanisms(s,id,dt,input) {
  const prev=id==='green'||id===134?features(s,id)[0]:null;
  s.elapsed+=dt;
  if(id==='blue'&&s.until<=s.elapsed&&s.seals&&s.seals!==7){
    s.seals=0;notify(s,'Время вышло · начни с первого маяка');
  }
  const items=features(s,id);
  if(prev&&near(s,prev)&&!input.down){
    s.x+=items[0].x-prev.x;s.y=items[0].y;
  }
  if(id===126&&s.railDir){
    s.railX=clamp(s.railX+s.railDir*260*dt,railStart,railEnd);
    s.x=s.railX;s.y=0;s.vy=0;s.grounded=true;
    if(s.railX===railStart||s.railX===railEnd)s.railDir=0;
  }
  return items;
}

let pool;
export function dungeonWater(){
  if(!pool){
    const cells=new Map();
    for(const r of features({},130))if(r.kind==='water')
      for(let x=r.x-r.w/2;x<r.x+r.w/2;x+=16)for(let y=r.y;y<r.y+r.h;y+=16)
        cells.set(x+','+y,[x,y]);
    pool={cells};
  }
  return pool;
}
export function hazard(g,s,id,items,dt){
  s.trapDelay=Math.max(0,s.trapDelay-dt);
  let damage=0;
  if(id===130){
    const h={...g.h,x:s.x,y:s.y,airSeconds:g.h.airSeconds??airCapacity};
    const local={h,t:g.t,water:dungeonWater()};
    tickBreath(local,dt);
    g.h.airSeconds=h.airSeconds;
    if(local.lastBubbleAt!==undefined)g.lastBubbleAt=local.lastBubbleAt;
    damage=contactFluid(local,dt);
  }
  for(const r of items){
    if(near(s,r)){
      if(r.kind==='scale')s.seals|=1<<r.i;
      if(r.kind==='tracks'&&s.seals===(1<<r.i)-1){
        s.seals|=1<<r.i;
        notify(s,s.seals===7?'След привёл к логову':'След найден · '+(r.i+1)+' из 3');
      }
    }
    if(!s.trapDelay&&['spikes','press','lava'].includes(r.kind)&&touchesHazard(s,r)){
      damage=r.kind==='lava'?5:8;s.trapDelay=.6;
    }
  }
  if(damage){
    const loss=shielded(g.h,damage);
    g.h.hp=Math.max(0,g.h.hp-loss);
    g.heroHitAt=g.t;heroNumber(g,loss,'periodic');
  }
}
