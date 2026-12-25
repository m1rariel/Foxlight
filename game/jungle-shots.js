import { blocked } from './terrain.js';
import { mobProtected } from './mob-perception.js';

// Aim once. A bubble drifts at a fixed speed.
export function shoot(g,m,kind,tx,ty) {
  const x=m.x, y=m.y-14, dx=tx-x, dy=ty-y;
  const flight= Math.max(.1,Math.hypot(dx,dy)/72);
  (g.enemyShots??=[]).push({kind,x,y,vx:dx/flight,vy:dy/flight,
    gravity:0,life:3});
}

export function tickShots(g,dt,onHit) {
  const h=g.h;
  g.enemyShots=g.enemyShots.filter(p=>{
    for(let left=Math.min(dt,p.life);left>1e-9;) {
      const step=Math.min(left,1/120);
      left-=step;
      p.life-=step;
      p.x+=p.vx*step;
      p.y+=p.vy*step+p.gravity*step*step/2;
      p.vy+=p.gravity*step;
      if(p.x<g.map.west || p.x>g.map.east || mobProtected(g,p.x,3) ||
          blocked(g,p.x,p.y+3,3,6)) return false;
      if(!g.noclip && h.hp>0 && Math.abs(h.x-p.x)<9 && p.y>h.y-35 && p.y<h.y+3) {
        onHit(g,p);
        return false;
      }
    }
    return p.life>1e-9;
  });
}

export function drawShots(b,g,cam) {
  for(const p of g.enemyShots??[]) {
    const x=Math.round(p.x-cam), y=Math.round(p.y);
    b.oval(x,y,5,5,'20413a');
    b.oval(x,y,4,4,'aad943');
    b.oval(x,y,3,3,'477b43');
    b.r(x-2,y-3,3,1,'f4ffaf');
    b.r(x-3,y-2,1,2,'f4ffaf');
    b.p(x+2,y+2,'dfff6e');
  }
}
