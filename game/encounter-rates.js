// #206: one attempt per ten active exploration seconds. Geometry, local caps
// and the swamp-only jungle eligibility are checked by the caller.
export const rates=Object.freeze(Object.fromEntries(Object.entries({
  valley:{p:.2,cap:2,weights:{slime:40,hedgehog:20,wasp:12,boar:10,magpie:10,stump:8}},
  jungle:{p:.25,cap:2,weights:{frog:28,leech:20,heron:10,crab:16,dragonfly:18,doll:8}},
  mushroom:{p:.3,cap:3,weights:{amanita:24,snail:20,jelly:14,mantis:12,mole:18,puffball:12}},
  desert:{p:.35,cap:3,weights:{mimic:6,scorpion:30,cobra:20,vulture:12,scarab:18,hound:14}},
  frost:{p:.4,cap:3,weights:{ibex:22,owl:15,golem:12,leopard:15,bat:20,centipede:16}},
}).map(([zone,row])=>[zone,Object.freeze({...row,weights:Object.freeze(row.weights)})])));

// random() must return a value in [0,1). A failed chance consumes one draw,
// a successful chance two; unavailable zones/compositions consume none.
// Iterate table order so caller ordering and duplicate IDs cannot change odds.
export function rollEncounter(zone,eligibleIds,random) {
  if(!Object.hasOwn(rates,zone)) return null;
  const row=rates[zone],eligible=new Set(eligibleIds);
  const entries=Object.entries(row.weights).filter(([id])=>eligible.has(id));
  if(!entries.length||random()>=row.p) return null;
  let choice=random()*entries.reduce((sum,[,weight])=>sum+weight,0);
  for(const [id,weight] of entries) {
    if(choice<weight) return id;
    choice-=weight;
  }
  return null;
}
