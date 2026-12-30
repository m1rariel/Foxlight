import { enemyPools, lateUnit } from './combat-scale.js';
import { biomeCreatures } from './biome-creatures.js';
import { landscapeAt } from './biomes.js';
import { isBiomeMob } from './mob-biomes.js';
import { damageRemainders } from './damage-types.js';
import { availableRuin, mimicDay, ruinAt } from './desert-mimic.js';
import { CELL } from './grid.js';
import { hash } from './strata.js';
import { applyElite, rollElite } from './elite.js';
import { blocked, vertical } from './terrain.js';
import { hop } from './slime-motion.js';
import { viewport } from './viewport.js';
import { rates, rollEncounter, spawnChance } from './encounter-rates.js';
import { encounterSites } from './encounter-sites.js';
import { mobStats } from './mob-ai.js';
import { enemyHealth } from './difficulty.js';
import { hasStoryVictory } from './finale.js';

const tutorialX=576;
const timerEpsilon=1e-9;
const initialPatrol=(m,h)=>m.x>h.x?-1:1;
const near=(a,b,n)=>Math.hypot(a.x-b.x,a.y-b.y)<=n*CELL;
const valid=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
const offscreen=(p,v)=>p.x<v.x-48||p.x>v.x+v.width+48||p.y<v.y-48||p.y>v.y+v.height+48;
const escalated=g=>g.lit && hasStoryVictory(g);
const nativeZone=new Map(Object.entries(rates).flatMap(([zone,row])=>
  Object.keys(row.weights).map(id=>[id,zone])));
const oldPool=id=>id && id!=='slime' ? mobStats[id].hp : 3;
export const health=id=>!id ? enemyPools.slime : enemyPools[id]??lateUnit[nativeZone.get(id)]*oldPool(id);

export function creature(id,x,y,zone,g) {
  const maxHp=enemyHealth(g,health(id));
  return {id,x,y,home:x,homeY:y,zone,hp:maxHp,maxHp,dir:-1,phase:0,vy:0,
    ...(id==='glass-spider' && {behaviorProfile:'aggressive'}),
    grounded:!mobStats[id]?.fly,respawn:0,hurt:0,freeze:0,knock:0,heard:null,away:0};
}

// Apply the awakening bonus after elite modifiers and before restoring saved HP.
function awaken(m,escalation) {
  if(m.awakened || m.tutorial || (m.elite && !escalation) || m.id==='mimic')return;
  m.awakened=true;
  m.hp=m.maxHp=Math.ceil(m.maxHp*1.25);
}

