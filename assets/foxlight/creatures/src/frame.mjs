import {profile} from './motion.mjs';
import { Screen, c, mix } from '../../../../game/art.js';

export const width = 96, height = 80, anchor = [48,72], count = 12;
export const clips = {
  idle:   {row:0, fps:8, loop:true},
  move:   {row:1, fps:15, loop:true},
  tell:   {row:2, fps:18, loop:false},
  attack: {row:3, fps:24, loop:false, contact:3},
  hurt:   {row:4, fps:30, loop:false},
  death:  {row:5, fps:16, loop:false},
};
const outline = '21182f';
const ease = t => t*t*(3-2*t);
function pose(clip, i) {
  const phase = i*Math.PI/6, t = i/11;
  return {clip,i,t,phase,walk:+(clip==='move'),
    blink:clip==='idle' && i===9,
    wind:clip==='tell' ? ease(Math.min(1,t*1.18)) : clip==='attack' ? [1,.75,.22][i] || 0 : 0,
    hit:clip==='attack' ? [0,.08,.54,1,1,.91,.72,.44,.2,.08,.02,0][i] : 0,
    recoil:clip==='hurt' ? [0.42,.84,1,.94,.8,.61,.41,.26,.15,.07,.02,0][i] : 0,
    fall:clip==='death' ? ease(t) : 0};
}

// Pixel coordinates relative to the ground. Keep the final outline out of interior seams.
function brushes(b, x0, y0) {
  const dot = (x,y,k) => b.p(x0+x,y0+y,k);
  const rect = (x,y,w,h,k) => b.r(x0+x,y0+y,w,h,k);
  const oval = (x,y,w,h,k) => b.oval(x0+x,y0+y,w,h,k);
  const line = (x,y,u,v,k,w=1) => b.line(x0+x,y0+y,x0+u,y0+v,k,w);
  const poly = (pts,k) => b.poly(k,...pts.flatMap(([x,y])=>[x0+x,y0+y]));
  function orb(x,y,w,h,[shadow,base,light]) {
    const rx=Math.round(w), ry=Math.round(h);
    for(let v=-ry;v<=ry;v++) {
      const by=v/(ry+.35);
      const span=Math.floor((rx+.45)*Math.sqrt(1-by*by));
      for(let u=-span;u<=span;u++) {
        const bx=u/(rx+.45);
        const key=.54*Math.sqrt(Math.max(0,1-bx*bx-by*by))-.36*bx-.72*by;
        dot(x+u,y+v,key>.77?light:key>.07?base:shadow);
      }
    }
  }
  function eye(x,y,k='ffcf53',blink=false) {
    rect(x-2,y,4,1,outline);
    if(blink) return;
    rect(x-1,y-2,3,5,outline);
    rect(x-2,y-1,5,3,outline);
    rect(x,y-1,2,3,k);
    dot(x+1,y,outline);
    dot(x,y-1,'fffde1');
  }
  return {dot,rect,oval,line,poly,orb,eye};
}

export function frame(draw,clip,i,layer=false) {
  const s=pose(clip,i);
  s.attackLayer=layer===true?'tail':layer;
  const {moveHeight,attackHeight}=profile(draw);
  const heightPx=clip==='move'?moveHeight:clip==='attack'?attackHeight:0;
  s.jump=heightPx?Math.max(0,1-((i-5)/4)**2):0;
  if(clip==='attack' && attackHeight) {
    s.wind=[1,.94,.54,.16][i]||0;
    s.hit=[0,0,.08,.23,.5,.82,1,.95,.63,.24,.08,0][i];
  }
  const b=new Screen(width,height);
  const dx=Math.round(5*s.recoil+3*Math.sin(s.fall*Math.PI));
  const dy=Math.round(heightPx*s.jump+2*s.recoil+4*Math.sin(s.fall*Math.PI));
  draw(brushes(b,anchor[0]-dx,anchor[1]-dy),s);
  const out=new Screen(width,height);
  const flash=clip==='hurt'?[.68,.86,.38,.16][i]||0:0;
  for(let n=0;n<b.data.length;n++) {
    const pixel=b.data[n];
    const x=n%width, y=Math.floor(n/width);
    if(pixel && (x<2||x>=width-2||y<2||y>=height-2)) throw Error('sprite outside frame '+clip+' '+i);
    if(!pixel && !(b.data[n-1]||b.data[n+1]||b.data[n-width]||b.data[n+width])) continue;
    let color=pixel||c(outline);
    if(flash && pixel) color=mix(color,'fff6d8',flash);
    if(s.fall) {
      // Break into gold embers from the feet up. The last frame clears the actor.
      const grain=((x*53+y*37+x*y*13)%101)/101;
      const front=(anchor[1]-y)/70*.56+grain*.44;
      if(s.fall>=front+.05 || i===11) continue;
      if(s.fall>front-.09) color=grain>.6?c('fff3c9'):c('f7a545');
    }
    out.data[n]=color;
  }
  if (clip==='death' && i>=4 && i<11) {
    const age=i-4;
    for(let j=0;j<12-age;j++) {
      const angle=j*2.4;
      const x=anchor[0]+Math.cos(angle)*(6+age*2)-dx;
      const y=anchor[1]-12+Math.sin(angle)*7-age*(2+j%3)+age*age*.19;
      out.star(x,y,age<4 && j%3===0?2:1,age<4?'fff6b8':'ff9550');
    }
  }
  return out;
}
