import { blade } from './mob-attack-art.js';
import { CELL } from './grid.js';
import { aim, runSpeed } from './mob-tactics.js';
import { ceilingGrip, mobGravity, mobSupported } from './mob-navigation.js';
import { blocked } from './terrain.js';
import { mobProtected } from './mob-perception.js';
import { sporeRate } from './spores.js';

const belongs=m=>m.id==='leopard' || m.id==='centipede';
const allowed=(m,p)=>p.visible && !p.returning && m.pack?.canAttack!==false;
const wounded=m=>m.hp<=(m.maxHp??4)*.5;
const overlap=(h,m)=>h.y>=m.y-17 && h.y-32<=m.y;

function tell(g,m,s,p,seen,ops,kind,count=1) {
  const a=m.ai;
  Object.assign(a,aim(m,g.h,seen));
  a.hunterMove=kind;a.hunterSlashes=count;
  a.windup=({leap:.6,vault:.7,claws:.6,tail:.65,jaws:.7,drop:.8,coil:.7})[kind]*(p.reaction??1);
  if(m.id==='centipede' && wounded(m)) a.windup*=.8;
  a.route=null;a.walkVx=0;a.slide=0;m.progress=null;m.dir=a.dir;
  ops.stage(m,'warning');
}
function finish(m,ops) {
  m.ai.hunterCycle=(m.ai.hunterCycle||0)+1;
  ops.finish(m);
}
function arc(g,m,x,duration) {
  const vy=-mobGravity*duration/2;
  for(let i=1;i<=32;i++) {
    const t=duration*i/32,u=m.x+(x-m.x)*i/32,y=m.y+vy*t+mobGravity*t*t/2;
    if(u<g.map.west+12 || u>g.map.east-12 || mobProtected(g,u) || blocked(g,u,y,12,17)) return false;
  }
  return mobSupported(g,{x,y:m.y});
}
function launch(g,m,s,ops) {
  const a=m.ai,kind=a.hunterMove;
  ops.launch(m,s);
  a.vx=a.vy=0;
  if(m.id==='leopard' && kind!=='leap' && kind!=='vault') m.vy=0;
  a.duration=({claws:.22,tail:.3,jaws:.22,drop:1})[kind]??.65;
  if(kind==='leap' || kind==='vault') {
    a.vx=(a.hunterLandingX-m.x)/a.duration;
    m.vy=-mobGravity*a.duration/2;a.moveRate=m.hp<=(m.maxHp??s.hp)*.3?1.55:1.3;
  } else if(kind==='jaws') {
    a.hunterJawDistance=Math.max(0,Math.min(3*CELL,Math.abs(a.targetX-m.x)-24));
    const speed=runSpeed*1.8*(wounded(m)?1.25:1);
    a.vx=a.hunterJawDistance?a.dir*speed:0;
    a.duration=Math.max(.16,a.hunterJawDistance/speed);a.moveRate=2;
  } else if(kind==='drop') {a.gripping=false;m.vy=56;}
}