export function startEncounters(g,save) {
  if (!(g.mapSpec?.generatorVersion>=7) || (save && save.encounters?.version!==1)) return;
  const data=save?.encounters;
  const state=g.encounters={version:1,remaining:1/60,cursor:0,rng:g.mapSpec.seed,avoid:[],ruinUntil:{},last:null,
    initial:!data?1:valid(data.initial,0,1)?data.initial:0};
  g.slimes=[];
  if (!data) {
    g.slimes.push({...creature('slime',tutorialX,g.map.ground(tutorialX),'valley',g),tutorial:true,elite:false});
    return;
  }
  if (Number.isSafeInteger(data.cursor) && data.cursor>=0) state.cursor=data.cursor;
  if (valid(data.remaining,0,1/60)) state.remaining=data.remaining;
  if (Number.isInteger(data.rng)&&valid(data.rng,0,0xffffffff)) state.rng=data.rng;
  const inside=(x,y)=>valid(x,g.map.west+12,g.map.east-12)&&valid(y,g.map.top+17,g.map.bottom);
  if (Array.isArray(data.avoid)) for (const p of data.avoid) {
    if (p && inside(p.x,p.y) && valid(p.time,0,45) && p.time>timerEpsilon) state.avoid.push({x:p.x,y:p.y,time:p.time});
  }
  for(const [key,until] of Object.entries(data.ruinUntil??{})) {
    if(Number.isSafeInteger(Number(key)) && valid(until,g.clock,g.clock+mimicDay)) state.ruinUntil[key]=until;
  }
  if (!Array.isArray(data.live)) return;
  const escalation=escalated(g);
  for (const a of data.live) {
    if (!a || !Object.hasOwn(rates,a.zone) || !Object.hasOwn(rates[a.zone].weights,a.id) ||
        (a.id!=='slime' && !Object.hasOwn(mobStats,a.id)) ||
        !inside(a.x,a.y) || !inside(a.home,a.homeY) ||
        g.map.biomeAt(a.home,a.homeY-1)!==a.zone || !Number.isInteger(a.hp) ||
        blocked(g,a.x,a.y,12,17)) continue;
    const m=creature(a.id,a.x,a.y,a.zone,g);
    m.tutorial=a.tutorial===true && a.id==='slime' && a.home===tutorialX;
    // Older mimics had only a flag. Apply the same modifiers on both scales.
    const modifiers=a.modifiers??(a.id==='mimic' && a.elite===true?['raging']:[]);
    const prepare=target=>{
      applyElite(target,modifiers);
      if(g.lit && a.awakened===true)awaken(target,escalation);
    };
    let hp=a.hp;
    if(a.hpScale!==3) {
      const pool=a.hpScale===2 || isBiomeMob(m) ? oldPool(a.id) : mobStats[a.id]?.legacyHp??3;
      const old={...m,maxHp:enemyHealth(g,pool)};
      prepare(old);
      if(!valid(hp,1,old.maxHp))continue;
      prepare(m);
      hp=Math.ceil(hp*m.maxHp/old.maxHp);
    } else prepare(m);
    if(!valid(hp,1,m.maxHp))continue;
    if(valid(a.arrowPoison,0,1) && a.arrowPoison>0) m.arrowPoison=a.arrowPoison;
    if(m.modifiers?.includes('armored') && Number.isInteger(a.eliteRemainder) && valid(a.eliteRemainder,1,99))
      m.eliteRemainder=a.eliteRemainder;
    if(a.id==='mimic') {
      m.ruin=availableRuin(g,a.home);
      if(m.ruin===undefined) continue;
      m.awake=a.awake===true || hp<m.maxHp;
      m.elite=!!m.elite;
    }
    if(['crab','hedgehog','stump','scarab','snail','golem','centipede','mimic','crystal-crab'].includes(a.id) && Number.isInteger(a.shellRemainder) && valid(a.shellRemainder,1,99))
      m.shellRemainder=a.shellRemainder;
    const carry=damageRemainders(m.id,a.damageRemainders);
    if(carry)m.damageRemainders=carry;
    if(Number.isInteger(a.swordRemainder) && valid(a.swordRemainder,-500,499)) m.swordRemainder=a.swordRemainder;
    if(a.id==='crab' && Number.isInteger(a.armorRemainder) && valid(a.armorRemainder,-50,49))
      m.armorRemainder=a.armorRemainder;
    Object.assign(m,{home:a.home,homeY:a.homeY,hp,dir:a.dir===0?0:a.dir===1?1:-1,
      away:valid(a.away,0,30)?a.away:0,grounded:vertical(g,m,m.y,12,17)===m.y});
    if(m.tutorial) m.elite=false;
    else m.patrolDir=a.patrolDir===1 || a.patrolDir===-1?a.patrolDir:initialPatrol(m,g.h);
    g.slimes.push(m);
  }
}

// Save physical feet and applied poison, not animation offsets or queued attacks.
export function saveEncounters(g) {
  const {version,remaining,cursor,rng,avoid,initial}=g.encounters;
  const live=g.slimes.filter(m=>m.respawn<=0).map(m=>({
    id:m.id,zone:m.zone,x:m.x,y:m.y-hop(m),home:m.home,homeY:m.homeY,hp:m.hp,
    hpScale:3,
    ...(m.arrowPoison>0 && {arrowPoison:m.arrowPoison}),
    ...(m.id==='mimic'?{awake:!!m.awake,elite:!!m.elite}:{}),
    ...(m.awakened?{awakened:true}:{}),
    ...(m.modifiers?.length?{modifiers:[...m.modifiers]}:{}),
    ...(m.eliteRemainder?{eliteRemainder:m.eliteRemainder}:{}),
    ...(m.damageRemainders ? {damageRemainders:damageRemainders(m.id,m.damageRemainders)} : {}),
    ...(m.swordRemainder ? {swordRemainder:m.swordRemainder} : {}),
    ...(m.armorRemainder ? {armorRemainder:m.armorRemainder} : {}),
    ...(m.shellRemainder ? {shellRemainder:m.shellRemainder} : {}),
    dir:m.dir,patrolDir:m.patrolDir,away:m.away,tutorial:!!m.tutorial,
  }));
  const ruinUntil=Object.fromEntries(Object.entries(g.encounters.ruinUntil??{}).filter(([,until])=>until>g.clock));
  return {version,remaining,cursor,rng,initial,...(Object.keys(ruinUntil).length?{ruinUntil}:{}),avoid:avoid.map(p=>({...p})),live};
}

