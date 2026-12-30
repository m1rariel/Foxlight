import { miniHP } from './combat-scale.js';
import { blocked, solid, vertical } from './terrain.js';
import { CELL } from './grid.js';
import { enemyHealth } from './difficulty.js';
import { paintMiniAttack } from './mini-attack-art.js';
import * as grove from './mini-grove.js';
import * as storm from './mini-storm.js';
import * as wild from './mini-wild.js';
import * as tempest from './mini-tempest.js';

const styles={
  valley:{warning:.85,active:.6,recovery:1.2,color:'f0ba74'},
  mushroom:{warning:1,active:1.4,recovery:1.3,color:'b8df7b'},
  desert:{warning:1,active:.3,recovery:1.35,color:'e4bf75'},
  frost:{warning:1,active:1.1,recovery:1.3,color:'a9eaff'},
  jungle:{warning:.9,active:.28,recovery:1.4,color:'a8d867'},
  crystal:{warning:1.1,active:.3,recovery:1.4,color:'d6b5ff'},
  depths:{warning:1.1,active:.8,recovery:1.4,color:'ffb16d'},
  sky:{warning:1,active:.65,recovery:1.5,color:'e0edff'},
};
const idleTime=.6;
const tactics={valley:grove,mushroom:grove,jungle:grove,crystal:grove,
  desert:storm,frost:storm,depths:storm,sky:storm};
const tools={floorAt,trace,lineHits,sight,moveBody,clamp};
const special=a=>a?.kind && a.kind!=='native';
const signatureGroup=biome=>tactics[biome]===grove?wild:tempest;
const handler=(biome,a)=>a.signature?signatureGroup(biome):tactics[biome];
export function miniBossTimings(biome,attack,turn=0) {
  const style=special(attack)?attack:styles[biome];
  return {idle:turn ? .24 : idleTime,warning:style.warning,attack:style.active,recover:style.recovery};
}
function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
const point=(x,y)=>({x,y});
function floorAt(g,x,y) {
  const limit=Math.floor(y+32);
  for(let feet=Math.ceil(y-24);feet<=limit;) {
    const bottom=Math.min(limit,(Math.floor(feet/CELL)+1)*CELL-1);
    // At fixed x a ramp is solid from its surface down. If the last
    // pixel is empty the entire remaining slice of this tile is empty.
    if(!solid(g,x,bottom)) {
      feet=bottom+1;
      continue;
    }
    for(;feet<=bottom;feet++) {
      if((feet===bottom || solid(g,x,feet)) && !blocked(g,x,feet,12,24))return feet;
    }
  }
  return null;
}
function supported(g,x,y) {
  return [-10,0,10].every(dx=>solid(g,x+dx,y+1));
}

export function createMiniBoss(g,site) {
  if(!Object.hasOwn(styles,site?.biome) || !Number.isFinite(site.x) || !Number.isFinite(site.y)) return null;
  const y=floorAt(g,site.x,site.y);
  if(y===null || !supported(g,site.x,y)) return null;
  // Check the hero's approach here. The wider creature checks each step in combat.
  const stepped=site.stepped===true && ['mushroom','jungle','crystal'].includes(site.biome);
  const arena={left:site.x,right:site.x,y};
  for(const dir of [-1,1]) {
    let feet=y;
    for(let d=8;d<=160;d+=8) {
      const x=site.x+dir*d;
      const next=stepped ? vertical(g,{x,y:feet-CELL},feet+CELL+1) : floorAt(g,x,feet);
      if(x<g.map.west+12 || x>g.map.east-12 || next===null || Math.abs(next-feet)>16 ||
         (stepped ? blocked(g,x,next) : !supported(g,x,next))) break;
      feet=next;arena[dir<0?'left':'right']=x;
    }
  }
  if(arena.right-arena.left<(['crystal','mushroom'].includes(site.biome)?64:80)) return null;
  const x=clamp(site.x+(site.offset??48),arena.left,arena.right),feet=floorAt(g,x,y);
  if(feet===null || (stepped && !supported(g,x,feet))) return null;
  const maxHp=enemyHealth(g,miniHP(site.biome));
  return {biome:site.biome,x,y:feet,hp:maxHp,maxHp,phase:'idle',time:0,dir:-1,arena,
    homeX:x,homeY:feet,hit:false,attack:null};
}
function trace(g,origin,dx,dy,length) {
  const norm=Math.hypot(dx,dy)||1,ux=dx/norm,uy=dy/norm;
  let last={...origin};
  for(let d=1;d<=Math.ceil(length);d++) {
    const step=Math.min(d,length),next=point(origin.x+ux*step,origin.y+uy*step);
    if(solid(g,next.x,next.y)) return {end:last,wall:next,ux,uy};
    last=next;
  }
  return {end:last,wall:null,ux,uy};
}
function phase(m,next) {m.phase=next;m.time=0;}
// Observe past movement without reading inputs or retargeting a committed tell.
function observe(m,h,dt) {
  const r=m.read??={turn:0,last:'native',vx:0,still:0,air:0,pressure:0,miss:false,
    x:h.x,hp:m.hp,stride:0,walking:false};
  const dx=h.x-r.x;
  r.vx+=(clamp(dx/dt,-220,220)-r.vx)*(1-Math.exp(-dt*7));
  r.still=Math.abs(dx)<dt*4?Math.min(4,r.still+dt):0;
  r.air+=(Number(h.grounded===false)-r.air)*(1-Math.exp(-dt*1.6));
  r.pressure=clamp(r.pressure*Math.exp(-dt*.75)+(r.hp-m.hp)*5/m.maxHp,0,1);
  r.x=h.x;r.hp=m.hp;r.walking=false;
  return r;
}

