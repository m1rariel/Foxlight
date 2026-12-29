import { materialAt } from './grid.js';
import { caveLights } from './cave-light.js';
import { effect } from './effects.js';

export function drawTorches(b,g,cam) {
  const lights=[];
  for (const d of g.decor) {
    if (d.item!=='torch') continue;
    const x=d.x+8-cam,y=d.y+4;
    if (x+66<0 || x-66>b.w || y+66+b.offsetY<0 || y-66+b.offsetY>b.h) continue;
    b.r(x-2,y+1,4,11,'472836');
    b.r(x-1,y+1,2,10,'bd7541');
    if(d.out>0) {b.r(x-3,y+2,6,2,'483144');continue;}
    b.r(x-3,y+2,6,2,'ffce76');
    effect(b,'handTorch',x,y+1,g.t);
    lights.push([x,y,66,'ff9c41',.53],[x,y,27,'ffda84',.52]);
  }
  if (lights.length) caveLights(b,lights,(x,y)=>materialAt(g.grid,x,y,'front',g.map.baseAt),cam);
}