export function recordDefeat(g,m,y) {
  if (!g.encounters) return;
  if(m.id==='mimic') {
    const ruin=m.ruin??ruinAt(g,m.home);
    if(ruin!==undefined) g.encounters.ruinUntil[ruin]=g.clock+mimicDay;
  }
  g.encounters.avoid.push({x:m.x,y,time:45});
  // Each kill already grants the Spark or leaves it on the ground.
  if (m.id==='slime') for (const other of g.slimes) {
    if (!other.tutorial) continue;
    other.tutorial=false;
    // A surviving starter slime now follows the same patrol rules as on reload.
    if (other!==m) other.patrolDir=initialPatrol(other,g.h);
  }
}

function random(s) {
  return (s.rng=(Math.imul(s.rng,1664525)+1013904223)>>>0)/4294967296;
}

// Test a short unobstructed approach to the viewport, including the body's width.
function approach(g,p,view) {
  const dir=p.x<view.x?1:-1;
  const distance=dir>0?view.x-p.x:p.x-view.x-view.width;
  if(distance<0 || distance>=8*CELL || p.y<=view.y+CELL || p.y>view.y+view.height)return false;
  const flying=mobStats[p.ids[0]]?.fly;
  let y=p.y;
  for(let dx=4;dx<=distance+CELL;dx+=4) {
    const x=p.x+dir*dx;
    if(blocked(g,x,y,12,17)) {
      if(flying || blocked(g,x,y-CELL,12,17) || blocked(g,x-dir*4,y-CELL,12,17))return false;
      y-=CELL;
    }
    if(!flying){
      const floor=vertical(g,{x,y},y+CELL,12,17);
      if(!Number.isFinite(floor) || floor!==p.y)return false;
      y=floor;
    }
  }
  return true;
}

function attempt(g,view,initial,views) {
  const s=g.encounters,h=g.h;
  const live=g.slimes.filter(m=>m.respawn<=0);
  if (h.hurt>0 || h.hp<=0 || h.action?.tool===0 ||
      live.some(m=>near(m,h,64)&&(m.attacking||m.warning||m.hurt>0)))return {reason:'combat'};
  const sites=encounterSites(g,view);
  if(!sites.length)return {reason:'no-site'};
  const dir=Math.sign(g.noclip?.dx ?? h.vx ?? 0);
  const preferred=dir ? (initial || random(s)<.6 ? dir : -dir) : (random(s)<.5?-1:1);
  const gap=p=>Math.max(view.x-p.x,p.x-view.x-view.width,view.y-p.y,p.y-view.y-view.height);
  const score=p=>(gap(p)>8*CELL?1:0)+(Math.sign(p.x-h.x)===preferred?0:2);
  sites.sort((a,b)=>score(a)-score(b)||gap(a)-gap(b));
  const eligible=[];
  let reason='no-site';
  for(const site of sites.slice(0,50)) {
    if(views?.some(other=>other!==view && !offscreen(site,other)))continue;
    if(s.avoid.some(p=>near(site,p,8))) {reason='cooldown';continue;}
    if(live.some(m=>near(site,m,8) || near(site,{x:m.home,y:m.homeY},8))) {reason='spacing';continue;}
    if(site.narrow && live.some(m=>near(m,h,64))) {reason='passage';continue;}
    if(site.ids.includes('mimic') && availableRuin(g,site.x)===undefined) {
      const ids=site.ids.filter(id=>id!=='mimic');
      if(ids.length) eligible.push({...site,ids});
    } else eligible.push(site);
  }
  if(!eligible.length)return {reason};
  const local=Object.hasOwn(biomeCreatures,landscapeAt(g,h.x,h.y-1));
  const quiet=!dir && !live.some(m=>!offscreen(m,view));
  // Local encounter sites already follow their habitat. Keep ceiling and
  // far-bank candidates in the roll alongside enemies with a flat approach.
  const paths=!local && quiet && (initial || random(s)<.75)?eligible.filter(p=>approach(g,p,view)):[];
  const pool=paths.length?paths:eligible;
  const first=pool[0],zone=first.zone;
  const band=pool.filter(p=>p.zone===zone && Math.sign(p.x-h.x)===Math.sign(first.x-h.x) &&
    (!initial || local || gap(p)<=gap(first)+5*CELL));
  const ids=band.flatMap(p=>p.ids);
  const mobile=ids.filter(id=>mobStats[id]?.sense!=='ambush');
  const id=rollEncounter(zone,initial && mobile.length?mobile:ids,()=>random(s),1);
  const choices=band.filter(p=>p.ids.includes(id));
  const close=choices.filter(p=>gap(p)<=gap(choices[0])+4*CELL);
  const {x,y}=close[Math.floor(random(s)*close.length)];
  const spawned={...creature(id,x,y,zone,g),patrolDir:x<h.x?1:-1};
  const mimicRoll=id==='mimic'?random(s):undefined;
  if(id==='mimic') Object.assign(spawned,{ruin:ruinAt(g,x),elite:false,awake:false});
  const escalation=escalated(g);
  applyElite(spawned,rollElite(spawned,s.rng,mimicRoll,escalation));
  // World stages leave the encounter's species, site and RNG sequence intact.
  if(g.lit && hash(s.rng,x,y)/4294967296<.1)awaken(spawned,escalation);
  g.slimes.push(spawned);
  return {reason:'spawn',zone,id,x,y};
}

