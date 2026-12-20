import { hash } from './strata.js';

// Keep the plan independent of the visible window and the order of travel.
const plans = new WeakMap();
export const STEP = 112;
export const anchorHash = (i,seed) => Math.imul(i ^ seed, 0x9e3779b9) >>> 0;

function add(list, x, n) {
  let shape = n%3;
  if (list.length && list.at(-1).variant%3===shape) shape=(shape+1+(n&1))%3;
  list.push({x,variant:shape+3*((n>>>8)%8)});
}

export function footing(map,x,radius) {
  let y=map.ground(x+radius);
  for (let u=x-radius;u<x+radius;u+=16) y=Math.max(y,map.ground(u));
  return y;
}

export function landmarks(map,seed) {
  if (plans.has(map)) return plans.get(map);
  const temples=[], pyramids=[], ruins=[];
  let first=0;
  while (first*STEP<map.east && map.biomeAt(first*STEP,0)!=='desert') first++;
  // Use the original temple anchors, working inland from the desert.
  let next=Infinity;
  for (let i=first-1;i>=0;i--) {
    const h=anchorHash(i,seed);
    if (h%3) continue;
    let x=i*STEP+h%31;
    if (map.biomeAt(x,0)!=='jungle') continue;
    if (map.biomeAt(x-42,0)!=='jungle') x+=42;
    if (map.biomeAt(x+42,0)!=='jungle') x-=42;
    if (x>next) continue;
    const n=hash(seed,i,175);
    add(temples,x,n);
    next=x-608-n%177;
  }

  // Find the actual biome edge, then prefer level ground around each target.
  let edge=first*STEP;
  while (edge>0 && map.biomeAt(edge-16,0)==='desert') edge-=16;
  next=edge+200;
  for (let i=0; next+120<map.east; i++) {
    const n=hash(seed,i,176);
    const target=next+n%(i===0?48:480);
    let x=target, best=Infinity;
    for (let u=target;u+120<map.east;u+=16) {
      const drop=footing(map,u,120)-map.ground(u);
      if (drop<best) { best=drop; x=u; }
      if (!drop || (i===0 && best<=16) || (u>=target+512 && best<=32)) break;
    }
    if (x+120>=map.east || best>32) break;
    add(pyramids,x,n);
    next=x+1264;
  }

  // Keep the first clearing inhabited, then leave some gaps wholly open.
  for (let i=0;i<pyramids.length;i++) {
    const n=hash(seed,i,177);
    if (i && (n >>> 16)%3===0) continue;
    const lo=pyramids[i].x+512;
    const hi=pyramids[i+1] ? pyramids[i+1].x-512 : map.east-96;
    if (hi>=lo) add(ruins,lo+(n>>>4)%(hi-lo+1),n);
  }
  const result={temples,pyramids,ruins};
  plans.set(map,result);
  return result;
}
