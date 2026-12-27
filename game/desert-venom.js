import { articulated, drawTail } from './scorpion-tail.js';
import { CELL, materialAt } from './grid.js';
import { runSpeed } from './mob-tactics.js';
import { inStorm, inSun } from './desert-weather.js';
import { vertical } from './terrain.js';

const belongs=m=>m.id==='scorpion' || m.id==='cobra';
const allowed=(m,p)=>p.visible && !p.returning && m.pack?.canAttack!==false;
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));

function tell(g,m,p,ops,move,follow=false) {
  const a=m.ai;
  ops.stage(m,'warning');
  if(m.id==='scorpion') a.tailReleased=false;
  a.hiddenSand=false;a.venomMove=move;a.follow=follow;
  a.dir=m.dir=Math.sign(g.h.x-m.x)||m.dir||1;
  a.targetX=g.h.x;a.targetY=g.h.y-16;
  a.route=null;m.progress=null;
  a.windup=({sting:a.venomHeavy?.9:.7,claw:.45,arc:1,lunge:.6,feint:.4,spit:.85})[move]*(p.reaction??1);
}
function begin(g,m,s,ops) {
  const a=m.ai,move=a.venomMove;
  ops.launch(m,s);
  if(m.id==='scorpion') a.tailReleased=true;
  a.duration=({sting:.28,claw:.25,arc:.2,lunge:4*CELL/(runSpeed*1.8),feint:.16,spit:.2})[move];
  a.vx=move==='lunge'?a.dir*runSpeed*1.8:move==='feint'?a.dir*runSpeed*.6:0;
  a.moveRate=move==='lunge'?2:1;
  if(move==='arc' || move==='spit') ops.shoot(g,m,move==='arc'?'venomArc':'venom',a.targetX,a.targetY);
  if(!a.follow) a.venomCycle=(a.venomCycle||0)+1;
}

export function venomStep(g,m,s,dt,p,seen,ops) {
  if(!belongs(m)) return false;
  const a=m.ai,scorpion=m.id==='scorpion';
  if(p.returning || a.state==='return' || a.jump) {a.hiddenSand=false;return false;}
  if(a.state==='evade') {a.hiddenSand=false;return false;}
  if(a.state==='opening' && !scorpion) {
    if(a.time+1e-9>=.65) {
      if(allowed(m,p) && Math.abs(g.h.x-m.x)<=5*CELL && Math.abs(g.h.y-m.y)<=CELL)
        tell(g,m,p,ops,'lunge');
      else ops.stage(m,'idle');
    }
    return true;
  }
  if(a.state==='warning') {
    if(!allowed(m,p)) {a.follow=false;ops.finish(m);return true;}
    // A short, terrain-checked retreat precedes the signalled tail thrust.
    if(a.venomMove==='sting' && a.backstep && a.time<=.16)
      ops.move(g,m,-a.dir*runSpeed*dt,0,false,true);
    if(a.time+1e-9>=a.windup) begin(g,m,s,ops);
    return true;
  }
  if(a.state==='attack') {
    const active=Math.min(dt,Math.max(0,a.duration-(a.time-dt)));
    const wall=a.vx && ops.move(g,m,a.vx*active,0,false,true);
    if(wall || a.time+1e-9>=a.duration) {
      a.comboPending=!wall && !a.follow && m.hp<=(m.maxHp??s.hp)*.5 &&
        (scorpion?a.venomMove==='sting':a.venomMove==='lunge');
      a.stuck=scorpion && a.venomMove==='sting' && a.venomHeavy;
      ops.finish(m);
    }
    return true;
  }
  if(a.state==='recover') {
    const delay=a.comboPending?.6:a.stuck?1.3:s.cooldown*(!scorpion && inSun(g,m) ? .9 : 1);
    if(a.time+1e-9>=delay) {
      if(a.comboPending && allowed(m,p) && Math.abs(g.h.x-m.x)<=(scorpion?5:6)*CELL && Math.abs(g.h.y-m.y)<=CELL) {
        a.comboPending=false;a.backstep=false;
        tell(g,m,p,ops,scorpion?'sting':'lunge',true);
      } else {a.comboPending=false;a.stuck=false;ops.stage(m,'idle');}
    }
    return true;
  }
  if(a.state!=='idle') {a.hiddenSand=false;return false;}
  const supported=vertical(g,m,m.y,12,17)===m.y;
  if(scorpion) {
    // Older maps use dirt for surface sand. Give a visible, distant target
    // a short chance to approach, without trapping the scorpion in hiding.
    const zone=g.map.biomeAt?.(m.x,m.y-1)??m.zone;
    const tile=supported && zone==='desert' && materialAt(g.grid,m.x,m.y,'front',g.map.baseAt);
    const sand=tile==='dirt' || tile==='sand';
    if(!p.engaged) {
      a.stormWait=0;a.hiddenSand=sand;
      return true;
    }
    if(sand && p.visible && !m.hurt && Math.abs(g.h.x-m.x)>5*CELL &&
        (a.stormWait||0)<.6 && inStorm(g,m)) {
      a.stormWait=(a.stormWait||0)+dt;
      a.hiddenSand=true;
      return true;
    }
  }
  a.hiddenSand=false;
  const cycle=a.venomCycle||0;
  const move=scorpion?['sting','claw','arc','sting','sting'][cycle%5]:['lunge','lunge','feint','spit'][cycle%4];
  const range=({sting:5*CELL,claw:2.5*CELL,arc:8*CELL,lunge:5*CELL,feint:5*CELL,spit:8*CELL})[move];
  if(allowed(m,p) && supported && Math.abs(g.h.y-m.y)<=CELL && Math.abs(g.h.x-m.x)<=range) {
    if(scorpion)a.stormWait=0;
    a.venomHeavy=scorpion && cycle%5===4;a.backstep=scorpion && cycle%5===3;
    tell(g,m,p,ops,move);return true;
  }
  if(!p.engaged) return false;
  const holding=p.visible && m.pack?.canAttack===false;
  let tx=holding?m.pack.x:p.visible?g.h.x:p.targetX;
  const ty=holding?m.pack.y:p.visible?g.h.y:p.targetY;
  if(!Number.isFinite(tx) || !Number.isFinite(ty)) return false;
  // Alternate a short backward bend and a longer forward bend on the ground.
  // Shared travel keeps obstacle, cliff and shelter handling for each segment.
  if(!scorpion && p.visible && !holding) {
    a.zigzag=(a.zigzag||0)+dt;
    if(a.zigzag%.55<.08) tx=m.x-Math.sign(tx-m.x)*CELL;
  }
  ops.travel(g,m,s,dt,tx,ty,p,false,supported,false);
  return true;
}

