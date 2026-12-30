import { countdown } from './countdown.js';
import { blade } from './mob-attack-art.js';
import { sporeRate } from './spores.js';
import { CELL } from './grid.js';
import { aim, runSpeed } from './mob-tactics.js';
import { mobGravity, mobSupported } from './mob-navigation.js';

function warn(g,m,s,p,seen,ops,kind,follow=false) {
  const a=m.ai;
  Object.assign(a,aim(m,g.h,seen));
  a.mantisMove=kind;a.mantisHit=false;a.mantisFollow=follow;
  a.windup=(kind==='feint'?.32:kind==='slash'?.36:kind==='parry'?.24:s.windup)*p.reaction;
  a.route=null;m.progress=null;m.dir=a.dir;
  ops.stage(m,'warning');
}
function finish(m,ops,miss=true) {
  const a=m.ai;
  a.mantisOffBalance=miss;a.mantisCycle=(a.mantisCycle||0)+1;
  a.mantisFollow=false;
  ops.finish(m);
}
function launch(m,s,ops) {
  const a=m.ai;
  ops.launch(m,s);
  if(a.mantisMove==='lunge') {
    a.vx=a.dir*runSpeed*1.8;a.duration=3*CELL/Math.abs(a.vx);a.moveRate=2;
  } else if(a.mantisMove==='jump') {
    a.duration=.6;
    const destination=a.targetX+a.dir*2*CELL;
    a.vx=Math.max(-6*CELL,Math.min(6*CELL,destination-m.x))/a.duration;
    m.vy=-mobGravity*a.duration/2;
  } else {a.vx=0;a.duration=.2;}
}

export function mantisStep(g,m,s,dt,p,seen,ops) {
  if(m.id!=='mantis') return false;
  const a=m.ai,h=g.h;
  a.mantisParryCooldown=countdown(a.mantisParryCooldown||0,dt);
  if(p.returning || a.state==='return') return false;
  if(a.state==='parry') {
    if(!p.visible || a.time>=.55 || m.hurt>0) finish(m,ops,false);
    return true;
  }
  if(a.state==='warning') {
    if(!p.visible || m.pack?.canAttack===false) finish(m,ops,false);
    else if(a.time>=a.windup) {
      if(a.mantisMove==='feint') {
        // The false stroke never has a hit box. The real stroke warns again.
        warn(g,m,s,p,seen,ops,'slash');
        a.mantisSlashes=m.hp<(m.maxHp??s.hp)*.3?3:2;
      } else if(a.mantisMove==='parry') {
        a.mantisParryCooldown=3.5;
        ops.stage(m,'parry');
      } else launch(m,s,ops);
    }
    return true;
  }
  if(a.state==='attack') {
    const step=Math.min(dt,Math.max(0,a.duration-a.time+dt));
    const remaining=a.mantisMove==='lunge'?Math.max(0,3*CELL-Math.abs(m.x-a.startX)):Infinity;
    const distance=Math.sign(a.vx)*Math.min(remaining,Math.abs(a.vx)*step*sporeRate(m));
    const wall=a.vx && ops.move(g,m,distance,0,false,a.mantisMove!=='jump');
    if(a.vx) a.moveRate=a.mantisMove==='jump'?1.3:2;
    if(wall || a.time>=a.duration) {
      if(a.mantisMove==='jump' && !wall) {
        // Land before the independently warned strike behind the hero.
        if(!m.grounded) {a.vx=0;return true;}
        if(p.visible && m.pack?.canAttack!==false) {
          warn(g,m,s,p,seen,ops,'slash');a.mantisSlashes=1;
        } else finish(m,ops,false);
      } else if(a.mantisMove==='slash' && !wall && a.mantisSlashes>1 && p.visible && m.pack?.canAttack!==false) {
        const left=a.mantisSlashes-1;
        warn(g,m,s,p,seen,ops,'slash',true);a.mantisSlashes=left;
      } else finish(m,ops,!a.mantisHit);
    }
    return true;
  }
  if(a.state==='recover') {
    if(a.time>=s.cooldown+(a.mantisOffBalance?.5:0)) {
      a.mantisOffBalance=false;ops.stage(m,'idle');
    }
    return true;
  }
  if(!p.visible || !p.engaged) return false;
  if(m.pack?.canAttack===false) {
    ops.travel(g,m,s,dt,m.pack.x,m.pack.y,p,false,true,false);return true;
  }
  const gap=Math.abs(h.x-m.x);
  if(Math.abs(h.y-m.y)>CELL || !mobSupported(g,m)) return false;
  if(gap<=3*CELL) {
    const cycle=(a.mantisCycle||0)%5;
    let kind=['lunge','slash','jump','feint','parry'][cycle];
    if(kind==='parry' && a.mantisParryCooldown>0) kind='lunge';
    warn(g,m,s,p,seen,ops,kind);
    if(kind==='slash') a.mantisSlashes=m.hp<(m.maxHp??s.hp)*.3?3:2;
    return true;
  }
  // An undisturbed ambusher waits; after its first attack it may pursue.
  if(a.mantisCycle) {
    ops.travel(g,m,s,dt,h.x,h.y,p,false,true,false);return true;
  }
  return false;
}

