import { award } from './progression.js';
import { createMiniBoss } from './mini-boss.js';
import { rememberDefeat } from './boss-exit.js';
import { enemyCoins } from './mimic-loot.js';
import { landscapeAt } from './biomes.js';
import { blocked, solid } from './terrain.js';
import { filled } from './water.js';
import { BEACON } from './valley.js';
import { enemyHealth } from './difficulty.js';

const regions=['valley','mushroom','desert','frost','jungle','crystal','depths','sky'];
function generate(g) {
  const sites=[];
  const {map}=g;
  function trySite(biome,x,y) {
    if(Math.abs(x-BEACON)<258 || x>=-160 && x<=430 || landscapeAt(g,x,y-1)!==biome ||
       !solid(g,x,y) || blocked(g,x,y) || filled(g,x,y-1) ||
       [g.greenPortal,g.recipeSites.cache,...g.workshopSites].some(p=>p && Math.hypot(x-p.x,y-p.y)<72))return false;
    for(const offset of [48,-48,32,-32]) {
      const site={biome,x,y,offset},m=createMiniBoss(g,site);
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
      search: for(let row=start;row<=end;row++) for(let i=0;i<(map.east-536)/16;i++) for(const x of [440+i*16,-440-i*16]) {
        if(x<map.west+96)continue;
        const y=row*16;
        if(map.biomeAt(x,y-1)!==biome || map.baseAt(x,y-1,'front') || !map.baseAt(x,y,'front'))continue;
        if(trySite(biome,x,y) || trySite(biome,x-8,y))break search;
      }
    } else {
      const dir=['mushroom','frost'].includes(biome)?-1:1;
      for(let x=dir*440;x>map.west+96 && x<map.east-96;x+=dir*8)
        if(map.biomeAt(x,0)===biome && trySite(biome,x,map.ground(x)))break;
    }
  }
  return sites;
}

export function restoreMiniSites(g,save) {
  g.miniWins=new Set();
  g.miniSites=[];
  g.miniHealth=new Map();
  if(!(g.mapSpec?.generatorVersion>=8))return;
  if(!save) {g.miniSites=generate(g);return;}
  if(!Array.isArray(save.miniSites))return;
  for(const p of save.miniSites.slice(0,8)){
    if(!regions.includes(p?.biome) || !Number.isSafeInteger(p.x) || !Number.isSafeInteger(p.y) ||
       p.x<g.map.west || p.x>=g.map.east || p.y<g.map.top || p.y>=g.map.bottom ||
       landscapeAt(g,p.x,p.y-1)!==p.biome || g.miniSites.some(s=>s.biome===p.biome))continue;
    const {x,y,biome}=p;
    g.miniSites.push({x,y,biome,offset:[48,-48,32,-32].includes(p.offset)?p.offset:48});
    if(p.hp===0)g.miniWins.add(biome);
    else if(Number.isFinite(p.hp) && p.hp>0 && p.hp<=enemyHealth(g,12))g.miniHealth.set(biome,p.hp);
  }
  resumeNearby(g);
}
function activate(g,site) {
  const boss=createMiniBoss(g,site);
  if(!boss)return false;
  boss.id='miniBoss';
  boss.hp=g.miniHealth.get(site.biome)??boss.hp;
  g.miniHealth.set(site.biome,boss.hp);
  g.miniBoss=boss;
  return true;
}
export function resumeNearby(g) {
  if(g.miniBoss && Math.hypot(g.miniBoss.homeX-g.h.x,g.miniBoss.homeY-g.h.y)>400)g.miniBoss=null;
  if(!g.miniBoss && g.miniHealth.size) {
    const site=g.miniSites.find(p=>g.miniHealth.has(p.biome) && Math.hypot(p.x-g.h.x,p.y-g.h.y)<240);
    if(site)activate(g,site);
  }
}
export function miniDelta(g) {
  if(!g.miniSites.length)return {};
  return {miniSites:g.miniSites.map(p=>({...p,hp:g.miniWins.has(p.biome)?0:g.miniHealth.get(p.biome)}))};
}
export function nearbySign(g) {
  if(g.noclip || g.respawn>0 || g.h.hp<=0 || g.h.grab || g.miniBoss)return;
  return g.miniSites?.find(p=>!g.miniWins.has(p.biome) && Math.abs(p.x-g.h.x)<=22 && Math.abs(p.y-g.h.y)<=18);
}
export function summonMini(g) {
  const site=nearbySign(g);
  if(!site || !g.h.grounded || !activate(g,site))return false;
  g.used=true;
  return true;
}

export function combatTargets(g) {
  const m=g.miniBoss;
  return m && !(m.biome==='desert' && m.phase==='warning')?[...g.slimes,m]:g.slimes;
}
export function damageMini(g,m,power) {
  m.hp=Math.max(0,m.hp-power);
  if(m.hp>0)g.miniHealth.set(m.biome,m.hp);
  else {
    rememberDefeat(g,m,g.t);
    g.miniHealth.delete(m.biome);
    g.miniWins.add(m.biome);
    award(g,'mini',m.biome);
    enemyCoins(g,10);
    g.miniBoss=null;
  }
}
