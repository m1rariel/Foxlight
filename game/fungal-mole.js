import { blade } from './mob-attack-art.js';
import { sporeRate } from './spores.js';
import { CELL, hasFrontEdit, materialAt } from './grid.js';
import { solid } from './terrain.js';
import { mobProtected } from './mob-perception.js';

const burrowSpeed=105;
// Burrowing follows intact, soft natural soil. Physical feet stay above it so
// collision, save validation and every emergence share the same terrain anchor.
function soft(g,m,x=m.x) {
  if(mobProtected(g,x) || !solid(g,x,m.y+1)) return false;
  for(const px of [x-12,x,x+11]) {
    for(const depth of [1,CELL+1]) {
      if(hasFrontEdit(g.grid,px,m.y+depth) ||
        materialAt(g.grid,px,m.y+depth,'front',g.map.baseAt)!=='dirt') return false;
    }
    if(solid(g,px,m.y-1)) return false;
  }
  return ![...(g.chests??[]),...(g.workbenches??[]),...(g.stations??[])].some(p=>
    Math.abs(p.x-x)<CELL+12 && Math.abs(p.y-m.y)<=CELL);
}
function warn(m,s,perception,ops,kind,x,y) {
  const a=m.ai;
  a.moleMove=kind;a.targetX=x;a.targetY=y;
  a.dir=Math.sign(x-m.x)||m.dir||1;m.dir=a.dir;
  a.windup=(kind==='feint'?.45:s.windup)*perception.reaction;
  a.moleHit=false;a.route=null;m.progress=null;
  ops.stage(m,'warning');
}
function recover(m,ops) {
  m.ai.buried=false;m.ai.moleSurfaceTime=0;m.ai.moleCycle=(m.ai.moleCycle||0)+1;
  ops.finish(m);
}

export function moleStep(g,m,s,dt,perception,seen,ops) {
  if(m.id!=='mole') return false;
  const a=m.ai,h=g.h;
  // A sound is a fixed location and expiry, never a licence to track hidden input.
  if(m.heard?.until>g.t) a.moleNoise={...m.heard};
  const noise=a.moleNoise?.until>g.t?a.moleNoise:null;
  if(perception.returning || a.state==='return') {
    a.buried=false;a.moleNoise=null;return false;
  }
  if(a.state==='recover') {
    a.buried=false;
    if(a.time>=s.cooldown) ops.stage(m,'idle');
    return true;
  }
  if(a.state==='warning') {
    if(m.pack?.canAttack===false || (!perception.visible && !a.buried)) {
      recover(m,ops);return true;
    }
    if(a.buried && !soft(g,m)) {recover(m,ops);return true;}
    if(a.time<a.windup) return true;
    if(a.moleMove==='feint') {
      // The apparent dive leaves the body exposed. Turning is signalled by a
      // fresh claw tell, giving the player a second opportunity to respond.
      warn(m,s,perception,ops,'claws',perception.visible?h.x:a.targetX,h.y);
      a.moleTurn=true;return true;
    }
    a.buried=false;ops.launch(m,s);a.duration=a.moleMove==='eruption'?.32:.26;
    a.vx=a.vy=0;return true;
  }
  if(a.state==='attack') {
    if(a.time>=a.duration) recover(m,ops);
    return true;
  }
  if(a.buried) {
    if(!soft(g,m) || !noise || !perception.engaged) {recover(m,ops);return true;}
    if(m.pack?.canAttack===false) {recover(m,ops);return true;}
    const dx=noise.x-m.x;
    if(Math.abs(dx)<=12 && Math.abs(noise.y-m.y)<=CELL) {
      warn(m,s,perception,ops,'eruption',noise.x,noise.y);return true;
    }
    const step=Math.sign(dx)*Math.min(Math.abs(dx),burrowSpeed*sporeRate(m)*dt);
    if(!soft(g,m,m.x+step) || ops.move(g,m,step,0,false,true)) {
      recover(m,ops);return true;
    }
    m.dir=Math.sign(dx)||m.dir;a.moveRate=1;
    return true;
  }
  if(!perception.engaged) return false;
  const holding=m.pack?.canAttack===false;
  if(!holding && perception.visible && Math.abs(h.x-m.x)<=30 && Math.abs(h.y-m.y)<24) {
    const kind=(a.moleCycle||0)%3===2?'feint':'claws';
    a.moleTurn=false;warn(m,s,perception,ops,kind,h.x,h.y);return true;
  }
  if(!holding && noise && soft(g,m)) {
    a.moleSurfaceTime=(a.moleSurfaceTime||0)+dt;
    const delay=m.plantLit===true ? .15 : m.plantLit===false ? .85 : 0;
    if(a.moleSurfaceTime+1e-9<delay) return true;
    a.moleSurfaceTime=0;a.buried=true;a.moleMove='burrow';a.route=null;m.progress=null;
    return true;
  }
  a.moleSurfaceTime=0;
  // Quiet prey behind cover is left to the shared search/return timer; no
  // subterranean movement can refresh its last known position from sight.
  return false;
}

export function moleContact(g,m) {
  if(m.id!=='mole') return undefined;
  const a=m.ai,h=g.h;
  if(!a || a.buried || !['eruption','claws'].includes(a.moleMove)) return false;
  const dx=(h.x-m.x)*a.dir;
  const hit=a.moleMove==='eruption'?
    Math.abs(h.x-m.x)<=18 && h.y>=m.y-40 && h.y-32<=m.y:
    dx>=-5 && dx<=30 && h.y>=m.y-17 && h.y-32<=m.y;
  if(hit) a.moleHit=true;
  return hit;
}

export function drawMole(b,m,x,feet,cam,g) {
  if(m.id!=='mole' || m.hp<=0 || m.respawn>0 || m.freeze>0 || m.stun>0) return;
  const a=m.ai;if(!a?.moleMove) return;
  const dir=a.dir||m.dir||1;
  if(a.buried) {
    const ripple=(a.time||0)*12%4;
    for(let i=0;i<3;i++) {
      const px=x-i*(m.dir||1)*9;
      b.line(px-4,feet-1,px,feet-3-ripple,'be9d6b');
      b.line(px,feet-3-ripple,px+4,feet-1,'8e704b');
    }
  }
  if(m.warning) {
    if(a.moleMove==='eruption') {
      for(const sign of [-1,1]) blade(b,x+sign*4,feet-3,x+sign*11,feet-10,-sign*3,5,'653d3b','be8756','e2c58f');
    } else {
      blade(b,x+dir*5,feet-12,x+dir*16,feet-19,-dir*3,5,'653d3b','be8756','e2c58f');
      blade(b,x+dir*7,feet-9,x+dir*17,feet-15,-dir*3,5,'653d3b','be8756','e2c58f');
      if(a.moleMove==='feint') b.line(x-dir*5,feet-4,x-dir*13,feet-1,'8e704b');
    }
  } else if(m.attacking) {
    if(a.moleMove==='eruption') {
      for(const dx of [-10,0,10]) blade(b,x+dx,feet-3,x+dx*.7,feet-30,dx*.45,7,'653d3b','be8756','e2c58f');
    } else for(let i=0;i<3;i++) blade(b,x+dir*6,feet-15+i*4,x+dir*(27-i),feet-10+i*4,-dir*4,4,'653d3b','be8756','e2c58f');
  }
}
