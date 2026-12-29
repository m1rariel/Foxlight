import { drawCreature } from './creature-art.js';
import { Screen, c, mix } from './art.js';
import { particleCount } from './combat-feedback.js';
import { eliteSize } from './elite.js';

const ink={raging:'ff4536',armored:'b6d4e8',giant:'ffae42',agile:'b382ff',ferocious:'df214f',leader:'ffda58'};
const tiles=new Map();

export function drawEliteFrame(b,m,x,y,w,h) {
  if(!m.modifiers?.length)return;
  const colors=m.modifiers.map(id=>ink[id]);
  for(const edge of [y,y+h-1]) {
    for(let i=0;i<w-2;i+=6)b.r(x+1+i,edge,Math.min(6,w-2-i),1,colors[(i/6)%colors.length]);
  }
  b.r(x,y+1,1,h-2,colors[0]);
  b.r(x+w-1,y+1,1,h-2,colors.at(-1));
}

// Reuse the actual animation's alpha mask, including native sheets and mirrored poses.
function paint(b,m,x,y,t,options,source,left,top,flip) {
  const scale=eliteSize(m),w=source.w*scale,h=source.h*scale;
  const u=x+Math.round((left-x)*scale),v=y+Math.round((top-y)*scale);
  if(!tiles.has(w))tiles.set(w,{sprite:new Screen(w,h),shadow:new Screen(w,h)});
  const {sprite,shadow}=tiles.get(w);
  const mods=m.modifiers,agile=options.trails!==false && mods.includes('agile'),violet=c(ink.agile)&0xffffff;
  const fury=1-m.hp/m.maxHp;
  let head=h;
  for(let j=0;j<h;j++) {
    const row=Math.floor(j/scale)*source.w;
    for(let i=0;i<w;i++) {
      const pixel=source.data[row+Math.floor(i/scale)];
      sprite.data[j*w+i]=pixel;
      if(pixel>>>24)head=Math.min(head,j);
      if(agile)shadow.data[j*w+i]=violet|(Math.round((pixel>>>24)*.28)<<24);
    }
  }
  if(head===h)return;
  if(options.elite===false) {
    b.blit(sprite,u,v,flip);
    return;
  }
  const crown=v+head-4;
  for(const mod of mods) {
    const color=ink[mod],pulse=(1+Math.sin(t*10))/2;
    const glow=mod==='ferocious'?.15+fury*(.24+.5*pulse):
      mod==='raging' && t%1<.09?.7:.24;
    b.glow(x,y-12*scale,30*scale,color,glow);
    if(mod==='agile' && agile) {
      const d=m.dir<0?1:-1;
      b.blit(shadow,u+d*6,v,flip);
      for(let i=0;i<shadow.data.length;i++)shadow.data[i]=(shadow.data[i]&0xffffff)|((shadow.data[i]>>>25)<<24);
      b.blit(shadow,u+d*12,v,flip);
    }
    if(mod==='leader')b.stamp(x-4,crown-4,['#...#...#','##.###.##','.#######.','.#######.'],{'#':color});
    for(let k=0;k<particleCount(options.particles,5);k++) {
      const f=(t*(mod==='raging'?2.5:.85)+k*.37)%1;
      const px=x+Math.round(Math.sin(k*2.4+f)*scale*16);
      if(mod==='giant')b.r(px,y-Math.round(f*5),3,2,'d89757');
      else if(mod==='leader' || mod==='raging')b.star(px,y-Math.round(f*32*scale),k%2+1,color);
    }
  }
  for(let j=head;j<h-1;j++)for(let i=1;i<w-1;i++) {
    const n=j*w+i;
    if(!(sprite.data[n]>>>24))continue;
    const px=u+(flip?w-1-i:i),py=v+j;
    const mod=mods[Math.floor((i+j)/6)%mods.length];
    let color=ink[mod];
    if(mod==='armored' && (i+j+Math.floor(30*t))%15<4)color='ffffff';
    if(mod==='ferocious')color=mix(color,'ff879d',fury*(.5+.5*Math.sin(t*10)));
    if(!(sprite.data[n-1]>>>24))b.p(px+(flip?1:-1),py,color);
    if(!(sprite.data[n+1]>>>24))b.p(px+(flip?-1:1),py,color);
    if(!(sprite.data[n-w]>>>24))b.p(px,py-1,color);
    if(!(sprite.data[n+w]>>>24))b.p(px,py+1,color);
  }
  b.blit(sprite,u,v,flip);
}

export function drawEliteCreature(b,m,pose,x,y,t,bodyOnly=false,opacity=1,options={}) {
  const active=m.modifiers?.length && m.hp>0 && !(m.respawn>0) && opacity===1 && (m.id!=='mimic'||m.awake);
  const canvas=active?{blit:(...args)=>paint(b,m,x,y,t,options,...args)}:b;
  drawCreature(canvas,m.id||'slime',pose.state,pose.seconds,x,y,m.dir<0?-1:1,true,bodyOnly,opacity);
}
