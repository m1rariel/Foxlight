import { grantVictoryLoot } from './victory-loot.js';
import { miniHP } from './combat-scale.js';
import { award } from './progression.js';
import { createMiniBoss, inMiniArena } from './mini-boss.js';
import { rememberDefeat } from './boss-exit.js';
import { enemyCoins } from './mimic-loot.js';
import { landscapeAt } from './biomes.js';
import { blocked, solid } from './terrain.js';
import { filled } from './water.js';
import { BEACON } from './valley.js';
import { enemyHealth, rulesFor } from './difficulty.js';

const regions=['valley','mushroom','desert','frost','jungle','crystal','depths','sky'];
function generate(g) {
  const sites=[];
  const {map}=g;
  function trySite(biome,x,y,stepped) {
    if(Math.abs(x-BEACON)<258 || x>=-160 && x<=430 || landscapeAt(g,x,y-1)!==biome ||
       !solid(g,x,y) || blocked(g,x,y) || filled(g,x,y-1) ||
       [g.greenPortal,g.recipeSites.cache,...g.workshopSites].some(p=>p && Math.hypot(x-p.x,y-p.y)<72))return false;
    for(const offset of [48,-48,32,-32]) {
      const site={biome,x,y,offset};
      if(stepped)site.stepped=true;
      const m=createMiniBoss(g,site);
      if(!m || landscapeAt(g,m.x,m.y-1)!==biome || m.x!==x+offset || Math.abs(m.y-y)>16 || filled(g,m.x,m.y-1))continue;
      if(biome==='crystal' && !Array.from({length:9},(_,i)=>solid(g,m.x-16*(1+i),m.y-18) || solid(g,m.x+16*(1+i),m.y-18)).some(Boolean))continue;
      sites.push(site);
      return true;
    }
    return false;
  }
  for(const biome of regions) {
    if(['crystal','depths','sky'].includes(biome)) {
      const [start,end]=biome==='sky'?[-24,-13]:biome==='depths'?[83,map.bottom/16-1]:[27,100];
      function caveSite(stepped) {
        for(let row=start;row<=end;row++) for(let i=0;i<(map.east-536)/16;i++) for(const x of [440+i*16,-440-i*16]) {
          if(x<map.west+96)continue;
          const y=row*16;
          if(map.biomeAt(x,y-1)!==biome || map.baseAt(x,y-1,'front') || !map.baseAt(x,y,'front'))continue;
          if(trySite(biome,x,y,stepped) || trySite(biome,x-8,y,stepped))return true;
        }
        return false;
      }
      if(!caveSite(false) && biome==='crystal')caveSite(true);
    } else {
      const dir=['mushroom','frost'].includes(biome)?-1:1;
      function surfaceSite(stepped) {
        for(let x=dir*440;x>map.west+96 && x<map.east-96;x+=dir*8)
          if(map.biomeAt(x,0)===biome && trySite(biome,x,map.ground(x),stepped))return true;
        return false;
      }
      if(!surfaceSite(false) && (biome==='jungle' || biome==='mushroom'))surfaceSite(true);
    }
  }
  return sites;
}

export function readableMiniSites(map,save) {
  const {miniSites:list,mapSpec}=save;
  if(list===undefined)return true;
  if(!Array.isArray(list) || list.length>regions.length)return false;
  if(!list.length)return true;
  if(save.version!==2 || !(mapSpec?.generatorVersion>=8) || !map.biomeAt)return false;
  const seen=new Set(),world={map,mapSpec,rules:rulesFor(save.rules)};
  for(const p of list){
    if(!regions.includes(p?.biome) || seen.has(p.biome) ||
       !Number.isSafeInteger(p.x) || !Number.isSafeInteger(p.y) ||
       p.x<map.west || p.x>=map.east || p.y<map.top || p.y>=map.bottom ||
       landscapeAt(world,p.x,p.y-1)!==p.biome ||
       (p.offset!==undefined && ![48,-48,32,-32].includes(p.offset)) ||
       (p.stepped!==undefined && (typeof p.stepped!=='boolean' ||
         (p.stepped && !['jungle','mushroom','crystal'].includes(p.biome)))) ||
       (p.hp!==undefined && (!Number.isFinite(p.hp) || p.hp<0 || p.hp>enemyHealth(world,p.hpScale===3?miniHP(p.biome):12))) ||
       (p.swordRemainder!==undefined && (!Number.isInteger(p.swordRemainder) ||
         p.swordRemainder< -500 || p.swordRemainder>499 || !(p.hp>0))))return false;
    seen.add(p.biome);
  }
  return true;
}

function effects(m) {
  const result={};
  if (Number.isFinite(m.arrowPoison) && m.arrowPoison>0 && m.arrowPoison<=1)
    result.arrowPoison=m.arrowPoison;
  if (Number.isFinite(m.chill) && m.chill>0 && m.chill<=1.5) {
    result.chill=m.chill;
    result.chillRate=m.chillRate===.5 ? .5 : .6;
  }
  return result;
}

