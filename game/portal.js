import { startEnemies, saveEnemies, tickDungeonCombat } from './dungeon-combat.js';
import { openTreasure, treasurePrompt, treasureLeft } from './treasure.js';
import { saveMechanisms, restoreMechanisms, maxSlide } from './dungeon-mechanics.js';
import { dungeonMap, startDungeon, restoreDungeon, dungeonPrompt, walkDungeon } from './dungeon.js';
import { markJourney } from './journey.js';
import { restoreMine, tickMine, minePrompt } from './abandoned-mine.js';
import { tickFortress, fortressPrompt } from './ice-fortress.js';
import { noteMovement, practiceRate } from './professions.js';
import { walkingRate } from './vitals.js';
import { jumpVelocity } from './mimic-loot.js';
import { tickTrailRoom, trailPrompt } from './trail-rooms.js';
import { award } from './progression.js';
import { collectRelic, readableRelics, restoreRelics } from './relics.js';
import { tickPlatformRoom, platformPrompt } from './platform-rooms.js';
import { isArena, tickArena, arenaPrompt, restoreFight } from './boss-fight.js';
import { tickWolfTimers } from './wolf-pack.js';
import { gateId, bossNames, restoreGates, gateLabel, unlocked } from './gates.js';
import { CELL } from './grid.js';
import { blocked, vertical } from './terrain.js';
import { filled } from './water.js';
import { runSpeed, strideLength } from './mob-tactics.js';

import { isPlatformRoom, roomCompleted, colorChestX, besideChest } from './treasure-halls.js';
export { isPlatformRoom };
const entry=-176, edge=224;
function safe(g,x,y) {
  return x>=g.map.west+6 && x<=g.map.east-6 && y>=g.map.top+32 && y<g.map.bottom &&
    !blocked(g,x,y) && vertical(g,{x,y},y)===y &&
    !filled(g,x,y-1) && !filled(g,x,y-17);
}

// Prefer the recorded landing, then the nearest standing cell in the grid.
export function returnLanding(g,site) {
  if(safe(g,site.x,site.y)) return {x:site.x,y:site.y};
  let nearest=null,best=Infinity;
  const radius=32;
  for(let r=0;r<=radius && r*CELL<=best+CELL;r++) {
    for(let dx=-r;dx<=r;dx++) for(let dy=-r;dy<=r;dy++){
      if(Math.max(Math.abs(dx),Math.abs(dy))!==r) continue;
      const x=site.x+dx*CELL,y=site.y+dy*CELL;
      const distance=Math.hypot(dx,dy)*CELL;
      if(distance>=best || !safe(g,x,y)) continue;
      nearest={x,y};
      best=distance;
    }
  }
  return nearest;
}

export function readablePortalRewards({greenPortal:portal,mapSpec,version}) {
  if(portal===undefined)return true;
  return version===2 && mapSpec.generatorVersion>=8 && portal!==null &&
    typeof portal==='object' && !Array.isArray(portal) &&
    (portal.claimed===undefined || typeof portal.claimed==='boolean') &&
    readableRelics(portal.relics);
}

