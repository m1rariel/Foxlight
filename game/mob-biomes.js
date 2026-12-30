import { countdown } from './countdown.js';
import { biomeMobStats } from './biome-creatures.js';
import { CELL, materialAt } from './grid.js';
import { blocked, solid, vertical } from './terrain.js';
import { fluidAt } from './water.js';
import { lightReaches } from './cave-light.js';
import { mobProtected, mobLineOfSight } from './mob-perception.js';
import { mobWidth as width, mobHeight as height, mobGravity as gravity, waypoint } from './mob-navigation.js';
import { eliteSpeed } from './elite.js';

const limit=(v,n)=>Math.max(-n,Math.min(n,v));
const clear=(g,x,y)=>x>=g.map.west+width && x<=g.map.east-width &&
  !mobProtected(g,x) && !blocked(g,x,y,width,height);
const grounded=(g,m)=>vertical(g,m,m.y,width,height)===m.y;
const front=(g,x,y)=>materialAt(g.grid,x,y,'front',g.map.baseAt);
const lava=(g,x,y)=>front(g,x,y)==='lava' || fluidAt(g,x,y)==='lava';
const dry=(g,x,y)=>![-width,0,width-1].some(d=>lava(g,x+d,y-3)||lava(g,x+d,y));
const sourceY=m=>m.y-14;

function torchAt(g,m) {
  const y=sourceY(m);
  let closest=67, light=null;
  for(const p of g.decor??[]) {
    if(p.item!=='torch' || p.out>0)continue;
    const x=p.x+8, sy=p.y+4, d=Math.hypot(m.x-x,y-sy);
    if(d>66 || d>=closest || !lightReaches(x,sy,m.x,y,(u,v)=>front(g,u,v)))continue;
    closest=d;
    light={x,y:sy,d};
  }
  return light;
}

function walk(g,m,dir,dist,ops) {
  if(!dir || !grounded(g,m))return false;
  const x=m.x+dir*dist, toe=x+dir*(width-1), raised=blocked(g,x,m.y,width,height);
  const y=raised?m.y-CELL:m.y;
  const floor=solid(g,toe,y+1)?y:!raised && solid(g,toe,y+CELL+1)?y+CELL:null;
  if(floor===null || !dry(g,x,floor) || !clear(g,x,y))return false;
  if(raised && !clear(g,m.x,y))return false;
  return !ops.move(g,m,dir*dist,0,raised);
}

function landing(g,x,y) {
  if(!clear(g,x,y) || !dry(g,x,y))return false;
  return solid(g,x-width+1,y+1) && solid(g,x+width-1,y+1);
}

function nearLanding(g,m,dir) {
  // Require both feet and sample the whole arc of a short gap jump.
  for(const distance of [3*CELL,4*CELL]) {
    const dx=dir*distance, duration=.60, vy=-gravity*duration/2;
    if(!landing(g,m.x+dx,m.y))continue;
    let valid=true;
    for(let i=1;i<=24;i++) {
      const t=duration*i/24;
      if(!clear(g,m.x+dx*i/24,m.y+vy*t+gravity*t*t/2)) {valid=false;break;}
    }
    if(valid)return {vx:dx/duration,vy};
  }
}

const blinkClearance=22, blinkReach=34, blinkHeight=21;
function blinkOffsets(preferred,bothSides) {
  const distances=Array.from({length:blinkReach-blinkClearance+1},(_,i)=>blinkClearance+i);
  distances.sort((a,b)=>Math.abs(a-preferred)-Math.abs(b-preferred));
  return bothSides?distances.flatMap(d=>[d,-d]):distances;
}
const impOffsets=blinkOffsets(28,false), phantomOffsets=blinkOffsets(32,true);

// Check the locked target, not the hero's position after a dodge.
function canBlink(g,a,x,y) {
  return Math.abs(a.targetY-(y-14))<blinkHeight &&
    Math.abs(a.targetX-x)<=blinkReach && landing(g,x,y) &&
    mobLineOfSight(g,x,y-14,a.targetX,a.targetY) &&
    mobLineOfSight(g,x,y-8,a.targetX,a.targetY-1);
}

