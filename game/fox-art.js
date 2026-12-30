import { wispSources } from './light-sources.js';
import { chosen } from './talents.js';
import { effect } from './effects.js';
import { surface } from './art.js';
import { drawHero } from './hero.js';
import { CELL, materialAt } from './grid.js';
import { blocksLight, caveLights } from './cave-light.js';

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

function flame(b,x,y,bend) {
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

const flames=[-1,1].map(bend=>surface(7,10,b=>flame(b,3,6,bend)));
function drawFlame(b,g,cam,x,y,t,index) {
  const image=flames[Math.sin(t*3+index*1.7)>0?1:0];
  const left=x-3,top=y-6;
  // A flame centre fits in air, but the tip or rim may cross a tile seam.
  const bx=Math.floor(left/CELL)*CELL,by=Math.floor(top/CELL)*CELL;
  if(!g.grid || left+image.w<=bx+CELL && top+image.h<=by+CELL)
    return b.blit(image,left-cam,top);
  for(let v=by;v<top+image.h;v+=CELL) for(let u=bx;u<left+image.w;u+=CELL) {
    if(blocksLight(materialAt(g.grid,u,v,'front',g.map?.baseAt))) continue;
    for(let py=Math.max(top,v);py<Math.min(top+image.h,v+CELL);py++)
      for(let px=Math.max(left,u);px<Math.min(left+image.w,u+CELL);px++) {
        const color=image.data[(py-top)*image.w+px-left];
        if(color) b.p(px-cam,py,color);
      }
  }
}

export function drawWispLight(b,g,cam) {
  const points=wispSources(g);
  if(points.length) {
    const lights=points.map(([x,y])=>[x-cam,y,58,'79d9d0',.22]);
    const at=(x,y)=>g.grid?materialAt(g.grid,x,y,'front',g.map?.baseAt):null;
    caveLights(b,lights,at,cam);
  }
  return points;
}

export function drawFoxMagic(b,g,cam,points=drawWispLight(b,g,cam)) {
  const h=g.h;
  if(h?.species!=='fox')return;
  const t=Number.isFinite(g.t)?g.t:0;
  if(g.foxTimers && h.hp>0)drawTalents(b,g,cam,t);
  for(const decoy of g.decoys??[]) {
    if(!decoy || !Number.isFinite(decoy.x) || !Number.isFinite(decoy.y) ||
      !Number.isFinite(decoy.remaining) || decoy.remaining<=0)continue;
    const x=decoy.x-cam,y=decoy.y;
    if(x+61<0||x-60>=b.w||y+10+b.offsetY<0||y-75+b.offsetY>=b.h)continue;
    b.blit(ghost(decoy.face<0?-1:1,decoy.remaining<.25),x-60,y-75);
  }
  points.forEach(([x,y],i)=>drawFlame(b,g,cam,x,y,t,i));
}

// Half of the giant's mask, mirrored around the muzzle.
const mask=[
  '          r','         rf','        rff','       rfpf',
  '      rfppf','    rfffpfr','rrrfffffff','fffgffffff',
  'fffgfffffr','ffffffrrfff','fffrpppffffr','pfffrggpppp',
  'ppfffppppp','pppppppp','rrpppp','rrpp','pp',
];
const fire={r:'ab3945',f:'f57232',p:'ffe8ac',g:'ffba44'};

function drawTalents(b,g,cam,t) {
  const {h,foxTimers:f}=g;
  const x=Math.round(h.x-cam),y=Math.round(h.y);
  if(f.guard>2.7 || f.attack>1.8) {
    const r=f.guard>2.7?21:14;
    b.glow(x,y-16,r+8,'84ffe8',.53);
    for(let i=0;i<10;i++) {
      const a=t*6+i*Math.PI/5;
      b.r(x+Math.round(r*Math.cos(a)),y-16+Math.round(r*Math.sin(a)),2,2,'b9fff6');
    }
  }
  if(!f.spirit)return;
  if(chosen(h,30,'a')) {
    b.glow(x,y-17,39,'ff681e',.65);
    effect(b,'torch',x-h.face*9,y-5,t,h.face);
    effect(b,'burningWood',x+h.face*9,y-2,t+.3,h.face);
    for(let i=0;i<10;i++) {
      const age=(t*1.8+i*.31)%1;
      const u=x+(i%2?1:-1)*(8+Math.round(6*Math.sin(i+t*5)));
      const v=y-3-Math.round(age*41);
      b.r(u,v,2,age<.6?6:2,age<.65?fire.f:fire.g);
      if(age<.5)b.r(u+1,v+3,2,4,fire.p);
    }
  } else if(chosen(h,30,'b')) {
    const top=y-82+Math.round(3*Math.sin(t*4));
    const phase=(8-f.spirit+2+1e-9)%3;
    if(phase<1)effect(b,'falseTrail',x,y-15,phase);
    b.glow(x,top+23,47,'ff752d',phase<.3 ? .9 : .48);
    for(const side of [-1,1]) {
      for(let j=0;j<mask.length;j++)for(let i=0;i<mask[j].length;i++) {
        const color=fire[mask[j][i]];
        if(color)b.r(x+side*i*3-1,top+j*3,3,3,color);
      }
      if(phase<.32)for(let i=0;i<20;i++) {
        const a=(i+.5)*Math.PI/20;
        const r=5*CELL*Math.sqrt(phase/.32);
        b.r(x+Math.round(side*r*Math.sin(a)),y-12+Math.round(r*.4*Math.cos(a)),3,2,fire.g);
      }
    }
  }
}
