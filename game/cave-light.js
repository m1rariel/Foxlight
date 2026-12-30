import { CELL } from './grid.js';

// Keep the light compositor (including nativeLight) unchanged. Restore only
// shadowed patches after each additive glow. World-aligned four-pixel patches
// preserve pixel-art edges and remain identical when the camera is cropped.
export const PATCH = 4;
const transparent = new Set(['window','openDoorTop','openDoorBottom','openGate','ladder','platform']);
export const blocksLight = tile => tile && !transparent.has(tile);
let pixels = new Uint32Array(0), spans = new Uint32Array(0);
function reserve(size) {
  if(pixels.length<size) pixels=new Uint32Array(size);
  if(spans.length<size*2) spans=new Uint32Array(size*2);
}

function trace(sx,sy,tx,ty,opaque) {
  const originX=Math.floor(sx/CELL),originY=Math.floor(sy/CELL);
  let x=originX,y=originY;
  const endX=Math.floor(tx/CELL),endY=Math.floor(ty/CELL);
  const dx=tx-sx,dy=ty-sy,stepX=Math.sign(dx),stepY=Math.sign(dy);
  const deltaX=dx?CELL/Math.abs(dx):Infinity,deltaY=dy?CELL/Math.abs(dy):Infinity;
  let edgeX=dx?((x+(stepX>0?1:0))*CELL-sx)/dx:Infinity;
  let edgeY=dy?((y+(stepY>0?1:0))*CELL-sy)/dy:Infinity;
  while(x!==endX || y!==endY) {
    if(Math.abs(edgeX-edgeY)<1e-12) {
      if(opaque(x+stepX,y) && opaque(x,y+stepY)) return false;
      x+=stepX;y+=stepY;edgeX+=deltaX;edgeY+=deltaY;
    } else if(edgeX<edgeY) {x+=stepX;edgeX+=deltaX;}
    else {y+=stepY;edgeY+=deltaY;}
    // Light the first opaque face; it blocks every cell beyond that face.
    if(x===endX && y===endY) return true;
    if(opaque(x,y)) return false;
  }
  return true;
}

export function lightReaches(sx,sy,tx,ty,at) {
  return trace(sx,sy,Math.floor(tx/PATCH)*PATCH+PATCH/2,Math.floor(ty/PATCH)*PATCH+PATCH/2,
    (x,y)=>blocksLight(at(x*CELL,y*CELL)));
}

// Unlike a lit wall face, a moving light source must be in open space.
export function lightFits(sx,sy,tx,ty,at) {
  return !blocksLight(at(tx,ty)) && lightReaches(sx,sy,tx,ty,at);
}

function visibility(source,at,previous) {
  const {x:sx,y:sy,r}=source;
  const west=Math.floor((sx-r-CELL)/CELL),north=Math.floor((sy-r-CELL)/CELL);
  const width=Math.ceil((2*r+2*CELL)/CELL)+2;
  const cells=source.cells=new Uint8Array(width*width);
  const opaque=(x,y)=>{
    const i=(y-north)*width+x-west;
    if(!cells[i]) {
      const material=at(x*CELL,y*CELL);
      cells[i]=blocksLight(material) ? 2 : 1;
    }
    return cells[i]===2;
  };
  const left=Math.floor((sx-r-PATCH)/PATCH),top=Math.floor((sy-r-PATCH)/PATCH);
  const stride=Math.ceil((2*r+2*PATCH)/PATCH)+2;
  // Reuse rays only when every cell they consulted is still as opaque.
  // Unseen patches remain lazy when scrolling reveals more of a source.
  let valid=previous?.r===r;
  if(valid) {
    for(let i=0;i<cells.length;i++) {
      if(!previous.cells[i])continue;
      opaque(west+i%width,north+Math.floor(i/width));
      if(cells[i]!==previous.cells[i]) {valid=false;break;}
    }
  }
  const mask=source.mask=valid?previous.mask:new Uint8Array(stride*stride);
  return (x,y)=>{
    const mx=Math.floor(x/PATCH),my=Math.floor(y/PATCH),i=(my-top)*stride+mx-left;
    if(!mask[i]) mask[i]=trace(sx,sy,mx*PATCH+PATCH/2,my*PATCH+PATCH/2,opaque)?1:2;
    return mask[i]===1;
  };
}

const lastSources=new WeakMap();
export function caveLights(b,lights,at,cam=0,staticLayer) {
  const sources=new Map();
  for(const [sx,y,r] of lights) {
    const x=sx+cam,key=`${x},${y}`;
    const previous=sources.get(key);
    if(!previous || r>previous.r) sources.set(key,{x,y,r});
  }
  const previous=lastSources.get(staticLayer);
  for(const [key,source] of sources) source.visible=visibility(source,at,previous?.get(key));
  if(staticLayer) lastSources.set(staticLayer,sources);
  for(const light of lights) {
    const [sx,y,r]=light,cx=Math.round(sx),cy=Math.round(y)+b.offsetY;
    const left=Math.max(0,cx-r),right=Math.min(b.w,cx+r+1);
    const top=Math.max(0,cy-r),bottom=Math.min(b.h,cy+r+1);
    if(left>=right || top>=bottom) continue;
    reserve(Math.ceil(right-left)*Math.ceil(bottom-top));
    const visible=sources.get(`${sx+cam},${y}`).visible;
    let count=0,spanCount=0;
    const worldLeft=Math.floor((left+cam)/PATCH)*PATCH;
    const worldTop=Math.floor((top-b.offsetY)/PATCH)*PATCH;
    for(let wy=worldTop;wy<bottom-b.offsetY;wy+=PATCH) {
      const py=Math.round(wy)+b.offsetY,firstY=Math.max(top,py),lastY=Math.min(bottom,py+PATCH);
      // A patch wholly outside the glow cannot need a shadow restored.
      const dy=Math.max(0,firstY-cy,cy-lastY+1);
      for(let wx=worldLeft;wx<right+cam;wx+=PATCH) {
        const px=Math.round(wx-cam),firstX=Math.max(left,px),lastX=Math.min(right,px+PATCH);
        const length=lastX-firstX;
        const dx=Math.max(0,firstX-cx,cx-lastX+1);
        if(length<=0 || dx*dx+dy*dy>=r*r) continue;
        if(visible(wx,wy)) {
          b.mineSight?.illuminate(wx,wy,sx+cam,y,r);
          continue;
        }
        for(let row=firstY;row<lastY;row++) {
          const start=row*b.w+firstX;
          spans[spanCount++]=start;spans[spanCount++]=length;
          for(let j=0;j<length;j++) pixels[count++]=b.data[start+j];
        }
      }
    }
    b.glow(...light);
    let saved=0;
    for(let i=0;i<spanCount;i+=2) {
      const start=spans[i],length=spans[i+1];
      for(let j=0;j<length;j++) b.data[start+j]=pixels[saved++];
    }
  }
}