function blinkSpot(g,a,moon) {
  const floors=[a.floor,a.floor-CELL,a.floor+CELL,a.floor+2*CELL];
  for(const offset of moon?phantomOffsets:impOffsets) {
    const x=a.targetX+offset*a.behind;
    for(const y of floors)if(canBlink(g,a,x,y))return {x,y};
  }
}

function fly(g,m,x,y,dt,speed,ops) {
  const a=m.ai;
  const detour=a.obstructed || !mobLineOfSight(g,m.x,sourceY(m),x,y-14);
  const p=detour && waypoint(g,m,x,y,true,dt);
  if(p) {x=p.x;y=p.y;}
  const dx=x-m.x,dy=y-m.y,scale=Math.min(1,speed*dt/(Math.hypot(dx,dy)||1));
  a.obstructed=ops.move(g,m,dx*scale,dy*scale);
}

function prepare(g,m,s,perception,kind,ops) {
  const a=m.ai,h=g.h;
  const floor=vertical(g,h,h.y+4*CELL,6,32);
  const target={targetX:h.x,targetY:h.y-15,floor:Number.isFinite(floor)?floor:h.y,behind:-(h.face||1)};
  const blinkAttack=kind==='mirror'||kind==='blinkClaws';
  const blink=blinkAttack?blinkSpot(g,target,kind==='mirror'):null;
  if(blinkAttack && !blink)return;

  ops.stage(m,'warning');
  Object.assign(a,target,{kind,blink});
  a.dir=m.dir=Math.sign(h.x-m.x)||m.dir||1;
  if(kind==='lightning'||kind==='pillars') {
    a.marks=(kind==='pillars'?[-25,0,25]:[0]).flatMap(offset=>{
      const x=a.targetX+offset;
      const y=vertical(g,{x,y:a.floor-16},a.floor+32,1,1);
      return Number.isFinite(y) && dry(g,x,y) &&
        mobLineOfSight(g,m.x,sourceY(m),x,y-12) ? [{x,y}] : [];
    });
  }
  a.windup=s.windup*perception.reaction;
  a.shot=false;
  a.leaps=0;
  m.didHit=false;
}

function startAttack(g,m,ops) {
  const a=m.ai;
  if(a.kind==='blinkClaws'||a.kind==='mirror') {
    const p=a.blink;
    if(!p || !canBlink(g,a,p.x,p.y) || (Math.abs(p.x-g.h.x)<blinkClearance && Math.abs(p.y-g.h.y)<32)) {
      ops.finish(m);
      return;
    }
    a.origin={x:m.x,y:m.y};
    m.x=p.x;m.y=p.y;m.vy=0;
    a.dir=m.dir=Math.sign(a.targetX-m.x)||m.dir;
  }
  a.duration={drop:Math.max(.46,(a.floor-m.y)/300+.15),bounds:1.40,dash:.32,gust:.34,orb:.32,lightning:.23,pillars:.32,wave:.44,mirror:.33}[a.kind]??.28;
  if(a.kind==='bounds')m.vy=-111;
  ops.stage(m,'attack');
}

function attack(g,m,dt,ops) {
  const a=m.ai;
  if(a.time+1e-8>=a.duration) {ops.finish(m);return;}
  if(a.kind==='drop') {
    ops.move(g,m,limit(a.targetX-m.x,112*dt),limit(a.floor-m.y,300*dt));
  } else if(a.kind==='dash') {
    walk(g,m,a.dir,182*dt,ops);
  } else if(a.kind==='bounds') {
    if(a.leaps<2 && m.vy>=0 && grounded(g,m)) {
      a.leaps++;
      m.vy=-111;
      m.didHit=false;
    }
    const x=m.x+a.dir*156*dt;
    if(!grounded(g,m) && solid(g,x+a.dir*width,a.startY+1) && dry(g,x,a.startY))
      ops.move(g,m,x-m.x,0);
  } else if((a.kind==='orb'||a.kind==='gust') && !a.shot && a.time>=.09) {
    a.shot=true;
    ops.shoot(g,m,a.kind==='orb'?'skyOrb':'skyGust',a.targetX,a.targetY);
  }
}

