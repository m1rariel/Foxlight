import { duel } from './boss-duels.js';
import { riteFrame } from './boss-rites.js';

// Stable save indices. Each arena has its own rotation, independent of phase.
const kinds=['native','melee','rush','wave','rain','split','bolt','burst'];
const books={
  valley:{
    order:[0,1,3,2,4,6,5,7],hand:64,charge:118,spread:78,
    names:['Удар корней','Дубовый кулак','Натиск исполина','Вал корней','Град желудей','Терновая стена','Шип','Разлом земли'],
  },
  mushroom:{
    order:[0,5,6,1,7,4,2,3],hand:56,charge:106,spread:66,
    names:['Облако спор','Оплеуха','Грибной наскок','Грибница','Споровый дождь','Ложные шляпки','Летучая спора','Взрыв грибницы'],
  },
  desert:{
    order:[0,7,2,6,3,5,1,4],hand:72,charge:152,spread:90,
    names:['Песчаная буря','Царский удар','Натиск дюн','Бархан','Камнепад','Песчаные столбы','Песчаное копьё','Вихрь песка'],
  },
  frost:{
    order:[0,2,4,1,3,7,6,5],hand:70,charge:176,spread:72,
    names:['Морозное дыхание','Удар лапой','Скольжение','Лавина','Град сосулек','Ледяные пики','Осколок льда','Трещины льда'],
  },
  jungle:{
    order:[0,3,1,5,2,4,7,6],hand:82,charge:130,spread:84,
    names:['Удар лозы','Хлёст лозой','Бросок лианы','Ползучие плети','Ядовитый ливень','Капкан лоз','Ядовитый шип','Колючий цветок'],
  },
  crystal:{
    order:[0,6,5,7,4,1,3,2],hand:60,charge:144,spread:64,
    names:['Блик','Удар хвостом','Бросок змея','Гранёная волна','Хрустальный град','Зеркальные призмы','Луч призмы','Раскол зеркала'],
  },
  depths:{
    order:[0,1,7,4,3,2,5,6],hand:76,charge:110,spread:96,
    names:['Столб пепла','Каменный кулак','Таран титана','Вал огня','Огненный дождь','Гейзеры лавы','Уголёк','Извержение'],
  },
  sky:{
    order:[0,4,5,2,6,3,7,1],hand:68,charge:164,spread:74,
    names:['Затмение','Удар крылом','Пикирование','Порыв ветра','Звездопад','Солнечные столпы','Падающая звезда','Кольцо света'],
  },
};
export function nextPattern(m) {
  const {order}=books[m.arena];
  return order[(order.indexOf(m.pattern??0)+1)%order.length];
}
const clamp=t=>Math.max(0,Math.min(1,t));
const smooth=t=>clamp(t)**2*(3-2*clamp(t));
const mix=(from,to,t)=>from+(to-from)*t;
const zone=(x,r,high,low=0)=>({left:x-r,right:x+r,low,high});
const sweep=(a,b,r,high,low=0)=>({left:Math.min(a,b)-r,right:Math.max(a,b)+r,low,high});
const direction=(m,home)=>m.target>home?1:-1;

// Stay on the same platform even if the second phase starts halfway through a rush.
export function platformX(arena,x) {
  const min=arena==='depths'?78:arena==='valley'||arena==='crystal'?64:-200;
  return Math.max(min,Math.min(200,x));
}
function destination(m,home) {
  const distance=Math.min(books[m.arena].charge,Math.max(58,Math.abs(m.target-home)+24));
  const end=home+direction(m,home)*distance;
  if(m.field)return Math.min(196,Math.max(m.arena==='depths'?80:-196,end));
  return platformX(m.arena,end);
}
function windupX(m,home,dir){
  const x=home-16*dir;
  return m.field?Math.min(202,Math.max(m.arena==='depths'?78:-202,x)):x;
}
export function patternPosition(m,home,active,t) {
  const dir=direction(m,home);
  if(m.pattern===2) {
    const launch=windupX(m,home,dir);
    if(!active)return mix(home,launch,smooth(t));
    const end=destination(m,home);
    return t<.55?mix(launch,end,smooth(t/.55)):mix(end,home,smooth((t-.55)/.45));
  }
  if(m.pattern===1)return home-dir*10*(active?0:Math.sin(Math.PI*t));
  // Spells keep the caster near its starting point while the hazard moves.
  return home-dir*8*Math.sin(Math.PI*(active?.625+.375*t:.625*t));
}