export function venomContact(g,m) {
  if(!belongs(m) || !m.ai?.venomMove) return undefined;
  const a=m.ai,h=g.h,dx=(h.x-m.x)*a.dir;
  if(['feint','spit','arc'].includes(a.venomMove) || h.y<m.y-17 || h.y-32>m.y) return false;
  if(a.venomMove==='sting') return dx>=8 && dx<=5*CELL;
  if(a.venomMove==='claw') return dx>=-6 && dx<=2.5*CELL;
  return dx>=-12 && dx<=24;
}

export function drawVenom(b,m,x,feet,cam,g) {
  if(!belongs(m) || m.hp<=0 || m.respawn>0 || m.stun>0 || m.freeze>0) return;
  const a=m.ai;
  if(!a) return;
  const dir=a.dir||m.dir||1,scorpion=m.id==='scorpion',gold='e5b851',poison='bfe45d';
  if(a.hiddenSand) {
    b.oval(x,feet-1,14,2,'ac874a');
    b.line(x,feet-2,x+dir*3,feet-12,gold,2);
    b.line(x+dir*3,feet-12,x+dir*9,feet-10,poison,2);return;
  }
  if(articulated(m)) {
    drawTail(b,m,x,feet);
    return;
  }
  if(!m.warning && !m.attacking) return;
  const move=a.venomMove,t=clamp(a.time/(m.warning?a.windup:a.duration),0,1);
  if(!scorpion) {
    // Expanded hood remains part of the warning, even with reduced particles.
    b.oval(x,feet-21,10+Math.round(t*3),9,'ad792f');
    b.line(x-dir*5,feet-28,x-dir*9,feet-16,gold,2);
    b.line(x+dir*5,feet-28,x+dir*9,feet-16,gold,2);
    b.r(x+dir*5-1,feet-25,2,2,'fff0a0');
    if(m.warning && move==='feint') {
      // The bent-back neck and forked tongue expose the false start before motion.
      b.line(x+dir*8,feet-20,x-dir*4,feet-30,gold,2);
      b.line(x+dir*10,feet-19,x+dir*16,feet-21,'e7895a');
      b.line(x+dir*16,feet-21,x+dir*18,feet-19,'e7895a');
    } else if(m.warning && move==='lunge') {
      b.line(x,feet-13,x+dir*18,feet-23,gold,2);
      b.line(x+dir*18,feet-23,x+dir*23,feet-20,'fff0a0',2);
    }
    if(move==='spit') b.oval(x+dir*11,feet-19,2+Math.round(t*3),3,poison);
    else if(m.attacking) b.line(x-dir*11,feet-8,x+dir*(move==='feint'?17:27),feet-15,gold,2);
    return;
  }
  if(move==='claw') {
    for(const side of [-1,1]) {
      const tip=x+dir*(m.attacking?36:19+Math.round(t*5));
      b.line(x+dir*7,feet-8,tip,feet-12+side*5,gold,2);
      b.line(tip,feet-12+side*5,tip+dir*5,feet-16+side*8,gold,2);
    }
  }
}
