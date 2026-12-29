import { observeSpell } from './spirit-trials.js';
import { combatTargets } from './mini-sites.js';
import { CELL, materialAt } from './grid.js';
import { filled } from './water.js';
import { decorAt } from './decor.js';
import { mobLineOfSight, mobProtected } from './mob-perception.js';
import { hop } from './slime-motion.js';
import { payForSpell } from './combat-spells.js';

export const elements=Object.freeze({spark:'Огонь',ice:'Вода',wind:'Воздух',earth:'Земля'});
const origin=x=>Math.floor(x/CELL)*CELL;

export function raiseSpikes(g,x,y,originPoint=g.h,onCast,destination=g.h) {
  if(!g.knowsEarth || !Number.isFinite(x) || !Number.isFinite(y)) return '';
  const h=originPoint;
  const left=origin(x),cx=left+8;
  const at=top=>materialAt(g.grid,left,top,'front',g.map.baseAt);
  let floor=origin(y);
  for(let i=0;i<4 && !at(floor);i++) floor+=CELL;
  const top=floor-2*CELL;
  const fail='Выбери свободное место на земле';
  if(!at(floor) || top<g.map.top || floor>=g.map.bottom || Math.hypot(cx-h.x,top+16-h.y+16)>160 ||
     !mobLineOfSight(g,h.x,h.y-16,cx,top+16) || [h,destination].some(p=>Math.abs(cx-p.x)<14 && p.y>top && p.y-32<floor) ||
     combatTargets(g).some(m=>m.hp>0 && Math.abs(m.x-cx)<20 && m.y-hop(m)>top && m.y-hop(m)-17<floor) ||
     [...g.chests,...g.workbenches,...g.stations].some(d=>Math.abs(d.x-cx)<16 && d.y>top && d.y<=floor))return fail;
  for(const v of [top,top+CELL]) if(at(v)||filled(g,left,v)||decorAt(g,left,v))return fail;
  if(!payForSpell(g,2)) return 'Не хватает маны';
  onCast?.();
  observeSpell(g,'earth');
  g.spikes={x:left,y:top,remaining:g.trials?.earth?.learned?3.75:3};
  return 'Каменные шипы';
}

export function pushWind(g,hit,dx) {
  if(mobProtected(g,hit.x)) return;
  hit.knock=(Math.sign(dx)||g.h.face)*(g.trials?.wind?.learned?525:420);
}

export function drawWind(b,x,y,age) {
  b.glow(x,y,21,'b2f9d7',.4);
  for(let i=0;i<6;i++){
    const r=4+i*1.6,v=y+10-i*4,a=age*18+i*.8;
    b.line(x-r,v,x+Math.cos(a)*r,v+2,'59beae');
    b.line(x+Math.cos(a)*r,v+2,x+r,v,'ddfff3');
    b.p(x+Math.sin(a)*r,v-1,'fcfff2');
  }
}
export function drawSpikes(b,g,cam) {
  const {x,y,remaining}=g.spikes;
  const u=x-cam;
  for(const [dx,h] of [[0,22],[8,26],[4,32]]){
    b.poly('393049',u+dx,y+32,u+dx+4,y+32-h,u+dx+8,y+32);
    b.poly('b78c67',u+dx+1,y+31,u+dx+4,y+35-h,u+dx+4,y+31);
    b.line(u+dx+4,y+33-h,u+dx+3,y+41-h,remaining<.5?'f19456':'ffdb94');
  }
}