export function tickEncounters(g,dt,night=false) {
  const s=g.encounters;
  if (!s) return;
  // A loaded list need not be sorted by expiry. Compact it in place,
  // allowing for roundoff after 5400 fixed steps per 45-second cooldown.
  let kept=0;
  for (let i=0;i<s.avoid.length;i++) {
    const p=s.avoid[i];
    p.time-=dt;
    if (p.time>timerEpsilon) {
      if (kept!==i) s.avoid[kept]=p;
      kept++;
    }
  }
  if (kept!==s.avoid.length) s.avoid.length=kept;
  const party=g.guests?.size ? [g,...g.guests] : null;
  const views=party?.map(p=>viewport(p,p.viewWidth,p.viewHeight));
  const index=party ? (g.encounterTurn??0)%party.length : 0;
  const player=party?.[index]??g;
  let view=views?.[index],count=0;
  for (let i=g.slimes.length-1;i>=0;i--) {
    const m=g.slimes[i];
    if (m.respawn>0) {
      if (m.respawn<=24-12/16) g.slimes.splice(i,1);
      continue;
    }
    if (m.tutorial || m.attacking || m.warning || m.hurt>0 || m.heard || m.freeze>0 || m.stun>0) m.away=0;
    else {
      view ??= viewport(g,g.viewWidth,g.viewHeight);
      if(!offscreen(m,view) || views?.some(v=>!offscreen(m,v)))m.away=0;
      else {
        m.away+=dt;
        if(m.away>=20-timerEpsilon || !(party?party.some(p=>near(m,p.h,252)):near(m,g.h,252))) {g.slimes.splice(i,1);continue;}
      }
    }
    if(near(m,player.h,64))count++;
  }
  if (!g.used) return;
  s.remaining-=dt;
  if(s.remaining>1e-8)return;
  s.remaining=1/60;
  const initial=s.initial>0 && s.initial<=1/60+1e-8;
  s.initial=initial?0:Math.max(0,s.initial-1/60);
  if(party)g.encounterTurn=index+1;
  const zone=g.map.biomeAt(player.h.x,player.h.y-1);
  const p=spawnChance(zone,night,player.h.y>=26*CELL,count);
  if(!initial && random(s)>=p)return;
  const first=initial || s.initial>0;
  s.initial=0;
  s.last={...attempt(player,view ?? viewport(g,g.viewWidth,g.viewHeight),first,views),initial:first,p:initial?1:p};
}
