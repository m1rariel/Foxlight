import { mod } from './art.js';
import { rareEventAt, underOpenSky } from './rare-event.js';
import { shardFall } from './rare-event-shards.js';
import { text } from './type.js';

export function drawRareSky(b,g,cam) {
  const event=rareEventAt(g);
  if(!event || !underOpenSky(g))return;
  const top=-b.offsetY;
  const skyShift=Math.min(0,top);
  const visible=(x,y)=>x>=0 && x<b.w && y<g.map.ground(x+cam)-16;
  const x=Math.floor(b.w*.72), y=68+skyShift;
  if(event.id==='eclipse' && visible(x,y)) {
    b.glow(x,y,37,'ff9650',.56);
    b.oval(x,y,21,20,'ffc881');
    b.oval(x-1,y-1,17,17,'161428');
    b.star(x+17,y+6,4,'fff3c1');
  } else if(event.id==='bloodMoon' && visible(x,y)) {
    b.glow(x,y,40,'a83153',.54);
    b.oval(x,y,17,17,'df6269');
    b.oval(x+4,y+3,8,5,'b64962');
    b.oval(x-6,y-5,5,3,'f7897b');
  } else if(event.id==='shower') {
    const phase=(g.clock-event.begins)*25;
    for(let i=0;i<16;i++) {
      const u=mod(i*139-phase*.75,b.w+60)-30;
      const v=mod(i*59+phase,138)+20+skyShift;
      if(visible(u,v) && v>=top) {
        b.line(u+12,v-12,u,v,'a88bdf');
        b.star(u,v,3,'fff0c7');
      }
    }
  } else if(event.id==='aurora') {
    for(let u=0;u<b.w;u+=4) {
      const v=78+skyShift+Math.sin(u/59+g.clock*.75)*13+Math.sin(u/24-g.clock*.35)*6;
      if(!visible(u,v+19))continue;
      const height=7+Math.round(8*(.5+.5*Math.sin(u*.049+g.clock)));
      b.shade(u,v-8,4,height+11,'5d6ad2',.27);
      b.shade(u,v,4,height,'45ecbd',.46);
      b.r(u,v+height,4,2,'aff6d3');
    }
  }
}

export function drawStarShard(b,x,y) {
  b.stamp(x-4,y-4,[
    '....l....',
    '...lwl...',
    '..lwts...',
    '.lwttss..',
    'ltttss...',
    '.tsss....',
    '..ss.....',
  ], {l:'ddc5ff',w:'fff4cc',t:'a58aff',s:'6b63ba'});
}

export function drawRareShards(b,g,cam) {
  const event=rareEventAt(g), shower=g.rareShower;
  if(event?.id!=='shower' || shower?.day!==event.day)return;
  const fall=Math.max(0,(shower.landedAt-g.clock)/shardFall);
  for(const shard of shower.shards) {
    const x=Math.round(shard.x-cam), y=Math.round(shard.y-5-64*fall);
    if(x<0 || x>=b.w || y+b.offsetY<0 || y+b.offsetY>=b.h)continue;
    if(fall)b.line(x+4,y-12,x,y,'b897f5');
    b.glow(x,y,9,'c3a1ff',.42);
    drawStarShard(b,x,y);
  }
}

function mist(b,x,y) {
  const top=-b.offsetY, radius=102, band=12;
  for(let row=0;row<b.h;row+=band) {
    const height=Math.min(band,b.h-row), worldY=top+row;
    const dy=worldY+height/2-y;
    b.shade(0,worldY,b.w,height,'6f91a2',.16);
    if(Math.abs(dy)>=radius) {
      b.shade(0,worldY,b.w,height,'65899a',.82);
      continue;
    }
    const half=Math.sqrt(radius**2-dy**2);
    const left=Math.min(b.w,Math.round(x-half)),right=Math.max(0,Math.round(x+half));
    if(left>0)b.shade(0,worldY,left,height,'65899a',.82);
    if(right<b.w)b.shade(right,worldY,b.w-right,height,'65899a',.82);
  }
}

export function drawRareForeground(b,g,cam) {
  const event=rareEventAt(g);
  if(!event)return;
  const top=-b.offsetY, center=Math.floor(b.w/2);
  // The fog reveals the existing cache even through the haze. Reading the
  // desk and opening its tile still use the existing ruin interaction.
  if(event.id==='magicFog' && underOpenSky(g)) {
    mist(b,g.h.x-cam,g.h.y-16);
    const cache=g.scribe && !g.scribe.opened && g.scribe.tiles[2];
    if(cache) {
      const x=Math.round(cache.x-cam), y=cache.y-12;
      if(x>12 && x<b.w-12 && y>top+12 && y<top+b.h) {
        b.glow(x,y,18,'ade5ff',.65);
        b.star(x,y,6,'dbfaff');
        text(b,'Тайник',x,y-16,'d5f7ff',.5,1,2);
      }
    }
  }
  text(b,event.name,center,top+28,event.color,.5,1,2);
}