export function hunterStep(g,m,s,dt,p,seen,ops) {
  if(!belongs(m)) return false;
  const a=m.ai,h=g.h,cat=m.id==='leopard';
  if(p.returning || a.state==='return') {a.hunterStalk=false;return false;}
  if(a.jump) return false;
  if(!cat) {
    a.gripping=ceilingGrip(g,m) && !(a.state==='attack' && a.hunterMove==='drop');
    if(a.gripping) m.vy=0;
  }
  if(a.state==='evade' && cat) {
    ops.move(g,m,(a.away||-m.dir)*runSpeed*dt,0,false,true);
    if(a.time>=.18) ops.stage(m,'idle');
    return true;
  }
  if(a.state==='shell' && !cat) {
    if(!p.engaged || a.time>=.6) ops.stage(m,'opening');
    return true;
  }
  if(a.state==='opening' && !cat) {
    if(a.time>=.4) {a.hunterMove=null;ops.stage(m,'idle');}
    return true;
  }
  if(a.state==='warning' && a.hunterMove) {
    if(!allowed(m,p) || (a.hunterMove==='drop' && !a.gripping)) finish(m,ops);
    else if(a.time+1e-9>=a.windup) {
      if(a.hunterMove==='coil') ops.stage(m,'shell');
      else launch(g,m,s,ops);
    }
    return true;
  }
  if(a.state==='attack' && a.hunterMove) {
    const kind=a.hunterMove,active=Math.min(dt,Math.max(0,a.duration-(a.time-dt)));
    const remaining=kind==='jaws'?Math.max(0,a.hunterJawDistance-Math.abs(m.x-a.startX)):Infinity;
    const dx=Math.sign(a.vx)*Math.min(remaining,Math.abs(a.vx)*active*sporeRate(m));
    const wall=!!a.vx && ops.move(g,m,dx,0,false,kind==='jaws');
    if(kind==='drop') {
      if(m.grounded || a.time>=a.duration) finish(m,ops);
    } else if(wall || a.time+1e-9>=a.duration) {
      if((kind==='leap' || kind==='vault') && !wall && !m.grounded) {a.vx=0;return true;}
      if(kind==='vault' && !wall && allowed(m,p)) tell(g,m,s,p,seen,ops,'tail');
      else if(kind==='claws' && a.hunterSlashes>1 && allowed(m,p)) tell(g,m,s,p,seen,ops,'claws',a.hunterSlashes-1);
      else finish(m,ops);
    }
    return true;
  }
  if(a.state==='recover' && a.hunterMove) {
    if(a.time>=s.cooldown*(cat && m.hp<=(m.maxHp??s.hp)*.3?.8:1)) {a.hunterMove=null;ops.stage(m,'idle');}
    return true;
  }
  if(a.state!=='idle') return false;
  a.hunterStalk=cat && p.engaged && !p.visible;
  if(!p.visible) {
    if(a.hunterStalk && Number.isFinite(p.targetX)) {
      ops.travel(g,m,s,dt,p.targetX,p.targetY??m.y,p,false,mobSupported(g,m),false);
      return true;
    }
    return false;
  }
  if(m.pack?.canAttack===false) return false;
  const dx=h.x-m.x,dy=h.y-m.y,gap=Math.abs(dx);
  if(!cat && a.gripping && dy>CELL && gap<=CELL) {tell(g,m,s,p,seen,ops,'drop');return true;}
  if(!cat && wounded(m) && (gap>3*CELL || Math.abs(dy)>CELL)) {
    ops.travel(g,m,s,dt*1.25,h.x,h.y,p,false,mobSupported(g,m),false);return true;
  }
  if(Math.abs(dy)>CELL || (!a.gripping && !mobSupported(g,m))) return false;
  if(gap>3*CELL) return false;
  if(cat) {
    const kind=['leap','claws','vault'][(a.hunterCycle||0)%3];
    const landing=kind==='vault'?h.x+(Math.sign(dx)||m.dir)*2*CELL:h.x;
    const use=(kind==='leap'||kind==='vault') && !arc(g,m,landing,.65)?'claws':kind;
    a.hunterLandingX=landing;
    tell(g,m,s,p,seen,ops,use,m.hp<=(m.maxHp??s.hp)*.3?3:2);
  } else tell(g,m,s,p,seen,ops,seen.flurry || (a.hunterCycle||0)%3===2?'coil':'jaws');
  return true;
}

// Shared arbitration enforces sight, terrain, safe zones and one hit per strike.
export function hunterContact(g,m) {
  if(!belongs(m) || !m.ai?.hunterMove) return undefined;
  const a=m.ai,h=g.h,dx=(h.x-m.x)*a.dir;
  if(a.hunterMove==='coil') return false;
  if(a.hunterMove==='drop') return Math.abs(dx)<18 && overlap(h,m);
  if(a.hunterMove==='jaws') return dx>=-6 && dx<=34 && overlap(h,m);
  if(a.hunterMove==='leap' || a.hunterMove==='vault') return m.vy>0 && Math.abs(dx)<18 && overlap(h,m);
  if(a.hunterMove==='claws') return dx>=-6 && dx<=40 && overlap(h,m);
  if(a.hunterMove==='tail') return dx>=-10 && dx<=44 && overlap(h,m);
  return undefined;
}

