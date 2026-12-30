import { CELL } from './grid.js';
import { filled, frozenLake, wet } from './water.js';
import { solid, blocked } from './terrain.js';
import { quickItem, stockCount } from './inventory.js';
import { catchModes, fishingRod, fishingTool } from './fishing-items.js';
import { fishingZone, landCatch } from './angler-loot.js';
import { levelFor } from './professions.js';
import { limit } from './art.js';

const castRange=j=>(4+(j?.castCells??0))*CELL;
function tackle(j={}){
  return {
    range:castRange(j),
    delay:2-(j.biteTime??0), window:1.2+(j.hookTime??0),
    band:.13+(j.shoalBand??0)/100, frequency:1.8*(1-(j.fishSlow??0)/100),
    track:.41*(1+(j.trackRate??0)/100),
    margin:(j.lineBand??0)/100, reelRate:.66*(1+(j.reelRate??0)/100),
  };
}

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

export function openFishingWater(g,x,y) {
  return wet(g,x,y) && !filled(g,x,y-CELL) && !frozenLake(g,x,y) && !solid(g,x,y-1);
}

function fishable(g,{x,y,range},h=g.h) {
  if (!openFishingWater(g,x,y)) return false;
  const dx=x-h.x, dy=y-(h.y-19);
  const distance=Math.hypot(dx,dy);
  if (distance>range) return false;
  const steps=Math.ceil(distance/3);
  for (let i=1;i<=steps;i++)
    if (solid(g,h.x+dx*i/steps,h.y-19+dy*i/steps)) return false;
  return true;
}

// H looks at live water, including player-made ponds. Prefer a spot with
// a clear cast from a dry, standing-height bank over water inside a wall.
export function fishingSpot(g,zone){
  const range=castRange(g.h.jewels);
  let best;
  for(const [left,y] of g.water?.cells.values()??[]){
    const x=left+CELL/2;
    if(fishingZone(g,x,y)!==zone || !openFishingWater(g,x,y))continue;
    const distance=Math.hypot(g.h.x-x,g.h.y-y);
    if(best?.bank && best.distance<=distance)continue;
    let bank;
    for(let i=1;i<=range/CELL && !bank;i++)for(const dir of [-1,1]){
      const u=x+dir*i*CELL;
      if(u<=g.map.west || u>=g.map.east)continue;
      for(const v of [y+CELL,y,y-CELL,y-2*CELL]){
        if(solid(g,u,v) && !filled(g,u,v-6) && !blocked(g,u,v) && fishable(g,{x,y,range},{x:u,y:v})){
          bank={x:u,y:v};
          break;
        }
      }
    }
    if(!best || bank && !best.bank || !!bank===!!best.bank && distance<best.distance)best={x,y,distance,bank};
  }
  return best;
}

// Keep even a one-cell pool clickable. Only inspect the small rectangle
// within reach of the rod, regardless of the total amount of world water.
export function castingRows(g){
  const rows=[],range=castRange(g.h.jewels),cy=g.h.y-19;
  const left=Math.ceil((g.h.x-range-CELL/2)/CELL)*CELL+CELL/2;
  for(let y=Math.ceil((cy-range)/CELL)*CELL;y<=cy+range;y+=CELL){
    for(let x=left;x<=g.h.x+range;x+=CELL){
      if(fishable(g,{x,y,range})){
        rows.push(y);
        break;
      }
    }
  }
  return rows;
}

export function castFishing(g,point) {
  if (g.fishing || !hasSelectedRod(g) || !dryBank(g) ||
      !Number.isFinite(point?.x) || !Number.isFinite(point?.y)) return false;
  const x=Math.floor(point.x/CELL)*CELL+CELL/2, y=Math.floor(point.y/CELL)*CELL;
  const setup=tackle(g.h.jewels);
  if (!fishable(g,{x,y,range:setup.range})) return false;
  const {modes,index}=fishingChoice(g);
  const kind=modes[index].id;
  g.fishing={x,y,kind,...setup,zone:fishingZone(g,x,y),phase:'wait',elapsed:0,
    bankX:g.h.x,bankY:g.h.y,hitAt:g.heroHitAt};
  g.used=true;
  return true;
}

function finish(g,status) {
  const line=g.fishing;
  g.fishing=null;
  if (status!=='caught') return status;
  line.notice=landCatch(g,line);
  return line.notice?'caught':'full';
}

export function tickFishing(g,dt,{press=false,steer=0,reel=false}={}) {
  const line=g.fishing;
  if (!line) return null;
  if (!dryBank(g) || Math.abs(g.h.x-line.bankX)>4 || g.h.y!==line.bankY ||
      g.heroHitAt!==line.hitAt || !fishable(g,line)) return finish(g,'cancelled');
  line.elapsed+=dt;
  if (line.phase==='wait' || line.phase==='bite') {
    if (line.elapsed>=line.delay+line.window-1e-9) return finish(g,'missed');
    if (line.elapsed>=line.delay-1e-9) line.phase='bite';
    if (!press) return null;
    if (line.phase!=='bite') return finish(g,'missed');
    if (line.kind==='common') return finish(g,'caught');
    Object.assign(line,{phase:line.kind,elapsed:0,position:.5,fish:.5,progress:0,tension:.45,distance:1});
    return null;
  }
  if (line.elapsed>=16) return finish(g,'missed');
  if (line.phase==='rare') {
    line.position=limit(line.position+limit(steer,-1,1)*.65*dt);
    line.fish=.5+Math.sin(line.elapsed*line.frequency)*.31;
    const inside=Math.abs(line.position-line.fish)<=line.band;
    line.progress=limit(line.progress+(inside ? line.track : -.25)*dt);
    if (line.progress>=1) return finish(g,'caught');
    return null;
  }
  const pull=.28+Math.sin(line.elapsed*2.6)*.13;
  line.tension=limit(line.tension+((reel ? .61 : 0)-pull)*dt);
  if (line.tension>=1) return finish(g,'missed');
  if (line.tension<.28-line.margin || line.tension>.78+line.margin) return null;
  if (line.progress<1) line.progress=limit(line.progress+.36*dt);
  else if (reel) {
    line.distance=limit(line.distance-line.reelRate*dt);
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
    if (result==='caught') notify(line.notice);
    else if (result==='full') notify('Нет места для улова');
    else if (result==='missed') notify('Рыба сорвалась');
  } else if (attack && press && !castFishing(g,fishingAim ?? bowAim)) notify('Наведи удочку на открытую воду у берега');
  return {...input,attack:false,press:false,
    ...(line?.phase==='rare' && {left:false,right:false})};
}
