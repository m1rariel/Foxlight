import { random } from './art.js';
import { RARITIES } from './rarity.js';
import { hash } from './strata.js';

export const bonuses={hp:'+5 HP',stamina:'+5 вын.',attack:'+5% скорость атак',walk:'+5% ходьба'};
const powers={
  4:'Голод · убийство лечит 5 HP раз в 3 с',
  5:'Оскал · клавиша запятой · двойная дальность раз в 12 с',
  6:'Живая пасть · ударь раненого, затем X за 2 с притянет врага',
};
function shuffle(list,rng) {
  for(let i=list.length-1;i>0;i--) {
    const j=Math.floor(rng()*(i+1));
    [list[i],list[j]]=[list[j],list[i]];
  }
  return list;
}

// A stale save counter must not make the next pickup invalidate the backpack.
function nextIndex(g) {
  const limit=Number.MAX_SAFE_INTEGER;
  const start=Number.isSafeInteger(g.fangCount) && g.fangCount>=0 && g.fangCount<limit ? g.fangCount : 0;
  let index=start;
  const used=new Set();
  function visit(stack) {
    const id=stack?.instanceId;
    if(typeof id!=='string' || !id.startsWith('fang:')) return;
    const n=Number(id.slice(5));
    if(!Number.isSafeInteger(n) || n<0 || n>=limit) return;
    used.add(n);
    if(n>=index) index=n+1;
  }
  g.pack?.cells.forEach(visit);
  g.coopHost?.pack?.cells.forEach(visit);
  for(const guest of g.guests??[])guest.pack?.cells.forEach(visit);
  for(const profile of Object.values(g.coopProfiles??{})) {
    if(Array.isArray(profile?.inventory?.cells))profile.inventory.cells.forEach(visit);
  }
  for(const chest of g.chests??[]) chest.slots.forEach(visit);
  for(const decor of g.decor??[]) visit(decor.display);
  for(const drop of g.coinDrops??[]) visit(drop.fang);
  if(index===limit) {
    index=start;
    while(used.has(index)) index=index===limit-1 ? 0 : index+1;
  }
  return index;
}

// Shuffle each set of seven independently of combat rolls and animation frames.
export function nextFang(g, counter=g) {
  const index=nextIndex(g), seed=g.mapSpec?.seed??115;
  const rng=random(hash(seed,Math.floor(index/7),0x39));
  const tier=shuffle([...RARITIES],rng)[index%7];
  const pool=shuffle(Object.keys(bonuses),random(hash(seed,index,0x3901)));
  counter.fangCount=index+1;
  return {item:'fangBlade',count:1,instanceId:'fang:'+index,rarity:tier.id,
    properties:pool.slice(0,tier.bonusCount).map(id=>({id,value:5})),flags:{...tier.flags}};
}
export function isFang(c) {
  return c?.item==='fangBlade' && c.count===1 && typeof c.instanceId==='string' &&
    /^fang:[0-9]{1,16}$/.test(c.instanceId) && Number.isInteger(c.rarity) &&
    Array.isArray(c.properties) && c.properties.length===RARITIES[c.rarity]?.bonusCount &&
    c.properties.every(p=>p?.value===5 && typeof p.id==='string' && Object.hasOwn(bonuses,p.id)) &&
    new Set(c.properties.map(p=>p.id)).size===c.properties.length;
}

export function fangDescription(c) {
  const extra=c.properties.map(p=>bonuses[p.id]).join(' ');
  return [RARITIES[c.rarity].name,extra || 'Без бонусов',powers[c.rarity] || ''];
}

export function savedFang(save) {
  if (!save.equippedFangId || ![save.gear?.mainHand,save.gear?.offHand].includes('fangBlade')) return;
  return Array.isArray(save.inventory?.cells) && save.inventory.cells.find(c=>c?.instanceId===save.equippedFangId && isFang(c));
}

export const fangBonus=(h,id)=>h?.fang?.properties?.some(p=>p.id===id);
export function syncFang(g) {
  const h=g.h;
  const slot=['mainHand','offHand'].find(k=>g.gear[k]==='fangBlade');
  const c=slot && g.pack.cells.find(c=>c?.item==='fangBlade' && c.instanceId===g.equippedFangId);
  if (slot && !c) delete g.gear[slot];
  if (!c?.instanceId) delete g.equippedFangId;
  if (h.fang?.instanceId!==c?.instanceId) delete h.maw;
  if (isFang(c)) {
    h.fang=c;
    h.fangTier=c.rarity;
  } else {
    delete h.fang;
    delete h.fangTier;
  }
}

const timers={hungerCooldown:3,biteCooldown:12,pullCooldown:8,maw:2};
export function restoreFang(g,save) {
  if (Number.isSafeInteger(save.fangCount) && save.fangCount>0) g.fangCount=save.fangCount;
  const fang=savedFang(save);
  if(fang) {
    g.equippedFangId=fang.instanceId;
    g.h.fang=fang;
  }
  for(const [key,max] of Object.entries(timers)) {
    const t=save.fangTimers?.[key];
    if(Number.isFinite(t) && t>0 && t<=max && (key!=='maw'||fang?.rarity===6)) g.h[key]=t;
  }
}
export function fangDelta(g) {
  const active=Object.keys(timers).filter(k=>g.h[k]>0);
  return {...(g.fangCount && {fangCount:g.fangCount}),
    ...(g.equippedFangId && {equippedFangId:g.equippedFangId}),
    ...(active.length && {fangTimers:Object.fromEntries(active.map(k=>[k,g.h[k]]))})};
}
export function tickFang(h,dt) {
  for(const key in timers) if(h[key]>0) {
    h[key]-=dt;
    if(h[key]<1e-9) delete h[key];
  }
}
