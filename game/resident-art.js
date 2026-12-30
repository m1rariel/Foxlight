import { Screen } from './art.js';

// Scale tools and gestures with the body, anchored at the soles.
const frame=new Screen(48,26);
export function paintResident(b,x,y,height,paint) {
  const scale=41/height;
  if(x < -24*scale || x>=b.w+24*scale || y+b.offsetY<0 || y+b.offsetY>=b.h+45)return;
  frame.data.fill(0);
  paint(frame,24,26);
  for(let row=26-height;row<26;row++) {
    const top=Math.round((row-26)*scale);
    const h=Math.round((row+1-26)*scale)-top;
    for(let col=0;col<48;col++) {
      const color=frame.data[row*48+col];
      if(!color)continue;
      const left=Math.round((col-24)*scale);
      b.r(x+left,y+top,Math.round((col-23)*scale)-left,h,color);
    }
  }
}