function reposition(g,m,dt) {
  const r=m.read;
  const targetHero=g.h.shadow>0 ? {x:r.x} : g.h;
  const {goal,speed}=tactics[m.biome].plan(m,targetHero,tacticalRead(r));
  const target=clamp(goal,m.arena.left,m.arena.right);
  const dx=clamp(target-m.x,-speed*dt,speed*dt);
  if(Math.abs(dx)<.01)return;
  // Sweep one stair at a time, checking headroom on both sides.
  const steps=Math.ceil(Math.abs(dx));
  for(let i=0;i<steps;i++) {
    const x=m.x+dx/steps;
    const y=vertical(g,{x,y:m.y-CELL},m.y+CELL,12,24);
    if(!Number.isFinite(y) || blocked(g,x,y,12,24) ||
       (y<m.y ? blocked(g,m.x,y,12,24) : blocked(g,x,m.y,12,24)))break;
    r.stride+=Math.abs(x-m.x);r.walking=true;
    m.x=x;m.y=y;m.dir=Math.sign(targetHero.x-x)||m.dir;
  }
}
// A special move interrupts the exchange without erasing the spacing plan.
function tacticalRead(r) {
  return r.lastTactic && r.last!==r.lastTactic ? {...r,last:r.lastTactic} : r;
}
function prepare(g,m) {
  const h=g.h,r=m.read,group=tactics[m.biome];
  // Alternate a signature with a tactical response. Read the hero again
  // for each new pair, then save the other move for the next opening.
  const signature=r.turn>=2 && r.turn%2===0;
  let kind=r.turn?group.plan(m,h,tacticalRead(r)).kind:'native';
  if(signature) {
    const pair=signatureGroup(m.biome).pairs[m.biome];
    const running=Math.abs(r.vx)>34 || r.air>.32;
    const index=r.nextSignature??(running && r.pressure<.35?1:0);
    kind=pair[index];
  }
  const a={kind,signature,startX:m.x,startY:m.y,points:[]};
  m.dir=Math.sign(h.x-m.x)||m.dir||1;m.hit=false;
  const tx=clamp(h.x,m.arena.left,m.arena.right),ty=floorAt(g,tx,m.y)??m.y;
  a.targetX=tx;a.targetY=ty;
  const origin=point(m.x,m.y-18);
  if(special(a)) {
    handler(m.biome,a).prepare(g,m,a,r,tools);
  } else if(m.biome==='valley') {
    let x=m.x,y=m.y;
    a.points=[point(x,y)];
    for(let d=1;d<=112;d++) {
      const nx=m.x+m.dir*d,ny=floorAt(g,nx,y);
      if(nx<m.arena.left || nx>m.arena.right || ny===null || Math.abs(ny-y)>8 || !supported(g,nx,ny)) break;
      x=nx;y=ny;a.points.push(point(x,y));
    }
    a.targetX=x;a.targetY=y;
  } else if(m.biome==='mushroom') {
    a.targetX=m.x;a.targetY=m.y-16;a.radius=44;
  } else if(m.biome==='desert') {
    a.radius=18;
  } else if(m.biome==='depths') {
    a.width=56;a.height=52;
  } else if(m.biome==='frost') {
    a.shards=[-.65,0,.65].map(slope=>{
      const edge=m.dir>0?m.arena.right-origin.x:origin.x-m.arena.left;
      const ray=trace(g,origin,m.dir,slope,Math.min(144,edge*Math.hypot(1,slope)));
      return {x:origin.x,y:origin.y,vx:ray.ux*190,vy:ray.uy*190,alive:true,end:ray.end};
    });
    a.points=[origin];
  } else if(m.biome==='jungle') {
    const ray=trace(g,origin,tx-origin.x,h.y-16-origin.y,116);
    a.points=[origin,ray.end];a.width=6;
  } else if(m.biome==='crystal') {
    // Reflect at an actual terrain surface, never at an invented world point.
    let ray=trace(g,origin,m.dir,0,144);
    if(!ray.wall) ray=trace(g,origin,-m.dir,0,144);
    if(!ray.wall) ray=trace(g,origin,m.dir,.45,144);
    a.points=[origin,ray.end];a.width=4;
    if(ray.wall) {
      const wallX=solid(g,ray.wall.x,ray.end.y);
      const bounce=trace(g,ray.end,wallX?-ray.ux:ray.ux,wallX?ray.uy:-ray.uy,144);
      a.points.push(bounce.end);a.reflection={...ray.end};
    }
  } else if(m.biome==='sky') {
    // Stop ascending below ceilings; the landing point is committed now.
    for(let d=1;d<=64;d++) {
      if(blocked(g,m.x,a.startY-d,12,24)) break;
      m.y=a.startY-d;
    }
    a.startY=m.y;a.points=[point(m.x,m.y),point(tx,ty)];
  }
  m.attack=a;phase(m,'warning');
}
export function inMiniArena(m,h) {
  return h.x>=m.arena.left && h.x<=m.arena.right && Math.abs(h.y-m.arena.y)<=144;
}
function lineHits(h,p,q,width=0) {
  // Segment versus the actual hero body, expanded only by the drawn thickness.
  let lo=0,hi=1;
  for(const [start,end,min,max] of [[p.x,q.x,h.x-6-width,h.x+6+width],
    [p.y,q.y,h.y-32-width,h.y+width]]) {
    const delta=end-start;
    if(Math.abs(delta)<1e-9) {if(start<min || start>max)return false;continue;}
    const a=(min-start)/delta,b=(max-start)/delta;
    lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
    if(lo>hi)return false;
  }
  return true;
}
function sight(g,x,y,h) {
  const ray=trace(g,point(x,y),h.x-x,h.y-16-y,Math.hypot(h.x-x,h.y-16-y));
  return !ray.wall;
}
function moveBody(g,m,x,y) {
  const distance=Math.hypot(x-m.x,y-m.y),steps=Math.max(1,Math.ceil(distance));
  const startX=m.x,startY=m.y;
  for(let i=1;i<=steps;i++) {
    const nx=startX+(x-startX)*i/steps,ny=startY+(y-startY)*i/steps;
    if(nx<m.arena.left || nx>m.arena.right || blocked(g,nx,ny,12,24) ||
      (m.biome==='valley' && !supported(g,nx,ny))) return false;
    m.x=nx;m.y=ny;
  }
  return true;
}
function active(g,m,dt) {
  const a=m.attack,h=g.h,kind=m.biome;
  if(special(a))return handler(kind,a).active(g,m,a,clamp(m.time/a.active,0,1),dt,tools);
  if(kind==='valley' || kind==='sky') {
    const duration=styles[kind].active,t=clamp(m.time/duration,0,1);
    const old=point(m.x,m.y-12);
    const committed=kind==='valley'?a.points[Math.min(a.points.length-1,Math.floor(t*(a.points.length-1)))]:null;
    const x=committed?committed.x:a.startX+(a.targetX-a.startX)*t;
    const y=committed?committed.y:a.startY+(a.targetY-a.startY)*t;
    const moved=moveBody(g,m,x,y);
    const hit=lineHits(h,old,point(m.x,m.y-12),12);
    if(!moved) phase(m,'recover');
    return hit;
  }
  if(kind==='frost') {
    let hit=false;
    for(const shard of a.shards) {
      if(!shard.alive) continue;
      const old=point(shard.x,shard.y),dx=shard.vx*dt,dy=shard.vy*dt;
      const remaining=Math.hypot(shard.end.x-shard.x,shard.end.y-shard.y);
      const distance=Math.min(remaining,Math.hypot(dx,dy));
      const ray=trace(g,old,dx,dy,distance);
      shard.x=ray.end.x;shard.y=ray.end.y;
      if(lineHits(h,old,ray.end,2)) {hit=true;shard.alive=false;}
      if(remaining<=distance+1e-8 || ray.wall || shard.x<m.arena.left || shard.x>m.arena.right || Math.abs(shard.y-m.arena.y)>144) shard.alive=false;
    }
    return hit;
  }
  if(kind==='mushroom') {
    const px=clamp(a.targetX,h.x-6,h.x+6),py=clamp(a.targetY,h.y-32,h.y);
    return Math.hypot(px-a.targetX,py-a.targetY)<=a.radius && sight(g,a.targetX,a.targetY,h);
  }
  if(kind==='desert') {
    return Math.abs(h.x-a.targetX)<=a.radius+6 && h.y>=a.targetY-46 && h.y-32<=a.targetY && sight(g,a.targetX,a.targetY-12,h);
  }
  if(kind==='depths') {
    return h.x+6>=a.targetX-a.width/2 && h.x-6<=a.targetX+a.width/2 &&
      h.y>=a.targetY-a.height && h.y-32<=a.targetY && sight(g,a.targetX,a.targetY-12,h);
  }
  for(let i=1;i<a.points.length;i++) {
    // Re-trace committed segments so a newly built wall still provides cover.
    const from=a.points[i-1],to=a.points[i],ray=trace(g,from,to.x-from.x,to.y-from.y,Math.hypot(to.x-from.x,to.y-from.y));
    if(lineHits(h,from,ray.end,a.width/2)) return true;
    if(ray.wall) break;
  }
  return false;
}
function finishAttack(m,r) {
  phase(m,'recover');
  r.turn++;r.last=m.attack.kind;r.miss=!m.hit;r.facing=m.dir;
  if(m.attack.signature) {
    const pair=signatureGroup(m.biome).pairs[m.biome];
    r.nextSignature=r.nextSignature==null ? Number(m.attack.kind===pair[0]) : null;
  } else r.lastTactic=r.last;
}
function step(g,m,dt) {
  m.disengaged=!inMiniArena(m,g.h);
  if(m.disengaged || g.h.hp<=0 || g.noclip || g.respawn>0) {
    if(m.phase==='warning' || m.phase==='attack') phase(m,'recover');
    if(m.read){
      if(!g.h.shadow)m.read.x=g.h.x;
      m.read.walking=false;m.read.still=0;m.read.vx=0;
    }
    m.attack=null;m.time=0;return false;
  }
  // Keep the last visible position. Committed attacks still test the real body.
  const hidden=g.h.shadow>0;
  const r=hidden ? m.read : observe(m,g.h,dt);
  if(hidden && r){r.walking=false;r.vx=0;r.still=0;}
  if(hidden && m.phase==='idle') {
    if(r)reposition(g,m,dt);
    return false;
  }
  m.time+=dt;
  const s=special(m.attack)?m.attack:styles[m.biome];
  if(m.phase==='idle') {
    if(m.time>=(r.turn ? .24 : idleTime))prepare(g,m);
    else if(r.turn)reposition(g,m,dt);
    return false;
  }
  if(m.phase==='warning') {
    if(m.time+1e-9>=s.warning) {
      if(m.biome==='desert' && !special(m.attack)) {
        if(!moveBody(g,m,m.attack.targetX,m.attack.targetY)) {finishAttack(m,r);return false;}
      }
      phase(m,'attack');
    }
    return false;
  }
  if(m.phase==='recover') {
    if(m.biome==='sky') {
      const floor=floorAt(g,m.x,m.homeY);
      if(floor!==null) moveBody(g,m,m.x,floor);
    }
    if(m.time>.25)reposition(g,m,dt);
    if(m.time+1e-9>=s.recovery) {m.attack=null;phase(m,'idle');}
    return false;
  }
  if(m.phase!=='attack' || !m.attack) {phase(m,'idle');return false;}
  const hit=active(g,m,dt) && !m.hit;
  if(hit)m.hit=true;
  if(m.phase==='recover' || m.time+1e-9>=s.active)finishAttack(m,r);
  return hit;
}
export function tickMiniBoss(g,dt) {
  const m=g.miniBoss;
  if(!m || m.hp<=0 || !styles[m.biome] || !Number.isFinite(dt) || dt<=0) return false;
  let left=dt,hit=false;
  while(left>1e-9) {
    const slice=Math.min(left,1/120);left-=slice;
    hit=step(g,m,slice)||hit;
  }
  return hit;
}

export function drawMiniAttack(b,m,cam,t=0,g) {
  if(!m || m.hp<=0 || !m.attack || !['warning','attack'].includes(m.phase)) return;
  const live=m.phase==='attack',style=styles[m.biome];
  let a=m.attack;
  if(special(a)) {
    const progress=clamp(m.time/(live?a.active:a.warning),0,1);
    return handler(m.biome,a).draw(b,m,a,cam,live,progress,g,tools);
  }
  // Keep the committed tell. During the strike the same terrain trace as active()
  // stops the artwork at new cover, including loss of the second optical path.
  if(g && live && (m.biome==='jungle' || m.biome==='crystal')) {
    for(let i=1;i<a.points.length;i++) {
      const p=a.points[i-1],q=a.points[i],dx=q.x-p.x,dy=q.y-p.y;
      const ray=trace(g,p,dx,dy,Math.hypot(dx,dy));
      if(ray.wall) {
        a={...a,points:[...a.points.slice(0,i),ray.end],reflection:i>1?a.reflection:null};
        break;
      }
    }
  }
  const elapsed=Number.isFinite(m.time)?m.time:t;
  paintMiniAttack(b,m,a,cam,live,elapsed,elapsed/(live?style.active:style.warning));
}
