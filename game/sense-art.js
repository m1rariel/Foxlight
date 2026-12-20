import { behindWall, closestOre } from './abilities.js';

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
  const ore=closestOre(g);
  if (ore) marker(b,ore.x-cam,ore.y,false);
  for (const m of g.slimes) {
    const y=m.y-hop(m)-10;
    if (m.respawn<=0 && behindWall(g,m.x,y)) marker(b,m.x-cam,y,true);
  }
}
