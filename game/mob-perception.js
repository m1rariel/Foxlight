import { strikeHP } from './combat-scale.js';
import { countdown } from './countdown.js';
import { CELL } from './grid.js';
import { solid } from './terrain.js';
import { BEACON } from './valley.js';

// #208 rows. Species assignments beyond the tutorial slime remain a balance decision.
export const behaviorProfiles = Object.freeze(Object.fromEntries([
  ['peaceful',4,12,3], ['ordinary',10,22,5], ['aggressive',16,35,8],
  ['predator',22,50,12], ['elite',26,65,15],
].map(([id,detection,chase,search])=>[id,Object.freeze({id,detection,chase,search})])));
export const MOB_HEAL_INTERVAL = 5; // #217: one whole HP per five seconds out of combat.
export const NIGHT_CHASE_MULTIPLIER = 1.25; // Provisional, aggressive profiles only.
const defaults={boar:'aggressive',magpie:'predator',hound:'predator',leopard:'predator',
    stump:'ambush',leech:'ambush',mantis:'ambush',mimic:'ambush'};
export function mobProfile(m) {
  if(m.id==='mimic') return {id:'ambush',detection:m.awake?65:3,chase:65,search:8};
  if(!m.id || m.id==='slime') return {id:'slime',detection:94/CELL,chase:22,search:5};
  return behaviorProfiles[m.elite?'elite':m.behaviorProfile] ||
    (defaults[m.id]==='ambush'?{id:'ambush',detection:3,chase:22,search:5}:behaviorProfiles[defaults[m.id]||'ordinary']);
}
export function mobProtected(g,x,margin=12) {
  return (x+margin>=0 && x-margin<=270) || (g.lit && Math.abs(x-BEACON)<82+margin);
}
export function mobLineOfSight(g,x,y,tx,ty) {
  const n=Math.max(1,Math.ceil(Math.hypot(tx-x,ty-y)/4));
  for(let i=1;i<=n;i++) if(solid(g,x+(tx-x)*i/n,y+(ty-y)*i/n)) return false;
  return true;
}
// Match the facing used to paint creatures: zero movement still faces right.
// This is target-local readiness; the caller still checks weapon reach/cover.
export function ambushReady(m,h) {
  const p=m?.perception;
  return !!h?.sneaking && h.hp>0 && m?.hp>0 && !(m.respawn>0) &&
    !p?.engaged && !p?.searching && !p?.returning && !m.warning && !m.attacking && !(m.hurt>0) &&
    (h.x-m.x)*(m.dir<0?-1:1)<0;
}
const reactionRate=[.8,1,1.15,1.25];
export function perceptionSettings(g,m,night=false,options={}) {
  const p=mobProfile(m);
  const nocturnal=!!night && (options.feetY??m.y)<=g.map.ground(m.x)+CELL &&
    g.h.y<=g.map.ground(g.h.x)+CELL;
  const aggressive=['aggressive','predator','elite'].includes(p.id);
  const dimSight=m.id==='jelly' && m.plantLit===true ? .65 : 1;
  const shadowPursuit=m.id==='amanita' && m.plantLit===false ? 1.25 : 1;
  return {...p,search:p.search*shadowPursuit,detection:p.detection*CELL*(nocturnal?1.25:1)*dimSight,
    chase:p.chase*CELL*(nocturnal&&aggressive?NIGHT_CHASE_MULTIPLIER:1)*shadowPursuit,
    reaction:(nocturnal?.85:1)/reactionRate[g.rules?.mode??1]};
}
export function updateMobPerception(g,m,dt,night=false,options={}) {
  const s=perceptionSettings(g,m,night,options),h=g.h,mobY=options.feetY??m.y;
  const p=m.perception ||= {engaged:false,returning:false,lost:0,lastX:m.x,lastY:mobY,
    anchorX:m.home??m.x,anchorY:m.homeY??mobY,previousHP:m.hp};
  const injured=m.hp<p.previousHP || m.hurt>0 || (Number.isFinite(m.hitAt)&&m.hitAt>(p.lastHitAt??-Infinity));
  if(injured) {p.provoked=true;p.lastHitAt=m.hitAt;p.healTime=0;}
  p.previousHP=m.hp;
  if (p.withdraw>0) p.withdraw=countdown(p.withdraw,dt);
  const eligible=!(p.withdraw>0) && !g.noclip && !(g.respawn>0) && h.hp>0 && !mobProtected(g,h.x);
  const homeX=m.home??m.x,homeY=m.homeY??mobY;
  // Ground creatures return to their home column; terrain edits may change its height.
  const atHome=Math.abs(m.x-homeX)<8 && (!options.fly || Math.abs(mobY-homeY)<8);
  if(p.returning && atHome) {
    p.returning=false;p.anchorX=homeX;p.anchorY=options.fly?homeY:mobY;
  }
  const away=Math.hypot(m.x-p.anchorX,mobY-p.anchorY)>s.chase;
  if(away && !p.returning) {p.engaged=false;p.returning=true;p.lost=0;}
  const mayNotice=s.id!=='peaceful' || p.provoked;
  const range=s.detection;
  const concealed=!injured && ambushReady(m,h);
  const visible=eligible && !(h.shadow>0) && !concealed && !p.returning && mayNotice &&
    Math.hypot(h.x-m.x,h.y-16-(mobY-8.5))<=range &&
    (options.lineOfSight?.(g,m)??mobLineOfSight(g,m.x,mobY-8.5,h.x,h.y-16));
  const heard=eligible && m.heard && g.t<m.heard.until && Number.isFinite(m.heard.x)?m.heard:null;
  if(!heard) m.heard=null;
  if(visible) {
    if(!p.engaged) {p.anchorX=m.x;p.anchorY=mobY;}
    m.heard=null;
    p.engaged=true;p.lost=0;p.lastX=h.x;p.lastY=h.y;
  } else if(!p.returning && mayNotice && heard && p.heardUntil!==heard.until) {
    if(!p.engaged) {p.anchorX=m.x;p.anchorY=mobY;}
    p.engaged=true;p.lost=0;p.lastX=heard.x;p.lastY=heard.y??mobY;
    p.heardUntil=heard.until;
  } else if(p.engaged) {
    p.lost+=dt;
    if(p.lost+1e-8>=s.search || !eligible) {p.engaged=false;p.returning=true;}
  }
  p.visible=visible;p.searching=p.engaged&&!visible;
  return {visible,engaged:p.engaged,searching:p.searching,returning:p.returning,
    targetX:p.lastX,targetY:p.lastY,reaction:s.reaction,adaptation:reactionRate[g.rules?.mode??1]};
}
export function healMobOutOfCombat(m,dt,maxHp) {
  const p=m.perception;
  if(!p) return;
  if(p.engaged || m.hurt>0 || m.warning || m.attacking || m.hp<=0 || m.hp>=maxHp ||
      !Number.isFinite(maxHp) || maxHp<=0) {p.healTime=0;return;}
  p.healTime=(p.healTime||0)+dt;
  const points=Math.floor((p.healTime+1e-8)/MOB_HEAL_INTERVAL);
  p.healTime-=points*MOB_HEAL_INTERVAL;
  m.hp=Math.min(maxHp,m.hp+points*strikeHP);
  p.previousHP=m.hp;
}
