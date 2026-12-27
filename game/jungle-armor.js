import { blade, pincer } from './mob-attack-art.js';
import { CELL } from './grid.js';
import { aim, runSpeed, shellDamage } from './mob-tactics.js';
import { vertical } from './terrain.js';

const belongs=m=>m.id==='crab' || m.id==='doll';
const allowed=(m,p)=>p.visible && !p.returning && m.pack?.canAttack!==false;
const overlap=(h,m)=>h.y>=m.y-17 && h.y-32<=m.y;

// Integer HP, with signed hundredths retained across hits and saves.
export function armorDamage(m,power,heroX) {
  if(m.id!=='crab') return power;
  if(m.ai?.state==='shell') return shellDamage(m,power);
  if(m.ai?.state==='opening') return power;
  const front=(heroX-m.x)*(m.dir||1)>=0;
  const total=power*(front?70:150)+(m.armorRemainder||0);
  const damage=Math.floor((total+50)/100);
  m.armorRemainder=total-damage*100;
  return damage;
}

function tell(g,m,p,seen,ops,move) {
  const a=m.ai;
  ops.stage(m,'warning');
  Object.assign(a,aim(m,g.h,seen));
  m.dir=a.dir;a.move=move;a.route=null;m.progress=null;
  a.windup=({claw:.9,grab:1,counter:.4,overhead:.9,sweep:.65,mud:1})[move]*(p.reaction??1);
  a.startX=m.x;a.startY=m.y;
  // Projectiles target the observed centre, rather than tracking after release.
  if(move==='mud') a.targetY=g.h.y-16;
}
function begin(g,m,s,ops) {
  const a=m.ai,move=a.move;
  ops.launch(m,s);
  a.vx=a.vy=0;
  a.duration=({claw:.3,counter:.24,grab:.32,overhead:.32,sweep:.32,mud:.2})[move];
  if(move==='grab') {a.vx=a.dir*runSpeed*1.8;a.moveRate=2;}
  if(move==='overhead') {a.vx=a.dir*CELL/.14;a.moveRate=m.hp<=(m.maxHp??s.hp)*.5?1.3:.75;}
  if(move==='mud') ops.shoot(g,m,'mud',a.targetX,a.targetY);
  a.armorCycle=(a.armorCycle||0)+1;
}

export function armorStep(g,m,s,dt,p,seen,ops) {
  if(!belongs(m)) return false;
  const a=m.ai,wounded=m.hp<=(m.maxHp??s.hp)*.5;
  if(p.returning || a.state==='return' || a.jump) return false;
  if(a.state==='shell') {
    a.move='shell';
    if(wounded) a.defenseDelay=Math.min(a.defenseDelay??1.8,1.8);
    if(!p.engaged || a.time+1e-9>=.55) {a.counterPending=p.engaged;ops.stage(m,'opening');}
    return true;
  }
  if(a.state==='opening' && m.id==='crab') {
    if(a.time+1e-9>=.65) {
      if(a.counterPending && allowed(m,p) && Math.abs(g.h.x-m.x)<=3*CELL && Math.abs(g.h.y-m.y)<=CELL)
        tell(g,m,p,seen,ops,'counter');
      else ops.stage(m,'idle');
      a.counterPending=false;
    }
    return true;
  }
  if(a.state==='warning') {
    if(!allowed(m,p) || (a.move==='grab' && m.hurt>0)) {a.comboPending=false;ops.finish(m);}
    else if(a.time+1e-9>=a.windup) begin(g,m,s,ops);
    return true;
  }
  if(a.state==='attack') {
    const elapsed=a.time-dt;
    const active=Math.min(dt,Math.max(0,a.duration-elapsed));
    let wall=false;
    if(a.move==='grab') wall=ops.move(g,m,a.vx*active,0,false,true);
    if(a.move==='overhead') {
      const step=Math.min(active,Math.max(0,.14-elapsed));
      if(step>0) wall=ops.move(g,m,a.vx*step,0,true,true);
    }
    if(wall || a.time+1e-9>=a.duration) {
      a.comboPending=m.id==='doll' && wounded && a.move==='overhead' && !wall;
      ops.finish(m);
    }
    return true;
  }
  if(a.state==='recover') {
    const delay=a.comboPending ? .6 : s.cooldown;
    if(a.time+1e-9>=delay) {
      if(a.comboPending && allowed(m,p) && Math.abs(g.h.x-m.x)<=3*CELL) {
        a.comboPending=false;tell(g,m,p,seen,ops,'sweep');
      } else {a.comboPending=false;ops.stage(m,'idle');}
    }
    return true;
  }
  if(a.state!=='idle') return false;
  if(!p.engaged) {a.camouflaged=m.id==='doll';a.turnTime=0;return m.id==='doll';}
  a.camouflaged=false;
  if(!p.visible && m.id!=='doll') return false;
  // A hidden target is known only at its last observed or heard location.
  // Apply the same turn delay before sound pursuit can reach shared travel.
  const holding=p.visible && m.pack?.canAttack===false;
  const tx=holding?m.pack.x:p.visible?g.h.x:p.targetX;
  const ty=holding?m.pack.y:p.visible?g.h.y:p.targetY;
  if(!Number.isFinite(tx) || !Number.isFinite(ty)) return false;
  const dx=tx-m.x,dir=Math.sign(dx)||m.dir||1;
  if(m.id==='doll' && dir!==(m.dir||1)) {
    a.turnTime=(a.turnTime||0)+dt;
    if(a.turnTime<.45) return true;
    m.dir=dir;a.turnTime=0;
  } else a.turnTime=0;
  const cycle=a.armorCycle||0;
  const move=m.id==='crab'?(cycle%2?'grab':'claw'):['overhead','sweep','mud'][cycle%3];
  const range=move==='mud'?6*CELL:move==='grab'?4*CELL:move==='overhead'?3*CELL:2.5*CELL;
  const supported=vertical(g,m,m.y,12,17)===m.y;
  if(allowed(m,p) && supported && Math.abs(dx)<=range && Math.abs(g.h.y-m.y)<=CELL) {
    tell(g,m,p,seen,ops,move);return true;
  }
  // Keep shared terrain navigation and pursuit cadence; only turning is species-specific.
  ops.travel(g,m,s,dt,tx,ty,p,false,supported,false);
  return true;
}

