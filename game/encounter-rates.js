import { biomeCreatures } from './biome-creatures.js';

// Population changes the odds, never the number allowed.
export const rates=Object.freeze(Object.fromEntries(Object.entries({
  valley:{weights:{slime:40,hedgehog:20,wasp:12,boar:10,magpie:10,stump:8}},
  jungle:{weights:{frog:28,leech:20,heron:10,crab:16,dragonfly:18,doll:8}},
  mushroom:{weights:{amanita:24,snail:20,jelly:14,mantis:12,mole:18,puffball:12}},
  desert:{weights:{mimic:6,scorpion:30,cobra:20,vulture:12,scarab:18,hound:14}},
  frost:{weights:{ibex:22,owl:15,golem:12,leopard:15,bat:20,centipede:16}},
  ...Object.fromEntries(Object.entries(biomeCreatures).map(([zone,rows])=>
    [zone,{weights:Object.fromEntries(rows.map(([id])=>[id,1]))}])),
}).map(([zone,row])=>[zone,Object.freeze({...row,weights:Object.freeze(row.weights)})])));

// Baseline and sparse population acceleration at 60 rolls per second.
export function spawnChance(zone,night,underground,count) {
  const jungle=zone==='jungle';
  const base=underground?240:jungle?(night?144:240):(night?360:600);
  const reference=underground?9:jungle?(night?9:7):(night?6:5);
  const band=Math.min(4,Math.floor(count*5/reference));
  return 1/(base*(6+band)/10);
}

// random() must return a value in [0,1). A failed chance consumes one draw,
// a successful chance two; unavailable zones/compositions consume none.
// Iterate table order so caller ordering and duplicate IDs cannot change odds.
export function rollEncounter(zone,eligibleIds,random,probability=spawnChance(zone,false,false,5)) {
  if(!Object.hasOwn(rates,zone)) return null;
  const row=rates[zone],eligible=new Set(eligibleIds);
  const entries=Object.entries(row.weights).filter(([id])=>eligible.has(id));
  if(!entries.length||random()>=probability) return null;
  let choice=random()*entries.reduce((sum,[,weight])=>sum+weight,0);
  for(const [id,weight] of entries) {
    if(choice<weight) return id;
    choice-=weight;
  }
  return null;
}