export function restoreMiniSites(g,save) {
  g.miniWins=new Set();
  g.miniSites=[];
  g.miniHealth=new Map();
  g.miniRemainders=new Map();
  g.miniEffects=new Map();
  if(!(g.mapSpec?.generatorVersion>=8))return;
  if(!save) {g.miniSites=generate(g);return;}
  // The full list passed readableMiniSites before applying any progress.
  for(const p of save.miniSites??[]){
    const {x,y,biome,offset=48}=p;
    const site={x,y,biome,offset};
    if(p.stepped)site.stepped=true;
    g.miniSites.push(site);
    if(p.swordRemainder)g.miniRemainders.set(biome,p.swordRemainder);
    if(p.hp===0)g.miniWins.add(biome);
    else if(p.hp!==undefined) {
      const hp=p.hpScale===3 ? p.hp : Math.ceil(p.hp*enemyHealth(g,miniHP(biome))/enemyHealth(g,12));
      g.miniHealth.set(biome,hp);
      g.miniEffects.set(biome,effects(p));
    }
  }
  resumeNearby(g);
}
function activate(g,site) {
  const boss=createMiniBoss(g,site);
  if(!boss)return false;
  boss.id='miniBoss';
  boss.hp=g.miniHealth.get(site.biome)??boss.hp;
  if(g.miniRemainders.has(site.biome))boss.swordRemainder=g.miniRemainders.get(site.biome);
  Object.assign(boss,g.miniEffects.get(site.biome));
  g.miniEffects.delete(site.biome);
  g.miniHealth.set(site.biome,boss.hp);
  g.miniBoss=boss;
  return true;
}
export function resumeNearby(g) {
  if(!g.miniBoss && !g.miniHealth.size)return;
  const heroes=g.guests?.size ? [g.h,...Array.from(g.guests,p=>p.h)] : [g.h];
  if(g.miniBoss && heroes.every(h=>Math.hypot(g.miniBoss.homeX-h.x,g.miniBoss.homeY-h.y)>400)){
    const {biome,swordRemainder}=g.miniBoss;
    g.miniEffects.set(biome,effects(g.miniBoss));
    if(swordRemainder)g.miniRemainders.set(biome,swordRemainder);
    else g.miniRemainders.delete(biome);
    g.miniBoss=null;
  }
  if(!g.miniBoss && g.miniHealth.size) {
    const site=g.miniSites.find(p=>g.miniHealth.has(p.biome) && heroes.some(h=>Math.hypot(p.x-h.x,p.y-h.y)<240));
    if(site)activate(g,site);
  }
}
export function miniDelta(g) {
  if(!g.miniSites.length)return {};
  return {miniSites:g.miniSites.map(p=>{
    const hp=g.miniWins.has(p.biome)?0:g.miniHealth.get(p.biome);
    // A sub-point strike can change the live remainder without calling damageMini.
    const active=g.miniBoss?.biome===p.biome;
    const remainder=active ? g.miniBoss.swordRemainder : g.miniRemainders.get(p.biome);
    return {...p,hp,hpScale:3,...(hp>0 && remainder && {swordRemainder:remainder}),
      ...(hp>0 && (active ? effects(g.miniBoss) : g.miniEffects.get(p.biome)))};
  })};
}
export function nearbySign(g) {
  if(g.noclip || g.respawn>0 || g.h.hp<=0 || g.h.grab || g.miniBoss)return;
  return g.miniSites?.find(p=>!g.miniWins.has(p.biome) && Math.abs(p.x-g.h.x)<=22 && Math.abs(p.y-g.h.y)<=18);
}
const landingHint='Сначала приземлись у знака';
const arenaHint='Освободи и выровняй площадку у знака';

export function miniSignLabel(g,site) {
  if(!g.h.grounded)return landingHint;
  return createMiniBoss(g,site) ? 'E · Вызвать мини-босса' : arenaHint;
}

export function summonMini(g) {
  const site=nearbySign(g);
  if(!site)return false;
  if(!g.h.grounded)return landingHint;
  if(!activate(g,site))return arenaHint;
  g.used=true;
  return true;
}

export function combatTargets(g) {
  const m=g.miniBoss;
  const burrowing=m?.biome==='desert' && m.phase==='warning' && (m.attack?.kind??'native')==='native';
  return m && !burrowing && inMiniArena(m,g.h)?[...g.slimes,m]:g.slimes;
}
export function damageMini(g,m,power) {
  if(m.hp<=0 || g.miniWins.has(m.biome))return;
  m.hp=Math.max(0,m.hp-power);
  if(m.hp>0)g.miniHealth.set(m.biome,m.hp);
  else {
    rememberDefeat(g,m,g.t);
    g.miniHealth.delete(m.biome);
    g.miniRemainders.delete(m.biome);
    g.miniWins.add(m.biome);
    award(g,'mini',m.biome);
    enemyCoins(g,10);
    g.miniBoss=null;
    return grantVictoryLoot(g,'mini-'+m.biome);
  }
}
