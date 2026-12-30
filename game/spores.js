import { dashProtected } from './vitals.js';
import { applyCondition } from './conditions.js';
import { mobLineOfSight, mobProtected } from './mob-perception.js';
import { solid } from './terrain.js';

export const palette={
  poison:'a7e65b', slow:'ffe36b', fatigue:'db9cff', vulnerable:'ff9750', boost:'77dbff',
};
export const sporeRate=m=>m?.sporeBoost?1.15:1;
const fungi=new Set(['amanita','snail','jelly','mantis','mole','puffball']);
export function fungalNeighbor(m,source) {
  return m!==source && fungi.has(m.id) && m.hp>0 && !(m.respawn>0);
}

// Gameplay clouds have their own lifetime. Decorative motes never enter this list.
export function cloud(g,x,y,kind,radius=22,source) {
  if(mobProtected(g,x,0) || solid(g,x,y)) return;
  (g.spores??=[]).push({x,y,kind,radius,source,age:0});
}

export function lastBurst(g,m) {
  (g.bursts??=[]).push({x:m.x,y:m.y-9,left:1});
  g.sounds.push('spore');
}

export function volley(g,m,x,y,kind) {
  const flight=.7, gravity=500;
  for(const offset of [-24,0,24]) {
    const dx=x+offset-m.x, dy=y-(m.y-13);
    (g.sporeSeeds??=[]).push({kind,x:m.x,y:m.y-13,vx:dx/flight,
      vy:dy/flight-gravity*flight/2,gravity,left:flight});
  }
}

function settle(g,p,dt) {
  for(let left=Math.min(dt,p.left);left>1e-9;) {
    const step=Math.min(left,1/120);
    const nx=p.x+p.vx*step,ny=p.y+p.vy*step+p.gravity*step*step/2;
    if(mobProtected(g,nx,0) || nx<g.map.west || nx>g.map.east) return false;
    if(solid(g,nx,ny)) break;
    p.x=nx;p.y=ny;p.vy+=p.gravity*step;
    p.left-=step;left-=step;
    if(p.left>1e-9 && left<=1e-9) return true;
  }
  cloud(g,p.x,p.y,p.kind,16);
  return false;
}

function inside(g,c,x,y) {
  return Math.hypot(c.x-x,c.y-y)<=c.radius && !mobProtected(g,x) &&
    mobLineOfSight(g,c.x,c.y,x,y);
}

export function updateSporeBoost(g,m) {
  if(!g.spores?.length && !m.sporeBoost) return;
  m.sporeBoost=!!g.spores?.some(c=>c.kind==='boost' && fungalNeighbor(m,c.source) &&
    inside(g,c,m.x,m.y-9));
}

export function tickSpores(g,dt) {
  if(!g.spores?.length && !g.sporeSeeds?.length && !g.bursts?.length) return;
  const players=[g,...(g.guests??[])];
  if(g.spores?.length) g.spores=g.spores.filter(c=>{
    c.age+=dt;
    if(c.age>=4-1e-9) return false;
    if(c.kind!=='boost') for(const player of players) {
      const h=player.h;
      if(!player.noclip && !dashProtected(h) && h.hp>0 && inside(player,c,h.x,h.y-16)) {
        applyCondition(h,c.kind);
      }
    }
    return true;
  });
  for(const m of g.slimes) updateSporeBoost(g,m);
  if(g.sporeSeeds?.length) g.sporeSeeds=g.sporeSeeds.filter(p=>settle(g,p,dt));
  if(g.bursts?.length) g.bursts=g.bursts.filter(b=>{
    b.left-=dt;
    if(b.left>1e-9) return true;
    cloud(g,b.x,b.y,'poison',32);
    return false;
  });
}

function mote(b,kind,x,y) {
  const ink=palette[kind];
  if(kind==='poison') {
    b.oval(x,y,2,2,ink);b.p(x,y,'466047');
  } else if(kind==='slow') {
    for(let i=0;i<3;i++) b.r(x-2+i,y-1+i,5-2*i,1,ink);
  } else if(kind==='fatigue') {
    b.line(x-2,y+2,x+1,y-2,ink);
    b.line(x+1,y+2,x+3,y-1,ink);
  } else if(kind==='vulnerable') {
    b.line(x-2,y-2,x+2,y+2,ink);b.line(x-2,y+2,x+2,y-2,ink);
  } else {
    b.r(x-2,y,5,1,ink);b.r(x,y-2,1,5,ink);
  }
}

export function drawSpores(b,g,cam) {
  for(const c of g.spores??[]) {
    const x=c.x-cam;
    if(x < -c.radius || x>b.w+c.radius) continue;
    const count=Math.ceil(c.radius*.66*Math.min(1,(4-c.age)*1.5));
    for(let i=0;i<count;i++) {
      const a=i*2.4+c.age*.58, r=c.radius*(.38+.6*((i*7)%13)/12);
      const u=Math.round(x+Math.cos(a)*r), v=Math.round(c.y+Math.sin(a)*r);
      mote(b,c.kind,u,v);
    }
  }
  for(const p of g.sporeSeeds??[]) {
    const x=p.x-cam;
    b.oval(x,p.y,4,4,'372847');
    mote(b,p.kind,x,p.y);
    b.p(x-1,p.y-2,'fffbdb');
  }
  for(const p of g.bursts??[]) {
    const x=p.x-cam, radius=7+25*(1-p.left);
    b.star(x,p.y,3+Math.round((1-p.left)*5),'fff6ad');
    for(let i=0;i<10;i++) {
      const a=i*Math.PI/5+p.left;
      b.oval(x+radius*Math.cos(a),p.y+radius*Math.sin(a),2,2,i%2?'e6ff76':'ffb852');
    }
  }
}
