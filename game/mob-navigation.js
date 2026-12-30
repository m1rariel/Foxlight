import { CELL, materialAt } from './grid.js';
import { blocked, solid, vertical } from './terrain.js';
import { mobProtected } from './mob-perception.js';

export const mobWidth = 12, mobHeight = 17, mobGravity = 520;
const width = mobWidth, height = mobHeight;
const climbers = new Set(['snail', 'centipede']);
const jumpers = new Set(['frog', 'amanita', 'leopard', 'hound', 'ibex', 'mimic']);
const snap = x => Math.round(x / CELL) * CELL;

// Match the footprint used by movement, including a single supported foot.
export function mobSupported(g,m) {
  return vertical(g,m,m.y,width,height)===m.y;
}

export function iceUnderfoot(g, m) {
  return g.map.biomeAt?.(m.x, m.y) === 'frost' &&
    materialAt(g.grid, m.x, m.y, 'front', g.map.baseAt) === 'stone';
}

// A one-pixel probe at the leading foot must see platforms from above,
// without counting the trailing foot when it is already at a cliff.
export function floorAhead(g,x,y,depth) {
  // The lower lip of an ascending ramp can already be above the feet.
  if(solid(g,x,y+1)) return true;
  const from=y%CELL===0?y-1:y;
  return Number.isFinite(vertical(g,{x:Math.floor(x)+.5,y:from},y+depth,.5,height));
}

export function dropAhead(g, body, dir, depth = 3) {
  return !floorAhead(g,body.x+dir*width,body.y,depth*CELL+1);
}

function open(g,x,y) {
  return x>=g.map.west+width && x<=g.map.east-width && y>=g.map.top+height &&
    y<=g.map.bottom && !mobProtected(g,x) && !blocked(g,x,y,width,height);
}

// A landing must be reachable through the *whole* arc, including headroom.
// The movement itself uses the same swept collisions as any other creature.
export function jumpVelocity(g,m,dir) {
  if (!jumpers.has(m.id) || !dir) return null;
  const duration = .6, vy = -mobGravity*duration/2;
  for (const cells of [3,4]) {
    const dx = dir*cells*CELL;
    if (!mobSupported(g,{x:m.x+dx,y:m.y})) continue;
    let clear = true;
    for (let i=1;i<=24;i++) {
      const t=duration*i/24;
      if (!open(g,m.x+dx*i/24,m.y+vy*t+mobGravity*t*t/2)) { clear=false; break; }
    }
    if (clear) return {vx:dx/duration,vy};
  }
  return null;
}

// A crawler grips a solid face, never empty space. A removed wall releases it.
function canGrip(m) {
  return climbers.has(m.id) && !(m.hurt>0) && !(Math.abs(m.knock)>1);
}

export function ceilingGrip(g,m) {
  return canGrip(m) && m.y-height>g.map.top &&
    vertical(g,m,m.y-.001,width,height)===m.y;
}

export function climb(g,m,dir,dy) {
  if (!canGrip(m) || !dir) return false;
  const side=m.x+dir*(width+.5);
  if (!solid(g,side,m.y-.001) && !solid(g,side,m.y-height+1)) return false;
  if (vertical(g,m,m.y-dy,width,height)===m.y) return false;
  m.vy=0;
  return true;
}

// Small local search, only for a blocked flight or a destination on another
// level. Adjacent ground nodes require a clear step and a supported landing.
function route(g,m,tx,ty,fly) {
  const start={x:snap(m.x),y:snap(m.y)};
  if (!open(g,start.x,start.y)) return [];
  const queue=[start], seen=new Set([start.x+','+start.y]);
  for (let i=0;i<queue.length && i<192;i++) {
    // Prefer the closest frontier cell so open air cannot consume the
    // entire search budget before we round a short wall.
    let nearest=i;
    for (let j=i+1;j<queue.length;j++)
      if (queue[j].distance<queue[nearest].distance) nearest=j;
    const node=queue[nearest];
    queue[nearest]=queue[i]; queue[i]=node;
    if (Math.abs(node.x-tx)<=CELL && Math.abs(node.y-ty)<=CELL) {
      const path=[];
      for(let p=node;p.parent;p=p.parent) path.push(p);
      return path;
    }
    const toward=Math.sign(tx-node.x)||1;
    const steps=fly?[[toward,0],[-toward,0],[0,-1],[0,1]]:[[toward,0],[-toward,0]];
    for (const [dx,dy] of steps) {
      const x=node.x+dx*CELL;
      let y=node.y+dy*CELL;
      if (!fly) {
        if (blocked(g,x,y,width,height)) {
          y-=CELL;
          if (!open(g,node.x,y)) continue;
        } else {
          y=vertical(g,{x,y},y+3*CELL,width,height);
          if (!Number.isFinite(y)) continue;
        }
      }
      const key=x+','+y;
      if (seen.has(key) || !open(g,x,y)) continue;
      seen.add(key);
      queue.push({x,y,parent:node,distance:Math.abs(tx-x)+Math.abs(ty-y)});
    }
  }
  return [];
}

export function waypoint(g,m,tx,ty,fly,dt) {
  const a=m.ai;
  a.replan=(a.replan||0)-dt;
  if (a.replan<=0 || Math.abs(tx-a.goalX)>CELL || Math.abs(ty-a.goalY)>CELL) {
    a.replan=.6;
    a.goalX=tx; a.goalY=ty;
    a.route=route(g,m,tx,ty,fly);
  }
  while (a.route?.length) {
    const p=a.route.at(-1);
    if (Math.abs(p.x-m.x)>1 || (fly && Math.abs(p.y-m.y)>1)) return p;
    a.route.pop();
  }
  return null;
}

// Give up a blocked approach, keep the last known goal private to this
// attempt and briefly ignore it while making space to turn around.
export function checkProgress(m,dt,tx,ty) {
  const p=m.perception;
  if (!p.visible) { m.progress=null; return; }
  const last=m.progress;
  if (!last || Math.hypot(m.x-last.x,m.y-last.y)>4 ||
      Math.hypot(tx-last.tx,ty-last.ty)>CELL) {
    m.progress={x:m.x,y:m.y,tx,ty,time:0};
    return;
  }
  last.time+=dt;
  if (last.time<1.25) return;
  p.engaged=p.visible=p.searching=false;
  p.returning=true;
  p.withdraw=3;
  p.shelterX=Math.abs(m.home-m.x)>CELL ? m.home :
    m.x+(Math.sign(m.x-tx)||-m.dir||1)*2*CELL;
  m.heard=null;
  m.progress=null;
}