export function biomeMobStep(g,m,s,dt,perception,_seen,ops) {
  const a=m.ai,h=g.h,id=m.id;
  if(a.state==='return' && !perception.returning)ops.stage(m,'idle');
  const light=m.zone==='crystal'?torchAt(g,m):null;
  a.lit=!!light;
  a.gripping=false;
  a.camouflaged=id==='living-geode' && Math.hypot(h.x-m.x,h.y-m.y)>34 &&
    !(m.hurt>0) && a.state==='idle';
  if(id==='crystal-crab' && light?.d<=42) {
    if(a.state!=='shell')ops.stage(m,'shell');
    return true;
  }
  if(id==='crystal-crab' && a.state==='shell')ops.stage(m,'opening');
  if(a.state==='opening') {
    if(a.time>=.45)ops.stage(m,'idle');
    return true;
  }
  if(id==='floating-eye') {
    if(light?.d<=42 && !a.dazzled) {
      a.blind=1.25;
      a.dazzled=true;
      ops.finish(m);
    }
    if(!light || light.d>48)a.dazzled=false;
    a.blind=countdown(a.blind||0,dt);
    if(a.blind>0)return true;
  }
  if(id==='shadow-spirit' && light) {
    if(a.state!=='idle')ops.stage(m,'idle');
    const d=Math.sign(m.x-light.x)||-m.dir||1;
    m.dir=d;
    ops.move(g,m,d*65*dt,limit((m.y-14-light.y)*2,32)*dt);
    return true;
  }
  if(a.jump) {
    if(m.hurt>0 || ops.move(g,m,a.jump.vx*dt,0))a.jump.vx=0;
    if(grounded(g,m) && m.vy>=0) {a.jump=0;ops.finish(m);}
    return true;
  }
  if(a.state==='warning') {
    if(a.time+1e-8>=a.windup) {a.startY=m.y;startAttack(g,m,ops);}
    return true;
  }
  if(a.state==='attack') {attack(g,m,dt,ops);return true;}
  if(a.state==='recover') {
    if(s.fly && id!=='glass-spider' && a.time<.32 && perception.visible)
      fly(g,m,m.x,Math.min(h.y-5,m.y+32),dt,60,ops);
    if(a.time<s.cooldown)return true;
    ops.stage(m,'idle');
  }

  const active=perception.visible && a.state!=='return' && (!m.pack || m.pack.canAttack);
  const distance=Math.hypot(h.x-m.x,h.y-15-sourceY(m));
  const dir=Math.sign(h.x-m.x)||m.dir||1;
  const supported=s.fly || grounded(g,m);
  // During a return, use the saved home position even if the ceiling is higher.
  if(id==='glass-spider' && !perception.returning) {
    const roof=vertical(g,m,m.y-5*CELL,width,height);
    if(Number.isFinite(roof) && Math.abs(m.y-roof)>1)ops.move(g,m,0,-Math.min(m.y-roof,95*dt));
    else if(!Number.isFinite(roof) && m.y>m.homeY+2)fly(g,m,m.home,m.homeY,dt,87,ops);
    else if(active && Math.abs(h.x-m.x)<=s.reach)prepare(g,m,s,perception,'drop',ops);
    else if(Number.isFinite(roof) && perception.engaged)ops.move(g,m,dir*32*dt,0);

    return true;
  }
  if(a.camouflaged)return true;

  const edge=supported && !s.fly && !solid(g,m.x+dir*(width+3),m.y+1);
  let kind=s.action, reach=s.reach;
  if(id==='sky-automaton' && !edge) {kind='fist';reach=32;}
  if(id==='star-deer') {
    if(a.backing>0) {
      const elapsed=Math.min(a.backing,dt);
      a.backing-=elapsed;
      m.dir=-dir;
      walk(g,m,-dir,50*elapsed,ops);
      return true;
    }
    if(active && edge) {
      const leap=nearLanding(g,m,dir);
      if(leap) {a.jump=leap;m.vy=leap.vy;m.dir=dir;}
      else {a.backing=.55;}
      return true;
    }
  }
  const flank=id!=='cloud-drake' || (m.x-h.x)*(h.face||1)<=-18;
  if(active && flank && supported && distance<=reach && (s.fly || Math.abs(h.y-m.y)<CELL ||
      ['orb','pillars','mirror','blinkClaws'].includes(kind))) {
    if(kind!=='dash' || !edge) {
      prepare(g,m,s,perception,kind,ops);
      return true;
    }
  }

  let tx=perception.engaged?perception.targetX:m.home,ty=perception.engaged?perception.targetY-10:m.homeY;
  if(id==='prism-moth' && light) {tx=light.x;ty=light.y+12;}
  if(id==='cloud-drake' && perception.visible) {
    tx=h.x-(h.face||1)*3*CELL;
    ty=h.y-30;
  }
  if(!perception.engaged && !perception.returning && s.fly && !light) {
    const phase=(g.t||0)*1.5;
    tx=m.home+Math.sin(phase)*20;
    ty=m.homeY+Math.cos(phase)*8;
  }
  if(Math.abs(tx-m.x)>2)m.dir=Math.sign(tx-m.x);
  const speed=(s.heavy?49:73)*eliteSpeed(m);
  if(s.fly)fly(g,m,tx,ty,dt,speed,ops);
  else if(Math.abs(tx-m.x)>3)walk(g,m,Math.sign(tx-m.x),Math.min(speed*dt,Math.abs(tx-m.x)),ops);
  return true;
}

