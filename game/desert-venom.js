import { blade, pincer, venomDrop } from './mob-attack-art.js';
import { articulated, buriedTail, drawTail } from './scorpion-tail.js';
import { CELL, materialAt } from './grid.js';
import { eliteSize } from './elite.js';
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
    const delay=a.comboPending?.6:a.stuck?1.3:a.venomMove==='claw'?1:s.cooldown*(!scorpion && inSun(g,m) ? .9 : 1);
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
  const dir=a.dir||m.dir||1;
  if(a.hiddenSand) return buriedTail(b,x,feet,dir,a.time);
  if(articulated(m)) return drawTail(b,m,x,feet);
  if(!m.warning && !m.attacking) return;
  const move=a.venomMove,t=clamp(a.time/(m.warning?a.windup:a.duration),0,1);
  if(m.id==='cobra') {
    // The sheet already opens the hood. Follow the jaw of its 12-frame tell
    // instead of painting a second head and hood over the neck.
    if(m.attacking) return;
    const frame=Math.min(11,Math.floor(t*12)),phase=frame*Math.PI/6;
    const lift=Math.min(1,frame/11*1.18);
    // The original jaw is rasterized first. The elite compositor then reads
    // floor(pixel / scale), and the final blit mirrors about the pixel edge.
    const scale=eliteSize(m),jaw=Math.round(14+3*Math.sin(phase));
    const mouthX=offset=>x+dir*Math.ceil((jaw-offset)*scale)-(dir<0?1:0);
    const u=mouthX(0);
    const v=feet+Math.ceil(Math.round(-31+2*Math.cos(phase)-4*lift*lift*(3-2*lift))*scale);
    if(move==='feint') {
      const tip=u+dir*Math.round((6+2*Math.sin(t*13))*scale),h=v+Math.round(2*Math.sin(t*9));
      b.line(u,v,tip,h,'ca4159',2);
      for(const sign of [-1,1]) b.line(tip,h,tip+dir*3,h+sign*2,'ff8a88');
    } else if(move==='lunge') {
      for(const dx of [0,5]) blade(b,mouthX(dx),v,mouthX(dx+1),v+(5+3*t)*scale,dir,3*scale,'763448','f6d28a','fff6d8');
    } else if(move==='spit') {
      // A swelling poison gland follows the throat to the ballistic origin.
      const p=clamp((t-.65)/.35,0,1),f=p*p*(3-2*p);
      venomDrop(b,Math.round(u+(x-u)*f),Math.round(v+(feet-14-v)*f),2+Math.round(t*2));
    }
    return;
  }
  if(move==='claw') {
    const close=m.attacking?1:clamp((t-.73)/.27,0,1)**2;
    for(const side of [-1,1]) {
      const u=x+dir*Math.round(17-side*2+close*(11+side*2));
      const v=feet-15+side*Math.round(7-2*close);
      blade(b,x+dir*7,feet-14+side*3,u,v,dir*side*2,7,'291c32','73344a','cf8a49');
      pincer(b,u,v,dir,Math.round((3+2*t)*(1-close)),side<0);
    }
  }
}