// Shared code checks hit ownership, walls, concealment and protected areas first.
export function armorContact(g,m) {
  if(!belongs(m) || !m.ai?.move) return undefined;
  const a=m.ai,h=g.h,dx=(h.x-m.x)*a.dir;
  if(a.move==='mud' || a.move==='shell') return false;
  if(!overlap(h,m)) return false;
  if(a.move==='grab') return dx>=-8 && dx<=25;
  if(a.move==='overhead') return a.time>=.05 && dx>=12 && dx<=48;
  return dx>=-8 && dx<=(a.move==='sweep'?44:42);
}

export function drawArmor(b,m,x,feet,cam,g) {
  if(!belongs(m) || m.hp<=0 || m.respawn>0 || m.stun>0 || m.freeze>0) return;
  const a=m.ai;
  if(!a) return;
  const dir=a.dir||m.dir||1,crab=m.id==='crab',color=crab?'e9d1a0':'b5b487';
  // Once held, the renderer attaches the same claw to the moving hero.
  if(crab && g?.h?.grab?.mob===m) return;
  if(a.state==='shell') {
    b.line(x-13,feet-6,x-9,feet-20,color);b.line(x-9,feet-20,x+10,feet-20,color);
    b.line(x+10,feet-20,x+14,feet-6,color);return;
  }
  if(a.camouflaged) {
    b.oval(x,feet-5,13,5,'454d34');
    b.r(x-9,feet-11,17,6,'626d47');b.r(x-6,feet-15,11,5,'76805a');
    b.line(x-8,feet-6,x-11,feet-21,'81875b');
    b.line(x-2,feet-9,x-3,feet-26,'a09a65');
    b.line(x+5,feet-8,x+10,feet-23,'81875b');
    b.r(x-12,feet-22,3,5,'65573c');b.r(x-4,feet-28,3,5,'65573c');
    b.r(x+9,feet-25,3,5,'65573c');return;
  }
  if(m.warning) {
    const pulse=Math.round(2*Math.sin(a.time*9));
    if(a.move==='overhead') {
      blade(b,x-dir*9,feet-16,x+dir*4,feet-37-pulse,dir*5,8,'3c3a30','79764a',color);
      blade(b,x+dir*4,feet-37-pulse,x+dir*18,feet-34,-dir*3,8,'3c3a30','79764a',color);
    } else if(a.move==='mud') {
      blade(b,x-dir*5,feet-12,x+dir*9,feet-24-pulse,-dir*4,6,'412f35','76543a','a18b61');
      blade(b,x+dir*9,feet-24-pulse,x+dir*19,feet-16,-dir*3,6,'412f35','76543a','a18b61');
    } else if(a.move==='grab') {
      blade(b,x+dir*4,feet-10,x+dir*13,feet-14,-dir*3,7,'442438','b55339',color);
      pincer(b,x+dir*13,feet-14,dir,5+pulse);
    } else {
      blade(b,x+dir*9,feet-12,x+dir*(19+pulse),feet-20,-dir*2,7,'442438',crab?'b55339':'79764a',color);
      blade(b,x+dir*(19+pulse),feet-20,x+dir*25,feet-12,-dir*3,7,'442438',crab?'b55339':'79764a',color);
      if(a.move==='sweep') blade(b,x-dir*12,feet-10,x-dir*23,feet-18,-dir*3,7,'3c3a30','79764a',color);
      if(a.move==='counter') {
        b.line(x-dir*9,feet-14,x-dir*15,feet-23,'fff0c2');
        b.line(x-dir*15,feet-23,x-dir*4,feet-22,'fff0c2');
      }
    }
  } else if(m.attacking && a.move!=='mud') {
    const high=a.move==='overhead' && a.time<.05;
    const reach=crab?(a.move==='grab'?13:30):(high?18:39);
    const u=x+dir*reach,v=feet-(high?35:10);
    blade(b,x+dir*8,feet-12,u,v,-dir*6,8,'442438',crab?'b55339':'79764a',color);
    if(crab) pincer(b,u,v,dir,1);
    else blade(b,u,v,x+dir*(high?24:43),feet-(high?28:17),dir*4,7,'3c3a30','79764a',color);
    if(a.move==='sweep') blade(b,x-dir*8,feet-16,x+dir*31,feet-4,dir*3,7,'3c3a30','79764a',color);
  }
}