export function restorePortal(g,save) {
  g.bossWins=new Set(Array.isArray(save?.bossWins)?save.bossWins.filter(id=>Object.hasOwn(bossNames,id)):[]);
  g.bossRematchWins=new Set(Array.isArray(save?.bossRematchWins)?save.bossRematchWins.filter(id=>g.bossWins.has(id)):[]);
  const cache=g.recipeSites.cache;
  if(!cache || !(g.mapSpec?.generatorVersion>=8) || save && !save.greenPortal){
    // Retain legacy records without exposing routes that the world never opened.
    if(save?.gates)g.inactiveGates=save.gates.map(p=>({...p}));
    if(save?.forestWins!==undefined)g.forestWins=save.forestWins;
    return;
  }
  const x=Math.floor(cache.x/CELL)*CELL+72;
  const y=g.map.ground(x);
  const data=save?.greenPortal;
  g.relics=restoreRelics(data?.relics);
  g.greenPortal={x,y,claimed:data?.claimed===true};
  restoreGates(g,save);
  if(data?.inside && Number.isFinite(data.inside.x)) {
    const {x,id,y,progress,vy,dropTime,fluidDelay,contactType}=data.inside;
    const portal=id==null?g.greenPortal:g.gates.find(p=>gateId(p)===(id==='red'?'red-depths':id));
    if(!portal)return;
    const trail=!isArena(portal) && data.inside.trail===true;
    if(!trail && Math.abs(x)>edge)return;
    // The Titan's shoulder and the eclipse's low gravity put real jumps
    // above the dungeon ceiling, with faster falls off the upper steps.
    const arena=isArena(portal);
    g.expedition=trail?restoreDungeon(portal,data.inside):{x,vy:Number.isFinite(vy)&&Math.abs(vy)<=(arena?650:360)?vy:0,
      dropTime:Number.isFinite(dropTime)?Math.max(0,Math.min(dropTime,.25)):0,
      contactType:contactType==='lava'?'lava':null,
      fluidDelay:Number.isFinite(fluidDelay)?Math.max(0,Math.min(fluidDelay,.5)):0,
      y:Number.isFinite(y) && y>=(arena?-240:-192) && y<=(arena || portal.room?64:0)?y:0,
      roomSeen:data.inside.roomSeen===true,grounded:data.inside.grounded===true,
      progress:Number.isSafeInteger(progress)?progress:0,portal};
    if(portal?.room && Number.isInteger(data.inside.relicTaken))
      g.expedition.relicTaken=data.inside.relicTaken & 10;
    if(portal.room===126 && !trail)restoreMine(g.expedition,data.inside);
    if(portal.room===126 && trail && Number.isFinite(data.inside.cart)){
      const cart={};
      restoreMine(cart,data.inside);
      g.expedition.cart=cart.cart;
      g.expedition.direction=cart.direction;
    }
    if(portal?.room===132 && Number.isFinite(data.inside.slide))
      g.expedition.slide=Math.max(-maxSlide,Math.min(maxSlide,data.inside.slide));
    if(portal?.biome==='frost' && Number.isFinite(data.inside.iceVx))
      g.expedition.iceVx=Math.max(-400,Math.min(400,data.inside.iceVx));
    if(!isArena(portal)){
      if(!trail)restoreMechanisms(g.expedition,data.inside.mechanisms);
      startEnemies(g,g.expedition,data.inside.enemies);
    }
    if(!trail){
      const boss=data.inside.boss;
      // Earlier saves entered combat at the altar's original spawn point.
      restoreFight(g.expedition,boss && {...boss,field:boss.field??{}},g);
      if(g.expedition.boss && !g.expedition.boss.intro) {
        const arrows=restoreArrows(data.inside.arrows,g.h.species);
        if(arrows.length)g.expedition.arrows=arrows;
      }
    }
  }
}

// At most one shot per simulation step, with a maximum flight of 1.6 s.
function restoreArrows(raw,species) {
  if(!Array.isArray(raw))return [];
  const shots=[];
  for(const a of raw.slice(0,192)) {
    if(a?.kind!=='arrow' && a?.kind!=='poisonArrow')continue;
    const {x,y,dx,dy,remaining,kind,charged,fromShadow,power}=a;
    if(![x,y,dx,dy,remaining].every(Number.isFinite) || Math.abs(x)>=edge ||
       y< -736 || y>64 || Math.abs(Math.hypot(dx,dy)-1)>1e-8 ||
       (charged!==undefined && typeof charged!=='boolean') || (charged && kind!=='arrow') ||
       (fromShadow!==undefined && (fromShadow!==true || species!=='cat')) ||
       power!==(charged?2:1)*(fromShadow?3:1) || remaining<=0 || remaining>(charged?1.6:.8))continue;
    shots.push({x,y,dx,dy,remaining,kind,charged,power,...(fromShadow && {fromShadow})});
  }
  return shots;
}

