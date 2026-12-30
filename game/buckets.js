import { bucketTarget } from './terrain.js';
import { insert, withdraw } from './stock.js';
import { syncInventory } from './inventory.js';
import { fluidAt, fluidLimit, fluidPoint, fluidTypes, loadWater } from './water.js';
import { transferBucket } from './plumbing.js';

import { buckets } from './placement.js';
export { buckets };
export const bucketOf = type => type ? type+'Bucket' : 'bucket';

// Exchange the item and liquid together, even when a full pack has no spare slot.
function exchange(g,item,next) {
  const pack={...g.pack,cells:g.pack.cells.slice()};
  if (!withdraw(pack,item,1,undefined,g.quickSlot) || !insert(pack,next,1)) return false;
  g.pack=pack;
  syncInventory(g);
  return true;
}

export function bucketAt(g,px,py,item) {
  if (!buckets.includes(item) || g.noclip || g.h.hp<=0 || g.respawn>0 || !g.pack) return false;
  const target=bucketTarget(g,px,py);
  if (!target) return false;
  const {x,y,tank}=target;
  const type=fluidTypes.find(t=>bucketOf(t)===item) ?? null;
  if (tank) {
    if (!g.decor.includes(tank)) return false;
    const draft={...tank}, hand={decor:[draft],bucket:type};
    if (!transferBucket(hand,draft) || !exchange(g,item,bucketOf(hand.bucket))) return false;
    Object.assign(tank,draft);
    return bucketOf(hand.bucket);
  }
  const liquid=fluidAt(g,x,y);
  if (!!type===!!liquid || (type && g.water?.cells.size>=fluidLimit)) return false;
  const next=bucketOf(liquid);
  if (!exchange(g,item,next)) return false;
  if (!g.water) loadWater(g,{water:[]});
  const key=x+','+y;
  if (type) g.water.cells.set(key,fluidPoint(x,y,type));
  else g.water.cells.delete(key);
  g.water.settled=false;
  return next;
}
