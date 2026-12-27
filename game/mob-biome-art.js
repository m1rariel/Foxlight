import { biomeMobStats } from './biome-creatures.js';
import { beamEnd } from './mob-biomes.js';

// World-space tells share the locked targets used for contact.
export function drawBiomeMob(b,g,m,cam) {
  if(!Object.hasOwn(biomeMobStats,m.id) || !m.ai || m.stun || m.freeze || m.respawn>0)return;
  const a=m.ai, x=m.x-cam, y=m.y, u=a.targetX-cam, floor=a.floor;
  const t=g.t, d=a.dir??m.dir, danger=m.attacking, tell=m.warning;
  if(m.id==='crystal-crab' && a.state==='shell') {
    b.poly('304766',x-14,y-3,x-11,y-14,x,y-22,x+12,y-16,x+15,y-3);
    b.poly('72bcc8',x-11,y-11,x,y-22,x+12,y-16,x+3,y-9);
    b.line(x,y-20,x+3,y-9,'effffd',2);
  }
  if(m.id==='living-geode' && a.lit) {
    const r=12+Math.round(4*Math.sin(t*8));
    b.glow(x,y-13,r,'e996ff',.46);
    b.star(x-4,y-21,2+Math.round((1+Math.sin(t*8))/2),'ffedfe');
  }
  if(m.id==='floating-eye' && a.blind>0) {
    b.line(x-7,y-21,x+7,y-18,'f4ffee',3);
    b.star(x+4,y-26,2,'d3fff6');
  }
  if(!tell && !danger)return;
  const p=Math.min(1,a.time/(tell?a.windup:a.duration));
  switch(a.kind) {
    case 'beam': {
      const end=beamEnd(g,m), tint='8afff3';
      b.line(x,y-14,end.x-cam,end.y,'2e637a',danger?7:3);
      b.line(x,y-14,end.x-cam,end.y,danger?'fff4ff':tint,danger?3:1);
      b.oval(x+2*d,y-14,tell?2:4,tell?5:4,tint);
      break;
    }
    case 'dust':
      for(let i=0;i<9;i++) {
        const q=((i*7)%11+1)/12, spread=danger?49*Math.min(1,a.time/.24):11;
        b.star(x+d*(4+spread*q),y-14+Math.sin(i*5+t*12)*11,i%3===0?2:1,i%2?'ffd0ff':'a9ffed');
      }
      break;
    case 'drop':
      b.line(x,y-19,x+d,y-44,'d9ffff');
      b.star(u,floor-4,3,'aaeef4');
      break;
    default:
      if(danger)slashes(b,x,y,d,'d4ffff');
  }
}

function slashes(b,x,y,d,color) {
  for(let i=0;i<3;i++)b.line(x+d*(12+i*3),y-22+i*5,x+d*(24+i*3),y-16+i*5,color);
}
