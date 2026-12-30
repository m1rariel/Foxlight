import { CELL, materialAt } from './grid.js';
import { caveLights } from './cave-light.js';
import { effect } from './effects.js';

const fixtures = {
  lamp: [5,6*CELL,'ffc268'],
  lantern: [6,8*CELL,'ffb650'],
  campfire: [8,66,'ff913a'],
};

export function drawTorches(b,g,cam) {
  const lights=[];
  for (const d of g.decor) {
    if (d.item!=='torch') {
      if (!Object.hasOwn(fixtures,d.item)) continue;
      const [dy,r,tint]=fixtures[d.item], x=d.x+8-cam, y=d.y+dy;
      if (x+r<0 || x-r>b.w || y+r+b.offsetY<0 || y-r+b.offsetY>b.h) continue;
      lights.push([x,y,r,tint,.6],[x,y,24,'ffdf93',.48]);
      continue;
    }
    const x=d.x+8-cam,y=d.y+4;
    if (x+66<0 || x-66>b.w || y+66+b.offsetY<0 || y-66+b.offsetY>b.h) continue;
    b.r(x-2,y+1,4,11,'472836');
    b.r(x-1,y+1,2,10,'bd7541');
    if(d.out>0) {b.r(x-3,y+2,6,2,'483144');continue;}
    b.r(x-3,y+2,6,2,'ffce76');
    effect(b,'handTorch',x,y+1,g.t);
    lights.push([x,y,66,'ff9c41',.53],[x,y,27,'ffda84',.52]);
  }
  // Plants use the grid as their cache key. Keep fixture rays independent.
  if (lights.length) caveLights(b,lights,(x,y)=>materialAt(g.grid,x,y,'front',g.map.baseAt),cam,g.decor);
}
