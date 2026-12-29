import { award } from './progression.js';
import { restoreMine, tickMine, minePrompt } from './abandoned-mine.js';
import { tickFortress, fortressPrompt } from './ice-fortress.js';
import { walkingRate } from './vitals.js';
import { jumpVelocity } from './mimic-loot.js';
import { practiceRate } from './professions.js';
import { tickTrailRoom, trailPrompt, trailCompleted } from './trail-rooms.js';
import { tickPlatformRoom, platformPrompt } from './platform-rooms.js';
import { isArena, tickArena, arenaPrompt, restoreFight } from './boss-fight.js';
import { gateId, bossNames, restoreGates, gateLabel, unlocked } from './gates.js';
import { collectRelic, restoreRelics } from './relics.js';
import { CELL } from './grid.js';
import { blocked, vertical } from './terrain.js';
import { filled } from './water.js';
import { runSpeed, strideLength } from './mob-tactics.js';

export const isPlatformRoom=p=>[130,134,135,137].includes(p.room);
const entry=-176, chest=168, edge=224;
function roomCompleted(s) {
  const p=s.portal;
  if(p.room===126 || p.room===132 || isPlatformRoom(p))return s.roomSeen===true;
  return trailCompleted(s);
}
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

export function restorePortal(g,save) {
  g.bossWins=new Set(Array.isArray(save?.bossWins)?save.bossWins.filter(id=>Object.hasOwn(bossNames,id)):[]);
  g.bossRematchWins=new Set(Array.isArray(save?.bossRematchWins)?save.bossRematchWins.filter(id=>g.bossWins.has(id)):[]);
  const cache=g.recipeSites.cache;
  if(!cache || !(g.mapSpec?.generatorVersion>=8) || save && !save.greenPortal) return;
  const x=Math.floor(cache.x/CELL)*CELL+72;
  const y=g.map.ground(x);
  const data=save?.greenPortal;
  g.relics=restoreRelics(data?.relics);
  g.greenPortal={x,y,claimed:data?.claimed===true};
  restoreGates(g,save);
  if(data?.inside && Number.isFinite(data.inside.x) && Math.abs(data.inside.x)<=edge)
    {
      const {x,id,y,progress,vy,dropTime,fluidDelay,contactType}=data.inside;
      const portal=id==null?g.greenPortal:g.gates.find(p=>gateId(p)===(id==='red'?'red-depths':id));
      if(portal)g.expedition={x,vy:Number.isFinite(vy)&&Math.abs(vy)<=360?vy:0,
        dropTime:Number.isFinite(dropTime)?Math.max(0,Math.min(dropTime,.25)):0,
        contactType:contactType==='lava'?'lava':null,
        fluidDelay:Number.isFinite(fluidDelay)?Math.max(0,Math.min(fluidDelay,.5)):0,
        y:(portal.room || portal.biome) && Number.isFinite(y) && y>=-192 && y<=64?y:0,
        roomSeen:data.inside.roomSeen===true,grounded:data.inside.grounded===true,
        progress:Number.isSafeInteger(progress)?progress:0,portal};
      if(portal?.room && Number.isInteger(data.inside.relicTaken))
        g.expedition.relicTaken=data.inside.relicTaken & 10;
      if(portal?.room===132 && Number.isFinite(data.inside.slide)) {
        // Momentum may outlast food, potions or equipped gear. Accept saves
        // with the combined walking bonuses (30%) and athletics (10%).
        const limit=runSpeed*1.30*1.1;
        g.expedition.slide=Math.max(-limit,Math.min(limit,data.inside.slide));
      }
      if(portal?.biome==='frost' && Number.isFinite(data.inside.iceVx))
        g.expedition.iceVx=Math.max(-400,Math.min(400,data.inside.iceVx));
      if(portal?.room===126)restoreMine(g.expedition,data.inside);
      if(portal)restoreFight(g.expedition,data.inside.boss,g);
    }
}

export function portalDelta(g) {
  if(!g.greenPortal) return {};
  const s=g.expedition;
  const inside=s && {x:s.x,
    ...(s.portal.room===126 && {cart:s.cart,riding:s.riding,speed:s.speed,direction:s.direction}),
    ...(s.portal.room===132 && {slide:s.slide??0}),
    ...(s.portal.biome==='frost' && {iceVx:s.iceVx??0}),y:s.y,vy:s.vy,progress:s.progress,roomSeen:s.roomSeen,
    grounded:s.grounded,dropTime:s.dropTime,contactType:s.contactType,fluidDelay:s.fluidDelay,
    ...(s.relicTaken && {relicTaken:s.relicTaken}),
    id:gateId(s.portal),boss:s.boss?{...s.boss}:undefined};
  return {...(g.bossWins.size && {bossWins:[...g.bossWins]}),
    ...(g.bossRematchWins.size && {bossRematchWins:[...g.bossRematchWins]}),
    ...(g.gates.length && {gates:g.gates.map(p=>({...p})),forestWins:g.forestWins}),
    greenPortal:{claimed:g.greenPortal.claimed,
      ...(Object.keys(g.relics).length && {relics:restoreRelics(g.relics)}),...(s && {inside})}};
}

