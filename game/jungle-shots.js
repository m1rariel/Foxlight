import { drawSkyShot } from './mob-biome-art.js';
import { blade, venomDrop } from './mob-attack-art.js';
import { blocked } from './terrain.js';
import { eliteDamage } from './elite.js';
import { mobProtected } from './mob-perception.js';

const arcLife=1.4, straightLife=3;

// Aim once. A bubble drifts at a fixed speed, mud reaches the marked point in 0.65 s.
export function shoot(g,m,kind,tx,ty) {
  const x=m.x, y=m.y-14, dx=tx-x, dy=ty-y;
  const arc=kind==='rock' || kind==='mud' || kind==='venomArc', gravity=arc?520:0;
  const flight=arc ? .65 : Math.max(.1,Math.hypot(dx,dy)/(kind==='feather'?145:kind==='venom'?120:kind==='skyOrb'?170:kind==='skyGust'?190:72));
  (g.enemyShots??=[]).push({kind,x,y,vx:dx/flight,vy:dy/flight-gravity*flight/2,
    eliteDamage:eliteDamage(g,m),gravity,life:arc?arcLife:straightLife});
}

export function tickShots(g,dt,onHit) {
  const players=[g,...(g.guests??[])];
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
      for(const player of players) {
        const h=player.h;
        if(!player.noclip && h.hp>0 && Math.abs(h.x-p.x)<9 && p.y>h.y-35 && p.y<h.y+3) {
          onHit(player,p);
          return false;
        }
      }
    }
    return p.life>1e-9;
  });
}

export function drawShots(b,g,cam,trails=true) {
  for(const p of g.enemyShots??[]) {
    const x=Math.round(p.x-cam), y=Math.round(p.y);
    if(drawSkyShot(b,p,x,y))continue;
    if(p.kind==='feather') {
      const dx=p.vx*.08,dy=p.vy*.08;
      for(const side of [-1,1]) {
        blade(b,x-dx,y-dy,x,y,side*2,4,'344367','638ac5','c1f7ff');
      }
      b.r(x-1,y-1,2,2,'ffffff');
    } else if(p.kind==='rock') {
      b.oval(x,y,5,5,'33374e');b.oval(x,y-1,4,3,'73788a');b.r(x-2,y-3,3,1,'c8e1e3');
    } else if(p.kind==='shard') {
      const angle=p.life*16;
      const dx=Math.cos(angle)*4,dy=Math.sin(angle)*4;
      b.poly('562f34',x-dx,y-dy,x-dy*.8,y+dx*.8,x+dx,y+dy,x+dy*.5,y-dx*.5);
      b.poly('c47c49',x-dx,y-dy,x-dy*.6,y+dx*.6,x+dx,y+dy);
      b.r(x-1,y-1,2,1,'ffd382');
    } else if(p.kind==='venom' || p.kind==='venomArc' || p.kind==='mud') {
      const mud=p.kind==='mud',age=(p.gravity?arcLife:straightLife)-p.life;
      // Evaluate earlier positions on the same parabola. Never paint a trail
      // behind the launch point, even on the first rendered physics tick.
      if(trails) for(let i=3;i>0;i--) {
        const dt=i*.032;
        if(age<dt) continue;
        const u=x-p.vx*dt,v=y-p.vy*dt+p.gravity*dt*dt/2;
        const r=4-i;
        if(mud) {
          b.oval(u,v,r,r,'5b3835');
          b.oval(u,v-1,r-1,r-1,'b87a45');
        } else venomDrop(b,u,v,r);
      }
      if(!mud) {
        venomDrop(b,x,y,4);
        continue;
      }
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
