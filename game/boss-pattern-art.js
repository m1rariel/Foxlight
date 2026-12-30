import { Screen } from './art.js';
import { arenaFloor, bossX } from './boss-fight.js';
import { drawRite } from './boss-rite-art.js';
import { drawWild } from './boss-wild-fx.js';
import { drawMyth } from './boss-myth-fx.js';

const {round}=Math;
const artists={valley:drawWild,mushroom:drawWild,jungle:drawWild,crystal:drawWild,
  desert:drawMyth,frost:drawMyth,depths:drawMyth,sky:drawMyth};

// A pair of sparks meets at contact. Keep the floor marker continuous
// and the corners open so tall spells don't sit inside opaque boxes.
export function markAttack(tile,w,h,active,progress) {
  const edge=active?'ff684f':'ffd886',cap=Math.min(6,h);
  for(const x of [0,w]){
    tile.r(x,0,1,cap,edge);
    tile.r(x,h-cap,1,cap,edge);
    for(let y=10;y<h-7;y+=8)tile.p(x,y,edge);
    tile.r(x?x-4:0,0,5,1,edge);
  }
  for(let i=9;i<w;i+=9)tile.p(i,0,edge);
  if(!active){
    const travel=round(progress*(w-4)/2);
    for(const x of [travel+2,w-travel-2])tile.star(x,h-5,3,'fff7d1');
  }
  tile.r(0,h-2,w+1,2,edge);
}

// Reuse one buffer and copy only the signalled rectangle. Project each
// column separately because a moving front can straddle two floor levels.
const tile=new Screen(512,140);
export function drawPattern(b,m,frame,cx,floor) {
  const {kind,active,progress}=frame;
  const id=m.arena;
  for(const z of frame.zones) {
    const start=round(z.left),w=round(z.right)-start;
    const top=round(z.high),h=top-round(z.low);
    const source=m.field?.origin??m.field?.x??bossX;
    const origin=kind==='burst'?m.target:source;
    let dir=(kind==='burst'||kind==='wave'?(z.left+z.right)/2:m.target)>origin?1:-1;
    if(kind==='rush' && active && progress>.55)dir*=-1;
    tile.data.fill(0,0,tile.w*h);
    if(!frame.signature || !drawRite(tile,w,h,frame,source-start)){
      artists[id](tile,id,w,h,dir,frame,m.phase);
      // A wide storm would otherwise mark only the middle of the volume.
      // Keep the promised safe gap empty even over a stepped floor.
      if(frame.signature && w>64 && h>38){
        const edge=active?'ff955e':'ffda95';
        for(let u=8;u<w;u+=14){
          const y=round((u*7+progress*68)%h);
          tile.line(u,y-7,u-4,y,edge);
          tile.line(u-4,y,u-1,y-2,edge);
        }
      }
    }
    markAttack(tile,w,h,active,progress);
    for(let i=0;i<=w;i++) {
      const x=start+i,v=floor+arenaFloor(id,x,m.phase)-top;
      for(let j=0;j<h;j++) {
        const pixel=tile.data[j*tile.w+i];
        if(pixel)b.p(cx+x,v+j,pixel);
      }
    }
  }
}
