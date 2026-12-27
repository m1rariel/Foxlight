import { blocked } from './terrain.js';
import { eliteDamage } from './elite.js';
import { mobProtected } from './mob-perception.js';

// Aim once. A bubble drifts at a fixed speed, mud reaches the marked point in 0.65 s.
export function shoot(g,m,kind,tx,ty) {
  const x=m.x, y=m.y-14, dx=tx-x, dy=ty-y;
  const arc=kind==='rock' || kind==='mud' || kind==='venomArc', gravity=arc?520:0;
  const flight=arc ? .65 : Math.max(.1,Math.hypot(dx,dy)/(kind==='feather'?145:kind==='venom'?120:72));
  (g.enemyShots??=[]).push({kind,x,y,vx:dx/flight,vy:dy/flight-gravity*flight/2,
    eliteDamage:eliteDamage(g,m),gravity,life:arc?1.4:3});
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
    if(p.kind==='feather') {
      b.line(x-p.vx*.07,y-p.vy*.07,x,y,'638ac5',3);
      b.line(x-p.vx*.05,y-p.vy*.05,x,y,'c1f7ff');
      b.star(x,y,2,'ffffff');
    } else if(p.kind==='rock') {
      b.oval(x,y,5,5,'33374e');b.oval(x,y-1,4,3,'73788a');b.r(x-2,y-3,3,1,'c8e1e3');
    } else if(p.kind==='shard') {
      b.line(x-2,y+2,x+2,y-2,'884934',3);
      b.line(x-1,y+1,x+2,y-2,'ffd382');
    } else if(p.kind==='venom' || p.kind==='venomArc') {
      b.line(x,y,x-p.vx*.055,y-p.vy*.055,'6d9436',3);
      b.oval(x,y,4,3,'35422a');
      b.oval(x,y-1,3,2,'b4ea39');
      b.p(x-1,y-2,'ffffb2');
    } else if(p.kind==='mud') {
      for(let i=1;i<=3;i++) b.oval(x-Math.round(p.vx*i*.025),y-Math.round(p.vy*i*.025),4-i,3-i,'8e6342');
      b.oval(x,y,5,4,'452f35');
      b.oval(x,y-1,4,3,'956643');
      b.r(x-2,y-3,3,1,'e7bc71');
    } else {
      b.oval(x,y,5,5,'20413a');
      b.oval(x,y,4,4,'aad943');
      b.oval(x,y,3,3,'477b43');
      b.r(x-2,y-3,3,1,'f4ffaf');
      b.r(x-3,y-2,1,2,'f4ffaf');
      b.p(x+2,y+2,'dfff6e');
    }
  }
}
