import { chosen } from './talents.js';
import { CELL, chunkOf, gridRevision, materialAt, mine } from './grid.js';
import { behindWall, closestOre, sensesOre } from './abilities.js';
import { blockTarget, editBlock } from './terrain.js';
import { insert } from './stock.js';
import { combatTargets } from './mini-sites.js';
import { mobLineOfSight, mobProtected } from './mob-perception.js';
import { hop } from './slime-motion.js';

const origin = p => Math.floor(p/CELL)*CELL;
const front = (g,x,y) => materialAt(g.grid,x,y,'front',g.map.baseAt);

// Keep one connected-component scan per world. Crossing a cell centre
// changes the far edge of the scan, crossing a seam changes its near edge.
const oreScans=new WeakMap();
function nearbyVeins(g,x,y,radius) {
  const left=origin(x-radius)+CELL/2, top=origin(y-radius)+CELL/2;
  const right=origin(x+radius-CELL/2), bottom=origin(y+radius-CELL/2);
  const revision=gridRevision(g.grid), base=g.map.baseAt;
  const last=oreScans.get(g);
  if (last && last.revision===revision && last.base===base &&
      last.left===left && last.top===top && last.right===right && last.bottom===bottom)
    return last.veins;
  const veins=[], cells=new Map();
  for (let v=top;v<=y+radius;v+=CELL)
    for (let u=left;u<=x+radius;u+=CELL) {
      const id=front(g,u,v);
      if (sensesOre(id)) cells.set(u+','+v,{x:u,y:v,id});
    }
  // A connected vein contributes only its nearest visible cell.
  for (const [key,start] of cells) {
    cells.delete(key);
    const queue=[start];
    for (const p of queue) {
      for (const [u,v] of [[p.x-CELL,p.y],[p.x+CELL,p.y],[p.x,p.y-CELL],[p.x,p.y+CELL]]) {
        const k=u+','+v, next=cells.get(k);
        if (next?.id===p.id) { cells.delete(k); queue.push(next); }
      }
    }
    veins.push(queue);
  }
  oreScans.set(g,{revision,base,left,top,right,bottom,veins});
  return veins;
}

export function sensedOres(g) {
  if (!chosen(g.h,10,'a')) return [closestOre(g)].filter(Boolean);
  const x=g.h.x, y=g.h.y-CELL, radius=8*CELL;
  const distance=p=>Math.hypot(p.x-x,p.y-y);
  // The hero can move within the same scan, and surface nodes can respawn.
  const deposits=[];
  for(const vein of nearbyVeins(g,x,y,radius)) {
    let best=vein[0];
    for(const p of vein)if(distance(p)<distance(best))best=p;
    deposits.push({x:best.x,y:best.y});
  }
  for (const n of g.nodes) if (n.kind==='ore' && !(n.respawn>0))
    deposits.push({x:n.x,y:n.y-8});
  return deposits.filter(p=>distance(p)<=radius).sort((a,b)=>distance(a)-distance(b)).slice(0,2);
}

function listen(g,dt) {
  const heard=new Map();
  for (const m of g.slimes) {
    const y=m.y-hop(m)-10;
    if (m.hp<=0 || m.respawn>0 || !behindWall(g,m.x,y)) continue;
    const last=g.rabbitHeard?.get(m);
    const dx=last ? m.x-last.x : 0, dy=last ? y-last.y : 0;
    const moving=Math.hypot(dx,dy)>.001;
    heard.set(m,{x:m.x,y, angle:moving ? Math.atan2(dy,dx) : last?.angle,
      left:last?.angle===undefined ? 1.5 : Math.max(0,last.left-dt)});
  }
  g.rabbitHeard=heard;
}

