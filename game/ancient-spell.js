import { activeAncient, hollowStar } from './ancient-items.js';
import { blocked } from './terrain.js';
import { combatTargets } from './mini-sites.js';
import { hop } from './slime-motion.js';
import { eliteSize } from './elite.js';

export function recordAncientSpell(g,{kind,x,y},scene=g) {
  const h=g.h;
  if(activeAncient(h)!==hollowStar)return;
  const from=scene===g?h:scene;
  (scene.ancient??={}).imprint={x:from.x,y:from.y,face:h.face,kind,
    dx:Number.isFinite(x)?x-from.x:0,dy:Number.isFinite(y)?y-from.y:0,at:g.t};
}

function occupiedInWorld(g,mark) {
  return mark.x<g.map.west+12 || mark.x>g.map.east-12 || blocked(g,mark.x,mark.y) ||
    combatTargets(g).some(m=>{
      if(m.hp<=0 || m.respawn>0 || m.ai?.buried)return false;
      const scale=eliteSize(m);
      if(Math.abs(m.x-mark.x)>=6+13*scale)return false;
      const feet=m.y-hop(m);
      return feet>mark.y-32 && feet-23*scale<mark.y;
    });
}

export function swapAncientSpell(g,cast,scene=g,occupied=occupiedInWorld) {
  const state=scene.ancient, mark=state?.imprint;
  if(!mark)return 'Полая звезда · сначала примени заклинание';
  if(occupied(g,mark))return 'Полая звезда · место занято';
  const h=g.h, from=scene===g?h:scene;
  const origin={x:from.x,y:from.y,face:mark.face};
  if(!cast({kind:mark.kind,x:origin.x+mark.dx,y:origin.y+mark.dy},origin,mark))return '';
  state.swap={from:origin,to:mark,at:g.t};
  delete state.imprint;
  if(scene!==g)Object.assign(scene,{x:mark.x,y:mark.y,vy:0,iceVx:0,grounded:false});
  else Object.assign(h,{x:mark.x,y:mark.y,vx:0,vy:0,knock:0,grounded:false,
    wall:0,climbing:false,leap:null,highJump:false,coyote:0,buffer:0,queue:0});
  return 'Полая звезда · обмен';
}
