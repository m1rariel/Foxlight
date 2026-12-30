import { BEACON, ground } from './valley.js';
import { bossNames } from './gates.js';
import { finaleRoute, finaleDestination } from './finale.js';
import { text } from './type.js';

const runes=[
  ['.xxx.','..x..','.xxx.','x.x.x','..x..'],
  ['.xxx.','x.x.x','xxxxx','..x..','.xxx.'],
  ['..x..','.x.x.','x.x.x','.x.x.','..x..'],
];
const colors=['a5e88d','fcb1e4','a9daff'];

export function drawFinaleRunes(b,g,cam) {
  if (!g.finale || !g.lit) return;
  const x=Math.round(BEACON-cam),y=ground(BEACON)-17;
  if (x<-26 || x>b.w+26 || y+b.offsetY<-8 || y+b.offsetY>b.h+8) return;
  for (const [i,{biome}] of finaleRoute.entries()) {
    const u=x+10*(i-1), lit=g.bossWins.has(biome);
    b.r(u-4,y-4,9,9,'231c35');
    if (lit) b.glow(u,y,10,colors[i],.55);
    b.stamp(u-2,y-2,runes[i],{x:lit?colors[i]:'60516f'});
  }
}

export function storyEclipseVisible(g,night) {
  return !!g.finale && !g.finale.completed && night<.55 &&
    g.h.y-16<=g.map.ground(g.h.x);
}

export function drawStoryEclipse(b,g,cam) {
  const x=Math.round(b.w*.74),y=68+Math.min(0,-b.offsetY);
  if (y>=g.map.ground(x+cam)-16) return;
  b.glow(x,y,46,'d2a8d9',.58);
  b.oval(x,y,21,21,'f4c5b1');
  b.oval(x,y,18,18,'342347');
  b.p(x-12,y-16,'fff6d4');
  b.p(x+17,y+10,'fff6d4');
}

export function drawFinaleQuest(b,g,x,y) {
  if (!g.finale || !g.lit) return false;
  const title=g.finale.completed ? 'Сюжет завершён · Затмение снято' : 'Три руны маяка';
  text(b,title,x,y,'ffc967',.5);
  for (const [i,{biome,region}] of finaleRoute.entries()) {
    const won=g.bossWins.has(biome);
    const status=won?'Руна горит':g.miniWins.has(biome)?'Портал открыт':'Найди знак мини-босса';
    text(b,region+' · '+status,x,y+18+31*i,won?colors[i]:'fff2c5',.5);
    text(b,bossNames[biome],x,y+29+31*i,'ddad88',.5);
  }
  if (g.finale.completed) {
    text(b,'Можно вернуться к оставшимся порталам',x,y+112,'90e8d2',.5);
    return true;
  }
  const next=finaleDestination(g);
  const dx=next.x-g.h.x;
  const where=Math.abs(dx)<=24?'рядом':(dx<0?'на запад ':'на восток ')+Math.ceil(Math.abs(dx)/16)+' бл.';
  text(b,next.label+' · '+where,x,y+112,'90e8d2',.5);
  const hint=next.x===BEACON?'E у маяка · снять затмение'
    : next.sky && g.h.y>next.y+24?'Построй подъём к островам'
    : 'Местный мини-босс открывает красный портал';
  text(b,hint,x,y+124,'fff2c5',.5);
  return true;
}