// Cover stops a locked beam at the first tile.
export function beamEnd(g,m) {
  const a=m.ai, dx=a.targetX-m.x, dy=a.targetY-sourceY(m), n=Math.max(1,Math.ceil(Math.hypot(dx,dy)/3));
  let x=m.x,y=sourceY(m);
  for(let i=1;i<=n;i++) {
    const u=m.x+dx*i/n,v=sourceY(m)+dy*i/n;
    if(solid(g,u,v))break;
    x=u;y=v;
  }
  return {x,y};
}

export function biomeMobContact(g,m,s) {
  const a=m.ai,h=g.h, x=h.x, y=h.y-15;
  const distance=Math.hypot(x-m.x,y-sourceY(m));
  const melee=(r,v=21)=>(x-m.x)*a.dir>=-6 && Math.abs(x-m.x)<=r && Math.abs(y-sourceY(m))<v;
  if(a.time<.0625)return false;
  switch(a.kind) {
    case 'beam': {
      const end=beamEnd(g,m), dx=end.x-m.x,dy=end.y-sourceY(m);
      const f=((x-m.x)*dx+(y-sourceY(m))*dy)/(dx*dx+dy*dy || 1);
      return f>=0 && f<=1.05 && Math.hypot(x-(m.x+dx*f),y-(sourceY(m)+dy*f))<=8;
    }
    case 'dust':return distance<=s.reach*Math.min(1,a.time/.24) && (x-m.x)*a.dir>=-5;
    case 'wave':return Math.abs(distance-64*Math.min(1,a.time/.38))<=9;
    case 'lightning':return a.marks.some(p=>Math.abs(x-p.x)<=10 && h.y>=p.y-52 && h.y<=p.y+20);
    case 'pillars':return a.marks.some(p=>Math.abs(x-p.x)<=7 && h.y>=p.y-44 && h.y<=p.y+16);
    case 'orb':case 'gust':return false;
    case 'bounds':return m.vy>=0 && melee(20);
    case 'drop':return Math.abs(x-m.x)<=17 && Math.abs(h.y-m.y)<=28;
    case 'fist':return melee(32);
    case 'blinkClaws':case 'mirror':return melee(blinkReach,blinkHeight);
    default:return melee(s.reach);
  }
}

export const biomeAction = {step:biomeMobStep,contact:biomeMobContact};
export const biomeOpacity=m=>m.id==='glass-spider' && !m.ai?.lit && !m.warning && !m.attacking && !(m.hurt>0)
  ? .31 : m.id==='ash-imp' && m.warning && m.ai?.blink && m.ai.time>m.ai.windup*.45 ? 0 : 1;
export const isBiomeMob=m=>Object.hasOwn(biomeMobStats,m.id);
