import { wispSources } from './light-sources.js';
import { surface } from './art.js';
import { drawHero } from './hero.js';
import { materialAt } from './grid.js';
import { caveLights } from './cave-light.js';

const ghosts = new Map();

function ghost(face, fading) {
  const key=`${face}/${fading}`;
  if(!ghosts.has(key)) {
    const image=surface(121,85);
    drawHero(image,{species:'fox',face,grounded:true,vx:0,vy:0,stride:0,tool:0,
      action:null,charge:0,hurt:0,land:0},60,75,0);
    const alpha=fading?51:112;
    for(let i=0;i<image.data.length;i++) if(image.data[i])
      image.data[i]=((image.data[i]&0xffffff)|(alpha<<24))>>>0;
    image.freezeLayer();
    ghosts.set(key,image);
  }
  return ghosts.get(key);
}

function flame(b,x,y,t,index) {
  const bend=Math.sin(t*3+index*1.7)>0?1:-1;
  // A narrow forked tip, dark rim and pale core remain clear at native scale.
  b.r(x-2,y-2,5,6,'244e65');
  b.r(x-3,y,7,3,'244e65');
  b.r(x-1+bend,y-5,2,4,'397e91');
  b.p(x+bend,y-6,'69c8c4');
  b.r(x-1,y-3,3,7,'397e91');
  b.r(x-2,y,5,3,'69c8c4');
  b.r(x-1,y-1,3,4,'a6eee0');
  b.r(x,y,1,2,'fff2b9');
}

export function drawFoxMagic(b,g,cam) {
  const h=g.h;
  if(h?.species!=='fox')return;
  const t=Number.isFinite(g.t)?g.t:0;
  const points=wispSources(g);
  if(points.length) {
    const lights=points.map(([x,y])=>[x-cam,y,58,'79d9d0',.22]);
    const at=(x,y)=>g.grid?materialAt(g.grid,x,y,'front',g.map?.baseAt):null;
    caveLights(b,lights,at,cam);
  }
  for(const decoy of g.decoys??[]) {
    if(!decoy || !Number.isFinite(decoy.x) || !Number.isFinite(decoy.y) ||
      !Number.isFinite(decoy.remaining) || decoy.remaining<=0)continue;
    const x=decoy.x-cam,y=decoy.y;
    if(x+61<0||x-60>=b.w||y+10+b.offsetY<0||y-75+b.offsetY>=b.h)continue;
    b.blit(ghost(decoy.face<0?-1:1,decoy.remaining<.25),x-60,y-75);
  }
  points.forEach(([x,y],i)=>flame(b,x-cam,y,t,i));
}