export function portalDelta(g) {
  // restorePortal reads victory history even on maps without a portal.
  const wins={};
  if(g.bossWins.size) wins.bossWins=[...g.bossWins];
  if(g.bossRematchWins.size) wins.bossRematchWins=[...g.bossRematchWins];
  if(!g.greenPortal){
    if(g.inactiveGates)wins.gates=g.inactiveGates.map(p=>({...p}));
    if(g.forestWins!==undefined)wins.forestWins=g.forestWins;
    return wins;
  }
  const s=g.expedition;
  const inside=s && {x:s.x,...(s.trail && {trail:true}),
    ...(s.boss && s.arrows?.length && {arrows:s.arrows.map(a=>({...a}))}),
    ...(!isArena(s.portal)&&{mechanisms:saveMechanisms(s),enemies:saveEnemies(s)}),
    ...(s.relicTaken && {relicTaken:s.relicTaken}),
    ...(s.portal.room===126 && {cart:s.cart,riding:s.riding,speed:s.speed,direction:s.direction}),
    ...(s.portal.room===132 && {slide:s.slide??0}),
    ...(s.portal.biome==='frost' && {iceVx:s.iceVx??0}),y:s.y,vy:s.vy,progress:s.progress,roomSeen:s.roomSeen,
    grounded:s.grounded,dropTime:s.dropTime,contactType:s.contactType,fluidDelay:s.fluidDelay,
    id:gateId(s.portal),boss:s.boss?{...s.boss,...(s.boss.field && {field:{...s.boss.field}})}:undefined};
  return {...wins,
    ...(g.gates.length && {gates:g.gates.map(p=>({...p}))}),
    ...((g.gates.length || g.forestWins) && {forestWins:g.forestWins}),
    greenPortal:{claimed:g.greenPortal.claimed,
      ...(Object.keys(g.relics).length && {relics:restoreRelics(g.relics)}),...(s && {inside})}};
}

export function nearbyPortal(g) {
  const first=g.greenPortal;
  if(!first)return;
  const {x,y}=g.h;
  if(Math.abs(first.x-x)<=22 && Math.abs(first.y-y)<=18)return first;
  for(const p of g.gates)if(Math.abs(p.x-x)<=22 && Math.abs(p.y-y)<=18)return p;
}
export function portalPrompt(g) {
  const p=g.greenPortal;
  if(!p || g.noclip || g.respawn>0 || g.h.hp<=0 || g.h.grab) return null;
  if(g.expedition) {
    if(g.expedition.trail)return dungeonPrompt(g.expedition);
    const x=g.expedition.x;
    if(Math.abs(x-entry)<=24 && !g.expedition.y) {
      const back=g.expedition.portal===p?'E · Вернуться к руинам':'E · Вернуться к порталу';
      return isArena(g.expedition.portal)?back:back+'   S + E · Назад в подземелье';
    }
    if(isArena(g.expedition.portal))return arenaPrompt(g,g.expedition);
    const c=besideChest(g.expedition);
    if(c?.ready){
      const label=treasurePrompt(g,c.id);
      const location=c.id==='132'?'Внутренний двор · ':c.id==='126'?'Дальняя штольня · ':'';
      return location+(g.treasureLoot[c.id] && !treasureLeft(g.treasureLoot[c.id])?label:'E · '+label);
    }
    if(c && c.id!=='126' && c.id!=='132')return 'Сундук заперт · осмотри цель зала справа';
    if(g.expedition.portal.room===126)return minePrompt(g.expedition);
    if(g.expedition.portal.room===132)return fortressPrompt(g.expedition);
    if(g.expedition.portal.room)return isPlatformRoom(g.expedition.portal)?platformPrompt(g.expedition):trailPrompt(g.expedition);
    return null;
  }
  const gate=nearbyPortal(g);
  if(gate)return gateLabel(g,gate);
  return null;
}

export function enterPortal(g) {
  if(!portalPrompt(g) || g.expedition || !g.h.grounded) return false;
  const portal=nearbyPortal(g);
  if(g.party) {
    g.toast='Для вылазки выйдите из сети · F8';
    g.toastTime=2;
    return true;
  }
  if(!unlocked(g,portal))return true;
  g.expedition=isArena(portal)?hall(portal):startDungeon(portal);
  if(g.expedition.trail)startEnemies(g,g.expedition);
  g.used=true;
  if(g.ancient) {
    for(const key of ['strokes','mark','replay','burst','swap'])delete g.ancient[key];
  }
  Object.assign(g.h,{action:null,queue:0,charge:0,dash:0,knock:0,vx:0,vy:0,guarding:false,comboLeft:0});
  return true;
}

function hall(portal,route={}) {
  const s={x:entry,y:0,vy:0,grounded:true,progress:route.progress??0,portal,
    relicTaken:route.relicTaken,roomSeen:route.roomSeen};
  if(route.trail){
    restoreMechanisms(s,saveMechanisms(route));
    s.enemies=route.enemies;
  }
  if(portal.room===126)restoreMine(s,route);
  return s;
}

