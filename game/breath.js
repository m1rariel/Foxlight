import { CELL } from './grid.js';
import { wet } from './water.js';
import { limit, rgb } from './art.js';

export const airCapacity = 12;
const bubbles = 6, perBubble = airCapacity / bubbles;
// A fixed breathing point prevents idle bobbing from refilling air.
export const submerged = (g,h) => wet(g,h.x+4*h.face,h.y-25);

export function tickBreath(g,dt) {
  const h=g.h;
  const diving=submerged(g,h);
  if (!diving && h.airSeconds===airCapacity) return;
  const left=h.airSeconds+(diving ? -dt*(1-(h.jewels?.air??0)/100) : 4*dt);
  if (diving && h.airSeconds>0 && left<1e-8) g.lastBubbleAt=g.t;
  // Snap only at bubble boundaries so a fixed step cannot leave a lit sliver.
  const boundary=Math.round(left/perBubble)*perBubble;
  h.airSeconds=limit(Math.abs(left-boundary)<1e-8 ? boundary : left,0,airCapacity);
}

// Tint the hero canvas before compositing. Mirroring happens later in blit.
export function tintUnderwater(q,g,h,cx,cy) {
  if (!g.water?.cells.size) return;
  const left=Math.round(h.x)-cx, top=Math.round(h.y)-cy;
  for (let y=Math.floor(top/CELL)*CELL;y<top+q.h;y+=CELL) {
    for (let x=Math.floor(left/CELL)*CELL;x<left+q.w;x+=CELL) {
      if (!wet(g,x,y)) continue;
      const a=Math.max(0,x-left), b=Math.min(q.w,x+CELL-left);
      const start=h.face<0 ? q.w-b : a, end=h.face<0 ? q.w-a : b;
      const surface=!wet(g,x,y-1);
      for (let row=Math.max(0,y-top);row<Math.min(q.h,y+CELL-top);row++) {
        const rim=row===y-top && surface ? 24 : 0;
        for (let i=row*q.w+start;i<row*q.w+end;i++) {
          const p=q.data[i];
          if (!(p>>>24)) continue;
          const r=p&255, green=(p>>>8)&255, blue=(p>>>16)&255;
          q.data[i]=(p&0xff000000) | (rgb(r*.48,green*.67+r*.11+rim,blue*.74+r*.16+rim)&0xffffff);
        }
      }
    }
  }
}

export function drawBreath(b,g,x,y) {
  const h=g.h;
  if (g.noclip || h.hp<=0 || (h.airSeconds>=airCapacity && !submerged(g,h))) return;
  const center=limit(x,29,b.w-30);
  const top=Math.max(7-b.offsetY,y-55);
  for(let i=0;i<bubbles;i++) {
    const u=center-25+i*10, v=top+Math.round(Math.sin(g.t*3+i*.85));
    const fill=h.airSeconds/perBubble-i;
    const last=i===0 && fill<=1;
    const pulse=last && Math.sin(g.t*9)>0;
    const ink='112339', rim=last?'ffb679':'97e7fa';
    if(fill<=0) {
      b.oval(u,v,2,2,ink);
      b.p(u,v,last?'ff8869':'628ba1');
      const age=last ? g.t-g.lastBubbleAt : -fill*perBubble;
      if(age>=0 && age<.2 && submerged(g,h)) {
        const spread=3+Math.round(age*10);
        for(const d of [-1,1]) {
          b.p(u+d*spread,v-2,rim);
          b.p(u+d*2,v-spread,'f0fcff');
        }
      }
      continue;
    }
    const r=(fill>.35?4:fill>.12?3:2)+(pulse?1:0);
    b.oval(u,v,r,r,ink);
    b.oval(u,v,r-1,r-1,rim);
    if(r>=3) b.oval(u,v,r-2,r-2,last?'bc604e':'2781ac');
    b.r(u-r+2,v-r+2,r>3?2:1,1,'ffffff');
    if(r>=4) b.p(u+1,v+1,'cefcff');
  }
}