function hazards(m,home,active,t) {
  const {arena:id,target:x}=m,dir=direction(m,home);
  const {hand,spread}=books[id];
  switch(m.pattern) {
    case 1:{
      const reach=hand*(active?1-.6*smooth((t-.35)/.65):1);
      // A hand follows its shoulder through the swing. Only its facing
      // locks at the start of the tell, unlike a projectile's launch point.
      const body=m.field?.x??home,lift=Math.round(-(m.field?.y??0));
      return [sweep(body,body+dir*reach,9,lift+(id==='jungle'?26:32),lift)];
    }
    case 2:{
      const r=id==='depths'?30:22;
      const lift=Math.round(-(m.field?.y??0));
      return [active?zone(patternPosition(m,home,true,t),r,30+lift,lift):
        sweep(windupX(m,home,dir),destination(m,home),r,30+lift,lift)];
    }
    case 3:{
      const sides=['valley','depths','crystal'].includes(id)?[-1,1]:[dir];
      const r=id==='frost'?26:18;
      return sides.map(side=>active?zone(mix(home,side*218,t),r,22):sweep(home,side*218,r,22));
    }
    case 4:{
      const offsets=['frost','sky'].includes(id)?[-2,-1,0,1,2]:[-1,0,1];
      return offsets.map(i=>{
        const center=x+i*spread,r=id==='depths'?20:15;
        if(!active)return zone(center,r,120);
        const delay=id==='sky'?(i+2)*.07:Math.abs(i)*.08;
        const low=96*(1-clamp((t-delay)/.66)**2);
        return zone(center,r,low+24,low);
      });
    }
    case 5:{
      const offsets=['mushroom','crystal'].includes(id)?[-2,-1,1,2]:[-1,1];
      return offsets.map(i=>zone(x+i*spread,id==='jungle'?24:18,
        active?100*smooth((t+.1)/.4):100));
    }
    case 6:{
      const end=Math.max(-218,Math.min(218,x+dir*48));
      const shots=['mushroom','jungle','crystal'].includes(id)?[0,.25]:[0];
      return shots.filter(delay=>active?t>=delay:!delay).map(delay=>{
        const r=id==='desert'?16:11;
        return active?zone(mix(home,end,(t-delay)/(1-delay)),r,32,8):sweep(home,end,r,32,8);
      });
    }
    case 7:{
      const radius=spread+(id==='desert'?28:0);
      return [-1,1].map(side=>active?zone(x+side*radius*t,18,24):sweep(x,x+side*radius,18,24));
    }
    default:return [id==='desert'?zone(x,50,140):zone(x,30,32)];
  }
}

// Teach one rule on the second or third beat, before combining them after the turn.
const opening={valley:3,mushroom:5,desert:7,frost:4,jungle:3,crystal:6,depths:7,sky:5};
export function patternFrame(m,home,visible,active,progress) {
  const index=m.pattern??0;
  const special=index>=3 && (m.phase===2 || opening[m.arena]===index)
    ? duel(m,home,active,progress)??riteFrame(m,home,active,progress) : null;
  const zones=visible?(special?.zones??hazards(m,home,active,progress)).filter(z=>z.left<218 && z.right>-218):[];
  return {kind:kinds[index],name:books[m.arena].names[index],...special,zones,active,progress};
}