// Suspend world simulation and move in the local coordinates of this expedition.
export function tickExpedition(g,input,dt) {
  const s=g.expedition,p=s.portal,h=g.h;
  g.t+=dt;
  // Only boss arenas simulate companions and run their own pack clock.
  if(!isArena(p))tickWolfTimers(g,dt);
  if(s.trail){
    const action=walkDungeon(g,input,dt);
    if(h.hp<=0)return;
    if(!action)tickDungeonCombat(g,s,input,dt);
    if(action==='hall'){
      Object.assign(h,{vx:0,action:null,charge:0,guarding:false,guardHeld:false,comboLeft:0});
      g.expedition=hall(p,s);
    }
    if(action==='exit')leave(g,s);
    return;
  }
  if(!isArena(p) && input.press && input.use && input.down && s.y===0 && Math.abs(s.x-entry)<=24){
    g.expedition={...startDungeon(p),...dungeonMap(p).exit,...saveMechanisms(s),enemies:s.enemies,progress:s.progress,roomSeen:s.roomSeen,
      relicTaken:s.relicTaken,cart:s.cart,direction:s.direction};
    h.vx=0;
    return;
  }
  if(input.press && input.use){
    const c=besideChest(s);
    if(c?.ready){
      openTreasure(g,c.id);
      if(p.color)s.roomSeen=true;
      input={...input,press:false,use:false};
    }
  }
  const dir=Number(!!input.right)-Number(!!input.left);
  const old=s.x,oldY=s.y,riding=s.riding;
  const jump=input.jump && !s.vy;
  if(isArena(p))tickArena(g,s,input,dt);
  else if(p.room){
    const runRate=practiceRate(g.professions,'athletics');
    if(p.room===126)tickMine(s,input,dt,h,runRate);
    else if(p.room===132)tickFortress(s,input,dt,h,runRate);
    else if(isPlatformRoom(p))tickPlatformRoom(s,input,dt,g);
    else {
      const i=tickTrailRoom(s,input,dt,h,runRate);
      if(i!==undefined){
        const message=collectRelic(g,s,i);
        if(message)s.relicNotice={message,until:g.t+3};
      }
    }
    h.vx=s.riding?0:(s.x-old)/dt;
    if(s.riding)h.face=s.direction;
    else if(dir)h.face=dir;
    if(!s.riding && !s.vy)h.stride+=Math.abs(s.x-old)/strideLength;
  } else {
    const speed=runSpeed*walkingRate(h,!s.y && !s.vy)*
      (!s.y && !s.vy && !input.jump?practiceRate(g.professions,'athletics'):1);
    s.x=Math.max(-edge,Math.min(edge,s.x+dir*speed*dt));
    // Colour rooms have no completion flag. Require a trip to the far side and back.
    if(g.journey && p.color && s.x>=colorChestX)s.roomSeen=true;
    if(dir) h.face=dir;
    if(input.jump && !s.y) s.vy=jumpVelocity(h,-260);
    s.vy+=780*dt;
    s.y=Math.min(0,s.y+s.vy*dt);
    if(!s.y) s.vy=0;
    h.vx=dir*speed;
    if(dir && !s.y) h.stride+=dt*speed/strideLength;
  }
  if(!riding && !s.riding)noteMovement(g.professions,{
    moved:dir*(s.x-old)>0,jumped:jump && s.vy<0 && s.y<oldY,dt,
  });
  if(!input.press || !input.use || s.y!==0) return;
  if(Math.abs(s.x-entry)<=24)leave(g,s);
}

function leave(g,s) {
  const p=s.portal,h=g.h;
  const point=returnLanding(g,p) ?? returnLanding(g,{x:g.h.x,y:g.h.y});
  if(!point || h.hp<=0) return;
  Object.assign(h,point,{vx:0,vy:0,grounded:true,action:null,dash:0,charge:0,guarding:false,guardHeld:false,comboLeft:0});
  g.expedition=null;
  g.cam=Math.min(g.map.east-512,Math.max(g.map.west,h.x-256));
  g.camY=Math.max(g.map.top,h.y-208);
  g.toastTime=0;
  if(p.room && roomCompleted(s)) {
    markJourney(g,'room:'+p.room);
    award(g,'room',p.room);
  }
  if(p.color && s.roomSeen)markJourney(g,'portal:'+p.color);
  if(p===g.greenPortal && p.claimed)markJourney(g,'portal:green');
}
