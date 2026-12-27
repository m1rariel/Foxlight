import { behindWall } from './abilities.js';
import { sensedOres } from './rabbit-talents.js';

function marker(b,x,y,enemy) {
  const color=enemy?'ff927b':'72ffdc';
  const half=enemy?13:8;
  for (const dx of [-1,1]) for (const dy of [-1,1]) {
    const u=x+(dx<0?-half:half-1), v=y+(dy<0?-half:half-1);
    const left=u-(dx>0?4:0), top=v-(dy>0?4:0);
    b.r(left-1,v-1,7,3,'21172f');
    b.r(u-1,top-1,3,7,'21172f');
    b.r(left,v,5,1,color);
    b.r(u,top,1,5,color);
  }
}

export function drawSenses(b,g,cam,hop) {
  drawField(b,g.rabbitEffect,cam);
  for (const ore of sensedOres(g)) marker(b,ore.x-cam,ore.y,false);
  for (const p of g.rabbitPreview?.cells ?? []) marker(b,p.x+8-cam,p.y+8,false);
  for (const m of g.slimes) {
    const y=m.y-hop(m)-10;
    if (m.respawn>0 || !behindWall(g,m.x,y)) continue;
    marker(b,m.x-cam,y,true);
    const track=g.rabbitHeard?.get(m);
    if (track?.left>1e-9 && track.angle!==undefined) arrow(b,m.x-cam,y-19,track.angle);
  }
}

function arrow(b,x,y,a) {
  const u=Math.cos(a), v=Math.sin(a);
  for (const size of [4,2]) {
    const dot=(i,j)=>b.r(Math.round(x+i*u-j*v)-size/2,Math.round(y+i*v+j*u)-size/2,
      size,size,size===4?'21172f':'ffbd7b');
    for (let i=-5;i<=5;i++) dot(i,0);
    for (let i=1;i<=3;i++) { dot(5-i,i); dot(5-i,-i); }
  }
}

function drawField(b,e,cam) {
  if (!e) return;
  const x=Math.round(e.x-cam), y=Math.round(e.y), t=e.age;
  if (e.gravity) {
    for (let i=0;i<64;i++) {
      const a=i*Math.PI/32+t*.25;
      b.r(x+Math.round(64*Math.cos(a)),y+Math.round(64*Math.sin(a)),2,2,
        i%4?'77ceb9':'e0ffdf');
    }
    for (let i=0;i<9;i++) {
      const u=x-40+i*10, v=y+42-Math.floor((t*32+i*23)%84);
      b.r(u,v,3,2,'78b6ae');
      b.r(u,v-1,2,1,'dbffcf');
    }
    return;
  }
  const impact=t<2.5?1:4, d=t-impact;
  const lift=Math.round(10*Math.max(0,1-Math.abs(d+.13)*7));
  const rock=(u,v,w,h)=>{
    b.r(u,v+2,w,h-4,'28243d');
    b.r(u+2,v,w-4,h,'28243d');
    b.r(u+2,v+2,w-4,h-5,'75647c');
    b.r(u+3,v+2,w-7,2,'b3a3a1');
  };
  rock(x-10,y-24,20,24);
  rock(x-8,y-32,16,13);
  for (const side of [-1,1]) {
    b.r(x+side*4-1,y-26,3,2,'b6ffcf');
    rock(x+side*14-6,y-15-lift,12,15);
    if (d>=0 && d<.25) b.r(x+side*Math.round(d*168)-3,y-2,7,2,'fce6ac');
  }
}
