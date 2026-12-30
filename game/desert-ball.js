import { CELL } from './grid.js';
import { eliteDamage } from './elite.js';
import { blocked, horizontal, vertical } from './terrain.js';
import { mobProtected, mobLineOfSight } from './mob-perception.js';

const radius=7;
export function ballOrigin(g,m,dir) {
  return horizontal(g,m,m.x+dir*18,radius,radius*2);
}

export function rollBall(g,m,dir,pushed) {
  const ball={kind:'ball',x:ballOrigin(g,m,dir),y:m.y,vx:dir*(pushed?154:108),vy:0,angle:0,life:5};
  ball.eliteDamage=eliteDamage(g,m);
  (g.balls??=[]).push(ball);
  return ball;
}

// Fragments fly back from the near face and stay dangerous after the scarab dies.
function shatter(g,p) {
  for(const [speed,vy] of [[45,-175],[92,-132],[132,-73]])
    (g.enemyShots??=[]).push({kind:'shard',eliteDamage:p.eliteDamage,x:p.x,y:p.y-radius,vx:-Math.sign(p.vx)*speed,vy,gravity:520,life:.75});
}

function advance(g,p,dt,hit,players) {
  const dir=Math.sign(p.vx),x=p.x+p.vx*dt;
  if(x<g.map.west+radius || x>g.map.east-radius || mobProtected(g,x,radius)) return false;
  const standing=vertical(g,p,p.y,radius,radius*2)===p.y;
  if(blocked(g,x,p.y,radius,radius*2)) {
    // A single step with clearance is a slope. Taller faces break the ball.
    if(!standing || blocked(g,x,p.y-CELL,radius,radius*2) ||
        blocked(g,p.x,p.y,radius,CELL+radius*2)) {
      shatter(g,p);
      return false;
    }
    p.y-=CELL;
    p.vx=dir*Math.max(48,Math.abs(p.vx)-26);
  }
  p.angle+=(x-p.x)/radius;
  p.x=x;
  const next=p.y+p.vy*dt+260*dt*dt;
  const floor=vertical(g,p,next,radius,radius*2);
  if(floor<=next) {
    p.y=floor;
    p.vy=0;
  } else {
    p.y=next;
    p.vy+=520*dt;
    p.vx=dir*Math.min(235,Math.abs(p.vx)+120*dt);
  }
  for(const player of players) {
    const h=player.h;
    if(!player.noclip && h.hp>0 && Math.abs(h.x-x)<6+radius && h.y>p.y-radius*2 && h.y-32<p.y &&
        mobLineOfSight(player,x,p.y-radius,h.x,h.y-16)) {
      hit(player,p);
      return false;
    }
  }
  return true;
}

export function tickBalls(g,dt,hit) {
  const players=[g,...(g.guests??[])];
  g.balls=g.balls.filter(p=>{
    for(let left=Math.min(dt,p.life);left>1e-9;) {
      const step=Math.min(left,1/120);
      if(!advance(g,p,step,hit,players)) return false;
      p.life-=step;left-=step;
    }
    return p.life>1e-9;
  });
}

export function drawBalls(b,g,cam) {
  for(const p of g.balls??[]) {
    const x=Math.round(p.x-cam),y=Math.round(p.y)-radius;
    b.oval(x,y,radius,radius,'492f36');
    b.oval(x,y-1,6,5,'ad7047');
    b.oval(x-1,y-2,5,4,'e4aa61');
    for(let i=0;i<3;i++) {
      const a=p.angle+i*2*Math.PI/3;
      b.line(x,y,x+Math.cos(a)*6,y+Math.sin(a)*6,'885037');
    }
    b.r(x-3,y-5,4,2,'ffe397');
  }
}
