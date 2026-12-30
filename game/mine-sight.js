import { c, mix } from './art.js';
import { CELL, materialAt } from './grid.js';
import { blocksLight, lightReaches, PATCH } from './cave-light.js';

const dark = c('080711');
const gradient = 256;

// Align samples to the world, including when a partial patch enters the camera.
export function mineSight(b,g,cam) {
  const left=Math.floor(cam/PATCH), top=Math.floor(-b.offsetY/PATCH);
  const cols=Math.ceil((cam+b.w)/PATCH)-left, rows=Math.ceil((b.h-b.offsetY)/PATCH)-top;
  const levels=new Uint16Array(cols*rows);
  let pixels;
  const index=(x,y)=>(Math.floor(y/PATCH)-top)*cols+Math.floor(x/PATCH)-left;
  for(let col=0;col<cols;col++) {
    const ground=g.map.ground((left+col)*PATCH);
    for(let row=0;row<rows;row++) {
      const depth=(top+row+.5)*PATCH-ground;
      if(depth>=2*CELL) break;
      levels[row*cols+col]=Math.min(255,255*(2-depth/CELL));
    }
  }

  const at=(x,y)=>materialAt(g.grid,x,y,'front',g.map.baseAt);
  // The ray tracer admits the first visible block. Fade into that face
  // instead of showing all 16 pixels at full strength, then cutting to black.
  // Cache solidity for this frame only, including neighbours outside the view.
  const west=Math.floor(cam/CELL)-1,north=Math.floor(-b.offsetY/CELL)-1;
  const stride=Math.ceil(b.w/CELL)+3;
  const walls=new Uint8Array(stride*(Math.ceil(b.h/CELL)+3));
  function solid(x,y) {
    const i=(y/CELL-north)*stride+x/CELL-west;
    if(!walls[i]) walls[i]=blocksLight(at(x,y)) ? 2 : 1;
    return walls[i]===2;
  }
  function illuminate(x,y,sx,sy,r,power=1) {
    const i=index(x,y),level=levels[i];
    if(level===255) return;
    // Keep occlusion on the ray grid. Sample falloff at the actual pixels,
    // so a moving halo never exposes a whole four-pixel square at once.
    const dx=x-sx,dy=y-sy,rr=r*r;
    const bx=Math.floor(x/CELL)*CELL,by=Math.floor(y/CELL)*CELL;
    let stepX=0,stepY=0;
    if(solid(bx,by)) {
      if(sx<bx && !solid(bx-CELL,by)) stepX=1;
      else if(sx>=bx+CELL && !solid(bx+CELL,by)) stepX=-1;
      if(sy<by && !solid(bx,by-CELL)) stepY=1;
      else if(sy>=by+CELL && !solid(bx,by+CELL)) stepY=-1;
    }
    const farX=Math.max(Math.abs(dx),Math.abs(dx+PATCH-1));
    const farY=Math.max(Math.abs(dy),Math.abs(dy+PATCH-1));
    if(!stepX && !stepY && power===1 && 3*(farX*farX+farY*farY)<=rr) {
      levels[i]=255;
      return;
    }
    const start=i*PATCH*PATCH;
    if(level!==gradient) {
      pixels??=new Uint8Array(levels.length*PATCH*PATCH);
      pixels.fill(level,start,start+PATCH*PATCH);
      levels[i]=gradient;
    }
    for(let v=0;v<PATCH;v++) {
      const yy=(dy+v)**2;
      for(let u=0;u<PATCH;u++) {
        const k=start+v*PATCH+u;
        let light=255*power*Math.min(1,1.5*(1-((dx+u)**2+yy)/rr));
        if(stepX || stepY) {
          const depthX=stepX>0 ? x+u-bx : stepX<0 ? bx+CELL-1-x-u : CELL;
          const depthY=stepY>0 ? y+v-by : stepY<0 ? by+CELL-1-y-v : CELL;
          const d=Math.min(depthX,depthY)/CELL;
          light*=1-d*d*(3-2*d);
        }
        if(light>pixels[k]) pixels[k]=light;
      }
    }
  }

  function local(sx,sy,r,power) {
    for(let row=Math.max(top,Math.floor((sy-r)/PATCH));row<top+rows && row*PATCH<sy+r;row++)
      for(let col=Math.max(left,Math.floor((sx-r)/PATCH));col<left+cols && col*PATCH<sx+r;col++) {
        const x=col*PATCH,y=row*PATCH;
        if(levels[index(x,y)]!==255 && lightReaches(sx,sy,x,y,at)) illuminate(x,y,sx,sy,r,power);
      }
  }
  local(g.h.x,g.h.y-16,36,1);
  for(const p of g.sparkLights??[]) local(p.x,p.y,34,Math.min(1,p.remaining*4));

  function apply() {
    const {w,h,data,offsetY}=b;
    for(let row=0;row<rows;row++) {
      const y=(top+row)*PATCH+offsetY;
      for(let col=0;col<cols;col++) {
        const patch=row*cols+col,level=levels[patch];
        if(level===255) continue;
        const x=(left+col)*PATCH-cam;
        for(let v=Math.max(0,y);v<Math.min(h,y+PATCH);v++) {
          const end=v*w+Math.min(w,x+PATCH);
          const start=patch*PATCH*PATCH+(v-y)*PATCH-v*w-x;
          for(let i=v*w+Math.max(0,x);i<end;i++) {
            const light=level===gradient ? pixels[start+i] : level;
            data[i]=light ? mix(dark,data[i],light/255) : dark;
          }
        }
      }
    }
  }
  function visible(x,y) {
    const i=index(x,y);
    if(levels[i]!==gradient) return levels[i]>0;
    const u=Math.floor(x)-Math.floor(x/PATCH)*PATCH,v=Math.floor(y)-Math.floor(y/PATCH)*PATCH;
    return pixels[i*PATCH*PATCH+v*PATCH+u]>0;
  }
  return {illuminate,apply,visible};
}