export function hunterDamage(m,power,heroX) {
  if(m.id!=='centipede') return power;
  const coiled=m.ai?.state==='shell' && m.ai.hunterMove==='coil';
  const percent=coiled?50:Math.abs(heroX-m.x)>=8?150:100;
  const total=(m.shellRemainder||0)+power*percent;
  m.shellRemainder=total%100;
  return Math.floor(total/100);
}

export function drawHunter(b,m,x,feet,cam,g) {
  if(!belongs(m) || m.hp<=0 || m.respawn>0 || m.freeze>0 || m.stun>0) return;
  const a=m.ai;if(!a) return;
  const d=a.dir||m.dir||1,cat=m.id==='leopard',kind=a.hunterMove;
  if(!cat) {
    const plates=Math.max(1,Math.ceil(5*m.hp/(m.maxHp??4)));
    for(let i=0;i<5;i++) {
      const u=x+d*(i-2)*5,y=feet-8-Math.round(Math.sin((a.stride||g.t||0)*4+i)*2);
      if(i<plates) b.line(u-2,y-4,u+2,y-4,'92a7c9',3);
      else {b.r(u-2,y-3,4,2,'d7a5a1');b.p(u+2,y-5,'eee0cf');}
    }
    const age=(g.t||0)-m.hitAt;
    if(plates<5 && age>=0 && age<.5) {
      for(let i=plates;i<5;i++) {
        const side=i%2?1:-1;
        b.line(x+side*(9+age*20),feet-15+age*age*60,
          x+side*(13+age*20),feet-17+age*age*60,'92a7c9',2);
      }
    }
    if(a.state==='shell') {
      b.oval(x,feet-9,13,10,'52637f');b.oval(x,feet-9,7,5,'9db4ce');return;
    }
  }
  if(cat && (a.hunterStalk || m.warning)) {
    const spread=m.warning?14:5;
    for(const side of [-1,1]) blade(b,x-d*6,feet-9,x-d*(18+side*3),feet-12+side*spread,-d*side*4,5,'343551','687ba1','b7c9e7');
  }
  if(!m.warning && !m.attacking) return;
  const c=m.warning?'eff4cb':cat?'dceeff':'bbdd89';
  if(kind==='leap'||kind==='vault') {
    blade(b,x-d*9,feet-3,x+d*12,feet-3,d*2,4,'425171','94aac5',c);
    if(m.warning)b.line(x+d*9,feet-19,x+d*17,feet-25,c);
  } else if(kind==='claws') {
    const reach=m.warning?15:36;
    for(let i=0;i<3;i++)blade(b,x+d*7,feet-18+i*5,x+d*(reach-i),feet-23+i*5,d*4,4,'373951','779ac7',c);
  } else if(kind==='tail') {
    const end=m.warning?19:41;
    const sweep=m.warning?-9:Math.round(10*Math.cos(Math.PI*a.time/a.duration));
    blade(b,x-d*7,feet-8,x+d*end,feet-12+sweep,d*6,8,'2d304b','7789b1',c);
  } else if(kind==='jaws') {
    const reach=m.warning?12:28;
    const gap=m.warning?7:2+Math.round(4*Math.abs(2*a.time/a.duration-1));
    for(const side of [-1,1])blade(b,x+d*7,feet-9,x+d*reach,feet-9+side*gap,d*side*4,6,'2d304b','5d9464',c);
    if(m.warning)for(let i=0;i<3;i++)b.r(x-d*(3+i*5),feet-12,3,2,c);
  } else if(kind==='drop') {
    for(let i=-2;i<=2;i++)b.r(x+4*i,feet+Math.floor(((a.time||0)*38+17*i+40)%25),2,2,c);
  } else if(kind==='coil') {
    for(const side of [-1,1])b.line(x+side*11,feet-13,x+side*5,feet-19,c,2);
  }
}
