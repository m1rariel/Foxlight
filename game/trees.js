import { hash } from './strata.js';
import { WEST, EAST } from './valley.js';
import { landmarks, footing } from './landmarks.js';

// Formerly baked into the valley artwork. Keep the original positions and paint order.
const valleyTrees = [
  [-590, 120, 'shade'],
  [-332, 133, 'shade'],
  [-209, 157, 'shade'],
  [-107, 122, 'shade'],
  [-19, 162, 'shade'],
  [32, 128, 'shade'],
  [476, 121, 'shade'],
  [545, 159, 'shade'],
  [642, 141, 'shade'],
  [925, 185, 'shade'],
  [990, 153, 'shade'],
  [1105, 108, 'shade'],
  [1286, 158, 'shade'],
  [1507, 179, 'shade'],
  [1571, 137, 'shade'],
  [1625, 178, 'shade'],
  [-645, 199, 'green'],
  [6, 173, 'green'],
  [508, 158, 'maple'],
  [728, 128, 'green'],
  [1222, 183, 'green'],
  [1650, 186, 'green'],
];

// Pick alternating anchors independently, then fill the gaps with a
// different silhouette from either neighbour, including across chunks.
function treeVariant(seed, index, n) {
  const family = i => hash(seed,i,82)%3;
  let shape = family(index);
  if(index%2) {
    const left=family(index-1), right=family(index+1);
    shape = left===right ? (left+1+n%2)%3 : 3-left-right;
  }
  return shape+3*((n>>>8)%8);
}

export function extraTrees(map, spec) {
  const trees=[];
  function add(x, style, variant) {
    trees.push({kind:'tree', x, y:map.ground(x), style, variant, hp:3, respawn:0, bump:0});
  }
  for (const [x,h,style] of valleyTrees) add(x,style,h);
  if (!spec) return trees;

  const {seed}=spec;
  if (!map.biomeAt) {
    // v1/v2 had ordinary woodland on both sides of the valley.
    for (let i=Math.floor(map.west/288);i*288<map.east;i++) {
      const n=hash(seed,i,16), x=i*288+64+n%128;
      if (x-128>=map.west && x+128<map.east && (x+128<WEST || x-128>=EAST))
        add(x,'woodland',(n>>>8)%7);
    }
    return trees;
  }

  const {temples}=landmarks(map,seed);
  for (const dir of [-1,1]) {
    const jungle=dir===1, style=jungle?'jungle':'mushroom';
    const radius=jungle?104:52, start=jungle?EAST:WEST;
    for (let i=0;;i++) {
      const n=hash(seed,i,17+dir);
      const center=start+dir*(168+i*304);
      if (map.biomeAt(center-dir*60,0)!==style) break;
      // Pick a stable patch within each band. Prefer flat roots clear of temples.
      let x, best=Infinity;
      for (let d=-56;d<=56;d+=8) {
        const u=center+d;
        if (map.biomeAt(u-radius,0)!==style || map.biomeAt(u+radius,0)!==style) continue;
        const drop=footing(map,u,16)-map.ground(u);
        const score=drop*16+Math.abs(d+56-n%113)+(temples.some(t=>Math.abs(t.x-u)<64)?128:0);
        if (score<best) { best=score; x=u; }
      }
      if (x!==undefined) add(x,style,jungle?treeVariant(seed,i,n):n%24);
    }
  }
  return trees;
}
