import { blocked, solid } from './terrain.js';
import { enemyHealth } from './difficulty.js';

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
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const point=(x,y)=>({x,y});
function floorAt(g,x,y) {
  for(let feet=Math.ceil(y-24);feet<=y+32;feet++)
    if(!blocked(g,x,feet,12,24) && solid(g,x,feet)) return feet;
  return null;
}
function supported(g,x,y) {
  return [-10,0,10].every(dx=>solid(g,x+dx,y+1));
}

export function createMiniBoss(g,site) {
  if(!Object.hasOwn(styles,site?.biome) || !Number.isFinite(site.x) || !Number.isFinite(site.y)) return null;
  const y=floorAt(g,site.x,site.y);
  if(y===null || !supported(g,site.x,y)) return null;
  const arena={left:site.x,right:site.x,y};
  for(const dir of [-1,1]) {
    let feet=y;
    for(let d=8;d<=160;d+=8) {
      const x=site.x+dir*d,next=floorAt(g,x,feet);
      if(x<g.map.west+12 || x>g.map.east-12 || next===null || Math.abs(next-feet)>16 || !supported(g,x,next)) break;
      feet=next;arena[dir<0?'left':'right']=x;
    }
  }
  if(arena.right-arena.left<(['crystal','mushroom'].includes(site.biome)?64:80)) return null;
  const x=clamp(site.x+(site.offset??48),arena.left,arena.right),feet=floorAt(g,x,y);
  if(feet===null) return null;
  const maxHp=enemyHealth(g,12);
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
function prepare(g,m) {
  const h=g.h,a={startX:m.x,startY:m.y,points:[]};
  m.dir=Math.sign(h.x-m.x)||m.dir||1;m.hit=false;
  const tx=clamp(h.x,m.arena.left,m.arena.right),ty=floorAt(g,tx,m.y)??m.y;
  a.targetX=tx;a.targetY=ty;
  const origin=point(m.x,m.y-18);
  if(m.biome==='valley') {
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
function inArena(m,h) {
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
function step(g,m,dt) {
  if(!inArena(m,g.h) || g.h.hp<=0 || g.noclip || g.respawn>0) {
    if(m.phase==='warning' || m.phase==='attack') phase(m,'recover');
    m.attack=null;m.time=0;return false;
  }
  m.time+=dt;
  const s=styles[m.biome];
  if(m.phase==='idle') {if(m.time>=.6) prepare(g,m);return false;}
  if(m.phase==='warning') {
    if(m.time+1e-9>=s.warning) {
      if(m.biome==='desert') {
        if(!moveBody(g,m,m.attack.targetX,m.attack.targetY)) {phase(m,'recover');return false;}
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
    if(m.time+1e-9>=s.recovery) {m.attack=null;phase(m,'idle');}
    return false;
  }
  if(m.phase!=='attack' || !m.attack) {phase(m,'idle');return false;}
  const hit=active(g,m,dt) && !m.hit;
  if(hit)m.hit=true;
  if(m.phase==='attack' && m.time+1e-9>=s.active) phase(m,'recover');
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

export function drawMiniAttack(b,m,cam,t=0) {
  if(!m || m.hp<=0 || !m.attack || !['warning','attack'].includes(m.phase)) return;
  const a=m.attack,color=m.phase==='attack'?styles[m.biome].color:'fff2b1';
  const line=(p,q,width=1)=>b.line(p.x-cam,p.y,q.x-cam,q.y,color,width);
  if(m.biome==='mushroom') {
    for(let i=0;i<32;i++) {
      const angle=i*Math.PI/16,next=(i+1)*Math.PI/16;
      line(point(a.targetX+Math.cos(angle)*a.radius,a.targetY+Math.sin(angle)*a.radius),
        point(a.targetX+Math.cos(next)*a.radius,a.targetY+Math.sin(next)*a.radius));
    }
    if(m.phase==='attack') for(let i=0;i<12;i++) {
      const angle=i*2.4+t,r=(i*11+t*16)%a.radius;
      b.r(a.targetX+Math.cos(angle)*r-cam,a.targetY+Math.sin(angle)*r,2,2,color);
    }
  } else if(m.biome==='depths' || m.biome==='desert') {
    const half=m.biome==='depths'?a.width/2:a.radius,height=m.biome==='depths'?a.height:46;
    const x=a.targetX-cam;
    b.line(x-half,a.targetY,x+half,a.targetY,color,2);
    b.line(x-half,a.targetY,x-half,a.targetY-height,color);
    b.line(x+half,a.targetY,x+half,a.targetY-height,color);
    if(m.phase==='attack') for(let i=-half;i<=half;i+=8)b.line(x+i,a.targetY,x+i,a.targetY-height,color,2);
  } else if(m.biome==='frost') {
    for(const shard of a.shards) {
      if(m.phase==='warning') line(a.points[0],shard.end);
      else if(shard.alive) b.star(shard.x-cam,shard.y,3,color);
    }
  } else {
    for(let i=1;i<a.points.length;i++) {
      const body=['valley','sky'].includes(m.biome),p=a.points[i-1],q=a.points[i];
      line(point(p.x,p.y-(body?12:0)),point(q.x,q.y-(body?12:0)),body?24:a.width||2);
    }
    if(a.reflection)b.star(a.reflection.x-cam,a.reflection.y,4,color);
  }
}
