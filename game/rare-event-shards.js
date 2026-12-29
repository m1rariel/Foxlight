import { CELL } from './grid.js';
import { blocked, vertical } from './terrain.js';
import { filled } from './water.js';
import { rareEventAt, underOpenSky } from './rare-event.js';
import { stockRoom } from './stock.js';

export const starShard='starShard';
export const shardFall=.65;
const offsets=[-4,3,6,-6,2,-2,8,-8];

function landings(g) {
  const {h,map}=g;
  const origin=Math.floor(h.x/CELL)*CELL+CELL/2;
  const shards=[];
  for(const dx of offsets) {
    const x=origin+dx*CELL,y=map.ground(x);
    if(x<map.west+12 || x>map.east-12 || Math.abs(h.y-y)>32)continue;
    if(blocked(g,x,y) || filled(g,x,y-1) || vertical(g,{x,y},y)!==y)continue;
    shards.push({x,y});
    if(shards.length===3)break;
  }
  return shards;
}

export function loadRareShower(g,save) {
  const event=rareEventAt(g), shower=save?.rareShower;
  if(event?.id!=='shower' || shower?.day!==event.day ||
     !Number.isFinite(shower.landedAt) || shower.landedAt<event.begins ||
     shower.landedAt>Math.min(event.ends,g.clock+shardFall) ||
     !Array.isArray(shower.shards) || shower.shards.length>3)return;
  const seen=new Set();
  const shards=shower.shards.filter(p=>{
    if(!p || !Number.isInteger(p.x) || p.x<g.map.west+12 || p.x>g.map.east-12 ||
       p.y!==g.map.ground(p.x) || seen.has(p.x))return false;
    seen.add(p.x);
    return true;
  }).map(({x,y})=>({x,y}));
  g.rareShower={day:event.day,landedAt:shower.landedAt,shards};
}

export function rareShowerDelta(g) {
  const event=rareEventAt(g);
  if(event?.id!=='shower' || g.rareShower?.day!==event.day)return {};
  const {day,landedAt,shards}=g.rareShower;
  return {rareShower:{day,landedAt,shards:shards.map(p=>({...p}))}};
}

export function tickRareShower(g,gain) {
  const event=rareEventAt(g);
  if(event?.id!=='shower') {
    if(g.rareShower)delete g.rareShower;
    return;
  }
  const h=g.h;
  if(g.noclip || h.hp<=0 || h.grab)return;
  if(g.rareShower?.day!==event.day) {
    if(!h.grounded || !underOpenSky(g) || g.clock+shardFall>=event.ends)return;
    // A blocked landing is retried at most twice per second.
    if(g.clock<(g.showerRetryAt??0))return;
    const shards=landings(g);
    if(!shards.length) {
      g.showerRetryAt=g.clock+.5;
      return;
    }
    g.rareShower={day:event.day,landedAt:g.clock+shardFall,shards};
    delete g.showerRetryAt;
    return;
  }
  const {shards,landedAt}=g.rareShower;
  if(g.clock<landedAt)return;
  for(let i=shards.length-1;i>=0;i--) {
    const {x,y}=shards[i];
    if(Math.abs(h.x-x)>14 || Math.abs(h.y-y)>14 || blocked(g,x,y,4,8))continue;
    if(stockRoom(g,starShard) && gain(g,starShard,x,y))shards.splice(i,1);
  }
}
