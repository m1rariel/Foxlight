import low from './low.mjs';
import forest from './forest.mjs';
import high from './high.mjs';
import biomes from './biomes.mjs';
import { biomeCreatures, biomeMobStats } from '../../../../game/biome-creatures.js';

export const artists=[...low,...forest,...high,...biomes];
export const ids=[
  'slime','hedgehog','wasp','boar','magpie','stump',
  'frog','leech','heron','crab','dragonfly','doll',
  'amanita','snail','jelly','mantis','mole','puffball',
  'mimic','scorpion','cobra','vulture','scarab','hound',
  'ibex','owl','golem','leopard','bat','centipede',
  ...Object.values(biomeCreatures).flat().map(([id])=>id)
];
const airborne=new Set(['wasp','magpie','heron','dragonfly','jelly','vulture','owl','bat']);
const hops=new Set(['slime','frog','amanita','mimic']);
const profiles=new Map(artists.map((draw,n)=>{
  const id=ids[n], jump=hops.has(id), pounce=jump||id==='leopard';
  const motion=(airborne.has(id)||biomeMobStats[id]?.fly)?'fly':jump?'hop':'ground';
  const overrides={};
  if(pounce) overrides.attack={contact:6};
  if(id==='mimic') {
    overrides.move={fps:30};
    overrides.tell={fps:40};
    overrides.attack.fps=40;
  }
  return [draw,{motion,overrides,moveHeight:jump?(id==='mimic'?16:14):0,
    attackHeight:pounce?(id==='leopard'?16:22):0}];
}));
export const profile=draw=>profiles.get(draw);