export function nearbyPortal(g) {
  if(!g.greenPortal)return;
  return [g.greenPortal,...g.gates].find(p=>Math.abs(p.x-g.h.x)<=22 && Math.abs(p.y-g.h.y)<=18);
}
export function portalPrompt(g) {
  const p=g.greenPortal;
  if(!p || g.noclip || g.respawn>0 || g.h.hp<=0 || g.h.grab) return null;
  if(g.expedition) {
    const x=g.expedition.x;
    if(Math.abs(x-entry)<=24 && !g.expedition.y) return g.expedition.portal===p?'E · Вернуться к руинам':'E · Вернуться к порталу';
    if(isArena(g.expedition.portal))return arenaPrompt(g,g.expedition);
    if(g.expedition.portal.room===126)return minePrompt(g.expedition);
    if(g.expedition.portal.room===132)return fortressPrompt(g.expedition);
    if(g.expedition.portal.room)return isPlatformRoom(g.expedition.portal)?platformPrompt(g.expedition):trailPrompt(g.expedition);
    if(g.expedition.portal===p && Math.abs(x-chest)<=24) return p.claimed?'Сундук пуст':'E · Открыть сундук';
    return null;
  }
  const gate=nearbyPortal(g);
  if(gate)return gateLabel(g,gate);
  return null;
}

export function enterPortal(g) {
  if(!portalPrompt(g) || g.expedition || !g.h.grounded) return false;
  const portal=nearbyPortal(g);
  if(!unlocked(g,portal))return true;
  g.expedition={x:entry,y:0,vy:0,grounded:true,progress:0,portal};
  if(portal.room===126)restoreMine(g.expedition);
  g.used=true;
  if(g.ancient) {
    delete g.ancient.strokes;
    delete g.ancient.replay;
    delete g.ancient.mark;
    delete g.ancient.burst;
    delete g.ancient.swap;
  }
  Object.assign(g.h,{action:null,queue:0,charge:0,dash:0,knock:0,vx:0,vy:0,guarding:false,comboLeft:0});
  return true;
}

// Suspend world simulation and move in the local coordinates of this expedition.
export function tickExpedition(g,input,dt) {
  const s=g.expedition,p=s.portal,h=g.h;
  g.t+=dt;
  const dir=Number(!!input.right)-Number(!!input.left);
  if(isArena(p))tickArena(g,s,input,dt);
  else if(p.room===126){
    const old=s.x;
    tickMine(s,input,dt,h,practiceRate(g.professions,'athletics'));
    h.vx=s.riding?0:(s.x-old)/dt;
    if(s.riding)h.face=s.direction;
    else if(dir)h.face=dir;
    if(!s.riding && !s.vy)h.stride+=Math.abs(s.x-old)/strideLength;
  }
  else if(p.room){
    const old=s.x;
    const runRate=practiceRate(g.professions,'athletics');
    if(p.room===132)tickFortress(s,input,dt,h,runRate);
    else if(isPlatformRoom(p))tickPlatformRoom(s,input,dt,g);
    else {
      const i=tickTrailRoom(s,input,dt,h,runRate);
      if(i!==undefined){
        const message=collectRelic(g,s,i);
        if(message)s.relicNotice={message,until:g.t+3};
      }
    }
    h.vx=(s.x-old)/dt;
    if(dir)h.face=dir;
    if(!s.vy)h.stride+=Math.abs(s.x-old)/strideLength;
  } else {
    const speed=runSpeed*walkingRate(h,!s.y && !s.vy)*
      (!s.y && !s.vy && !input.jump?practiceRate(g.professions,'athletics'):1);
    s.x=Math.max(-edge,Math.min(edge,s.x+dir*speed*dt));
    if(dir) h.face=dir;
    if(input.jump && !s.y) s.vy=jumpVelocity(h,-260);
    s.vy+=780*dt;
    s.y=Math.min(0,s.y+s.vy*dt);
    if(!s.y) s.vy=0;
    h.vx=dir*speed;
    if(dir && !s.y) h.stride+=dt*runSpeed/strideLength;
  }
  if(!input.press || !input.use || s.y!==0) return;
  if(p===g.greenPortal && Math.abs(s.x-chest)<=24 && !p.claimed) {
    p.claimed=true;
    g.coins+=10;
    g.sounds.push('loot');
  } else if(Math.abs(s.x-entry)<=24) {
    const point=returnLanding(g,p) ?? returnLanding(g,{x:g.h.x,y:g.h.y});
    if(!point || h.hp<=0) return;
    Object.assign(h,point,{vx:0,vy:0,grounded:true,action:null,dash:0,charge:0,guarding:false,guardHeld:false,comboLeft:0});
    g.expedition=null;
    g.cam=Math.min(g.map.east-512,Math.max(g.map.west,h.x-256));
    g.camY=Math.max(g.map.top,h.y-208);
    g.toastTime=0;
    if(p.room && roomCompleted(s))award(g,'room',p.room);
  }
}
