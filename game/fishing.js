import { CELL } from './grid.js';
import { filled, frozenLake, wet } from './water.js';
import { solid } from './terrain.js';
import { addStock, quickItem, stockCount } from './inventory.js';
import { catchItems, catchModes, fishingRod, fishingItems, fishingTool } from './fishing-items.js';
import { levelFor, noteCatch } from './professions.js';
import { limit } from './art.js';

const castRange=4*CELL;
const biteDelay=2;
const biteWindow=1.2;

export function hasSelectedRod(g) {
  return g.h.tool===fishingTool && quickItem(g,g.quickSlot)===fishingRod;
}

export function fishingChoice(g) {
  const level=levelFor(g.professions.fishing.xp);
  const modes=catchModes.filter(mode=>mode.level<=level);
  const index=modes.findIndex(mode=>mode.id===g.fishingMode);
  return {modes,index:Math.max(0,index)};
}

export function cycleFishingMode(g,direction) {
  if (g.fishing || !hasSelectedRod(g) || (direction!==1 && direction!==-1)) return false;
  const {modes,index}=fishingChoice(g);
  if (modes.length<2) return false;
  g.fishingMode=modes[(index+direction+modes.length)%modes.length].id;
  return true;
}

function dryBank(g) {
  const {h}=g;
  return h.hp>0 && h.grounded && !h.grab && !h.guarding && !h.stun && !h.dash &&
    !g.noclip && !g.expedition && !g.respawn &&
    !filled(g,h.x,h.y-6) && stockCount(g,fishingRod)>0;
}

function fishable(g,{x,y}) {
  if (!wet(g,x,y) || filled(g,x,y-CELL) || frozenLake(g,x,y)) return false;
  const {h}=g;
  const dx=x-h.x, dy=y-(h.y-19);
  const distance=Math.hypot(dx,dy);
  if (distance>castRange) return false;
  const steps=Math.ceil(distance/3);
  for (let i=1;i<=steps;i++)
    if (solid(g,h.x+dx*i/steps,h.y-19+dy*i/steps)) return false;
  return true;
}

export function castFishing(g,point) {
  if (g.fishing || !hasSelectedRod(g) || !dryBank(g) ||
      !Number.isFinite(point?.x) || !Number.isFinite(point?.y)) return false;
  const x=Math.floor(point.x/CELL)*CELL+CELL/2, y=Math.floor(point.y/CELL)*CELL;
  if (!fishable(g,{x,y})) return false;
  const {modes,index}=fishingChoice(g);
  const kind=modes[index].id;
  g.fishing={x,y,kind,phase:'wait',elapsed:0,bankX:g.h.x,bankY:g.h.y,hitAt:g.heroHitAt};
  g.used=true;
  return true;
}

function finish(g,status) {
  const item=catchItems[g.fishing.kind];
  g.fishing=null;
  if (status!=='caught') return status;
  if (!addStock(g,item,1)) return 'full';
  noteCatch(g.professions);
  return 'caught';
}

export function tickFishing(g,dt,{press=false,steer=0,reel=false}={}) {
  const line=g.fishing;
  if (!line) return null;
  if (!dryBank(g) || Math.abs(g.h.x-line.bankX)>4 || g.h.y!==line.bankY ||
      g.heroHitAt!==line.hitAt || !fishable(g,line)) return finish(g,'cancelled');
  line.elapsed+=dt;
  if (line.phase==='wait' || line.phase==='bite') {
    if (line.elapsed>=biteDelay+biteWindow-1e-9) return finish(g,'missed');
    if (line.elapsed>=biteDelay-1e-9) line.phase='bite';
    if (!press) return null;
    if (line.phase!=='bite') return finish(g,'missed');
    if (line.kind==='common') return finish(g,'caught');
    Object.assign(line,{phase:line.kind,elapsed:0,position:.5,fish:.5,progress:0,tension:.45,distance:1});
    return null;
  }
  if (line.elapsed>=16) return finish(g,'missed');
  if (line.phase==='rare') {
    line.position=limit(line.position+limit(steer,-1,1)*.65*dt);
    line.fish=.5+Math.sin(line.elapsed*1.8)*.31;
    const inside=Math.abs(line.position-line.fish)<=.13;
    line.progress=limit(line.progress+(inside ? .41 : -.25)*dt);
    if (line.progress>=1) return finish(g,'caught');
    return null;
  }
  const pull=.28+Math.sin(line.elapsed*2.6)*.13;
  line.tension=limit(line.tension+((reel ? .61 : 0)-pull)*dt);
  if (line.tension>=1) return finish(g,'missed');
  if (line.tension<.28 || line.tension>.78) return null;
  if (line.progress<1) line.progress=limit(line.progress+.36*dt);
  else if (reel) {
    line.distance=limit(line.distance-.66*dt);
    if (line.distance<=0) return finish(g,'caught');
  }
  return null;
}

export function fishingInput(g,dt,input,notify) {
  if (!hasSelectedRod(g)) {
    if (g.fishing) g.fishing=null;
    return input;
  }
  const {attack,press,fishingAim,bowAim}=input;
  const line=g.fishing;
  if (input.dash || input.slash || input.jump || input.use || input.cast || input.charge ||
      input.special || input.ability || input.ultimate || input.bite || input.down || g.h.action) {
    g.fishing=null;
    return attack ? {...input,attack:false,press:!!(input.use || input.slash)} : input;
  }
  const steer=Number(!!input.right)-Number(!!input.left);
  if (line && steer && line.phase!=='rare') g.fishing=null;
  else if (line) {
    const result=tickFishing(g,dt,{press:attack && press,steer,reel:attack});
    if (result==='caught') notify('+1 '+fishingItems[catchItems[line.kind]]);
    else if (result==='full') notify('Нет места для улова');
    else if (result==='missed') notify('Рыба сорвалась');
  } else if (attack && press && !castFishing(g,fishingAim ?? bowAim)) notify('Наведи удочку на открытую воду у берега');
  return {...input,attack:false,press:false,
    ...(line?.phase==='rare' && {left:false,right:false})};
}