// The caller has already checked protection and sight.
export function mantisContact(g,m) {
  if(m.id!=='mantis' || !m.ai?.mantisMove) return undefined;
  const a=m.ai,h=g.h;
  if(!['lunge','slash'].includes(a.mantisMove)) return false;
  const dx=(h.x-m.x)*a.dir;
  const hit=h.y>=m.y-17 && h.y-32<=m.y &&
    (a.mantisMove==='lunge'?Math.abs(dx)<18:dx>=-4 && dx<=2*CELL+6);
  if(hit) a.mantisHit=true;
  return hit;
}

// Only a living, unrestrained mantis in its brief, separately warned stance
// can stop one sword strike. Spells and other damage never use this hook.
export function parrySword(m) {
  const a=m.ai;
  if(m.id!=='mantis' || m.hp<=0 || m.respawn>0 || m.freeze>0 || m.stun>0 || m.hurt>0 ||
    a?.state!=='parry' || a.time>=.55) return false;
  a.state='recover';a.time=0;a.mantisOffBalance=false;
  a.mantisCycle=(a.mantisCycle||0)+1;
  a.mantisParryCooldown=3.5;
  m.warning=m.attacking=false;
  return true;
}

// Rendering can dim the intact body in shade without hiding attack tells.
export const mantisCamouflage = m => m.id==='mantis' && m.hp>0 && !(m.respawn>0) && m.plantLit===false &&
  !m.warning && !m.attacking && !m.hurt && !m.stun && !m.freeze &&
  (!m.ai || m.ai.state==='idle') ? .55 : 1;

export function drawMantis(b,m,x,feet,cam,g) {
  if(m.id!=='mantis' || m.hp<=0 || m.respawn>0 || m.stun>0 || m.freeze>0) return;
  const a=m.ai;if(!a?.mantisMove) return;
  const d=a.dir||m.dir||1,color='f5cf83',kind=a.mantisMove;
  if(a.state==='parry' || m.warning && kind==='parry') {
    blade(b,x+d*9,feet-23,x+d*20,feet-7,-d*3,6,'54304c','c16758',color);
    blade(b,x+d*9,feet-7,x+d*20,feet-23,d*3,6,'54304c','c16758',color);
    b.line(x+d*23,feet-21,x+d*23,feet-9,'fff0bc');
  } else if(m.warning) {
    const offset=kind==='feint'?Math.sin(a.time*28)*3:0;
    for(const side of [-1,1]) {
      const y=feet-15+side*7;
      blade(b,x+d*3,feet-15,x+d*(14+offset),y,d*side*4,6,'54304c','c16758',color);
      blade(b,x+d*(14+offset),y,x+d*10,y-side*4,-d*side*2,4,'54304c','c16758','fff0bc');
    }
    if(kind==='jump') b.line(x+d*12,feet-27,x+d*23,feet-33,color);
    if(kind==='feint') b.line(x-d*13,feet-20,x-d*9,feet-24,'a77965');
    if(kind==='slash') for(let i=0;i<(a.mantisSlashes||1);i++)
      b.line(x-6+i*5,feet-31,x-4+i*5,feet-34,color);
  } else if(m.attacking && kind!=='jump') {
    const reach=kind==='lunge'?22:32;
    const sweep=Math.sin(Math.PI*a.time/a.duration);
    for(const side of [-1,1]) blade(b,x+d*4,feet-15+side*9,x+d*reach,feet-15-side*(3+6*sweep),d*side*6,7,'54304c','c16758',color);
  } else if(a.state==='recover' && a.mantisOffBalance) {
    b.line(x-d*10,feet-7,x-d*18,feet-2,'c19a6e');
    b.line(x+d*6,feet-4,x+d*15,feet,color);
  }
}