// Validate each complete cross-section against the preceding excavations.
// Copy only touched chunks and inventory cells. Preview never edits the world.
function tunnel(g,down,length) {
  const {h}=g, cells=[], targets=[];
  const chunks={...g.grid.chunks};
  const draft=Object.assign(Object.create(g),{grid:{chunks},pack:{...g.pack,cells:g.pack.cells.slice()}});
  const first=h.face>0 ? Math.ceil((h.x+6)/CELL)*CELL : origin(h.x-6)-CELL;
  for (let i=0;i<length;i++) {
    const slice=[];
    if (down) {
      for (let x=origin(h.x-6);x<h.x+6;x+=CELL) slice.push({x,y:origin(h.y)+i*CELL});
    } else {
      for (let y=origin(h.y-1);y>=origin(h.y-2*CELL);y-=CELL)
        slice.push({x:first+h.face*i*CELL,y});
    }
    // Measure the third slice from inside the already cleared tunnel.
    if (i===2) draft.h={...h,x:h.x+(down?0:h.face*CELL),y:h.y+(down?CELL:0)};
    const batch=[];
    for (const p of slice) {
      if (combatTargets(g).some(m=>m.hp>0 && !(m.respawn>0) &&
          Math.abs(m.x-p.x-8)<14 && Math.abs(m.y-hop(m)-10-p.y-8)<18)) return null;
      if (!front(draft,p.x,p.y)) continue;
      const target=blockTarget(draft,p);
      if (!target?.ok || target.part || target.decor ||
          !insert(draft.pack,target.material,1,g.materials?.wood.get(p.x+','+p.y)))
        return targets.length ? {cells,targets} : null;
      batch.push(target);
    }
    for (const p of batch) {
      const index=chunkOf(p.x);
      if (chunks[index]===g.grid.chunks[index]) chunks[index]={...chunks[index]};
      mine(draft.grid,p.x,p.y,'front',g.map.baseAt);
      targets.push({target:p,from:draft.h});
    }
    cells.push(...slice);
  }
  return targets.length ? {cells,targets} : null;
}

export function rabbitBurrow(g,down,base) {
  const {h}=g;
  const preview=chosen(h,20,'b');
  if (!preview && !chosen(h,20,'a')) return base(g,down);
  const previous=g.rabbitPreview;
  g.rabbitPreview=null;
  if (!h.grounded || h.grab) return false;
  const plan=tunnel(g,down,preview?2:3);
  if (!plan) return false;
  if (preview) {
    const key=JSON.stringify([down,plan.cells,plan.targets.map(p=>p.target)]);
    if (previous?.key!==key) {
      g.rabbitPreview={key,cells:plan.cells,x:h.x,y:h.y};
      return 'preview';
    }
  }
  for (const {target,from} of plan.targets) {
    const view=from===h ? g : Object.assign(Object.create(g),{h:from});
    editBlock(view,target);
    if (view!==g && view.recipeNotice>g.recipeNotice) g.recipeNotice=view.recipeNotice;
  }
  return true;
}

export function rabbitQuake(g) {
  const {h}=g;
  if (h.species==='rabbit' && (chosen(h,30,'a') || chosen(h,30,'b')))
    g.rabbitLanding={x:h.x,y:h.y};
}

export function ultimate(g) {
  const {h}=g;
  if (h.species!=='rabbit' || !g.rabbitLanding || h.hp<=0 || h.grab || h.stun>0 ||
      g.noclip || g.respawn>0 || g.ultimateCooldown>0 || g.expedition) return false;
  const gravity=chosen(h,30,'a');
  if (!gravity && !chosen(h,30,'b')) return false;
  g.rabbitEffect={...g.rabbitLanding,gravity,age:0};
  g.rabbitLanding=null;
  return true;
}

export function rabbitGravity(g) {
  const e=g.rabbitEffect;
  return e?.gravity && Math.hypot(g.h.x-e.x,g.h.y-e.y)<=4*CELL ? .65 : 1;
}

function slam(g,e,damageMob,fx) {
  fx(g,'chip',e.x,e.y);
  if (mobProtected(g,g.h.x) || mobProtected(g,e.x)) return;
  for (const m of combatTargets(g)) {
    if (m.hp<=0 || m.respawn>0 || m.ai?.buried || mobProtected(g,m.x)) continue;
    const y=m.y-hop(m);
    if (Math.hypot(m.x-e.x,y-e.y)>3*CELL || !mobLineOfSight(g,e.x,e.y-16,m.x,y-10)) continue;
    damageMob(g,m,y,Math.sign(m.x-e.x)||1,1,{poise:0},e.x);
  }
}

export function tickRabbit(g,dt,damageMob,fx) {
  const {h}=g;
  if (g.respawn>0 || h.hp<=0 || g.noclip) {
    g.rabbitEffect=g.rabbitLanding=g.rabbitPreview=g.rabbitHeard=null;
    return;
  }
  if (chosen(h,10,'b')) listen(g,dt);
  const p=g.rabbitPreview;
  if (p && (!h.grounded || Math.abs(h.x-p.x)>=CELL || h.y!==p.y)) g.rabbitPreview=null;
  const e=g.rabbitEffect;
  if (!e) return;
  const before=e.age;
  e.age+=dt;
  if (!e.gravity) for (const time of [1,4])
    if (before+1e-9<time && e.age+1e-9>=time) slam(g,e,damageMob,fx);
  if (e.age+1e-9>=(e.gravity?5:8)) g.rabbitEffect=null;
}
