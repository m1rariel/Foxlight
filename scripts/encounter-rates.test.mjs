import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {biomeCreatures} from '../game/biome-creatures.js';
import {rates,rollEncounter,spawnChance} from '../game/encounter-rates.js';

const atlas=JSON.parse(readFileSync(new URL('../assets/foxlight/creatures/atlas.json',import.meta.url)));
const expected={
  valley:[{slime:40,hedgehog:20,wasp:12,boar:10,magpie:10,stump:8}],
  jungle:[{frog:28,leech:20,heron:10,crab:16,dragonfly:18,doll:8}],
  mushroom:[{amanita:24,snail:20,jelly:14,mantis:12,mole:18,puffball:12}],
  desert:[{mimic:6,scorpion:30,cobra:20,vulture:12,scarab:18,hound:14}],
  frost:[{ibex:22,owl:15,golem:12,leopard:15,bat:20,centipede:16}],
};
function seeded(seed) {
  let state=seed>>>0;
  return ()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
}
function withinFourSigma(actual,p,n,label) {
  assert.ok(Math.abs(actual/n-p)<=4*Math.sqrt(p*(1-p)/n),`${label}: ${actual}/${n}, expected ${p}`);
}

test('Approved species weights and original and local atlas IDs match the plan',()=>{
  assert.deepEqual(Object.keys(rates),[...Object.keys(expected),...Object.keys(biomeCreatures)]);
  for(const [zone,rows] of Object.entries(biomeCreatures))
    assert.deepEqual(Object.keys(rates[zone].weights),rows.map(([id])=>id));
  for(const [zone,[weights]] of Object.entries(expected)) {
    assert.deepEqual(rates[zone],{weights});
    assert.equal(Object.values(weights).reduce((a,b)=>a+b,0),100);
  }
  const ids=Object.values(rates).flatMap(row=>Object.keys(row.weights));
  assert.equal(ids.length,36);
  assert.equal(new Set(ids).size,36);
  assert.deepEqual(ids.toSorted(),atlas.creatures.map(a=>a.id).toSorted());
  assert.ok(Object.isFrozen(rates));
  for(const row of Object.values(rates)) {
    assert.ok(Object.isFrozen(row));
    assert.ok(Object.isFrozen(row.weights));
  }
});

test('unsupported biomes and unavailable compositions consume no draws',()=>{
  const never=()=>assert.fail('unexpected random draw');
  for(const zone of [...['crystal','depths','sky'].filter(zone=>!Object.hasOwn(biomeCreatures,zone)),
    'sandstone','unknown','constructor','__proto__'])
    assert.equal(rollEncounter(zone,atlas.creatures.map(a=>a.id),never),null);
  for(const zone of Object.keys(rates)) {
    assert.equal(rollEncounter(zone,[],never),null);
    assert.equal(rollEncounter(zone,['unknown'],never),null);
  }
});

test('chance and cumulative weight boundaries, stable ordering and deduplication',()=>{
  for(const [zone,row] of Object.entries(rates)) {
    const ids=Object.keys(row.weights);
    const total=ids.reduce((sum,id)=>sum+row.weights[id],0);
    let calls=0;
    assert.equal(rollEncounter(zone,ids,()=>{calls++;return spawnChance(zone,false,false,5);}),null);
    assert.equal(calls,1);
    assert.equal(rollEncounter(zone,ids,()=>0),ids[0]);
    assert.equal(rollEncounter(zone,ids,()=>1-Number.EPSILON),null);
    let cursor=0;
    for(let i=0;i<ids.length;i++) {
      let n=0;
      // Interior of each interval avoids floating point boundary ambiguity.
      assert.equal(rollEncounter(zone,[...ids].reverse().concat(ids[0]),()=>n++? (cursor+.5)/total:0),ids[i]);
      cursor+=row.weights[ids[i]];
    }
    let n=0;
    assert.equal(rollEncounter(zone,ids,()=>n++?1-Number.EPSILON:0),ids.at(-1));
  }
  for(const [draw,id] of [[0,'slime'],[.4,'hedgehog'],[.6,'wasp']]) {
    let n=0;
    assert.equal(rollEncounter('valley',Object.keys(rates.valley.weights),()=>n++?draw:0),id);
  }
  let n=0;
  assert.equal(rollEncounter('valley',['hedgehog','hedgehog','unknown'],()=>n++?1-Number.EPSILON:0),'hedgehog');
});

test('10,000 attempts per row and 10,000 conditional weighted choices stay within four sigma',t=>{
  for(const [index,[zone,row]] of Object.entries(rates).entries()) {
    const ids=Object.keys(row.weights),random=seeded(206+index);
    const total=ids.reduce((sum,id)=>sum+row.weights[id],0);
    let successes=0;
    for(let i=0;i<10000;i++) if(rollEncounter(zone,ids,random)!==null) successes++;
    withinFourSigma(successes,spawnChance(zone,false,false,5),10000,zone);
    const weightsRandom=seeded(1206+index),counts=Object.fromEntries(ids.map(id=>[id,0]));
    for(let i=0;i<10000;i++) {
      let call=0;
      counts[rollEncounter(zone,ids,()=>call++?weightsRandom():0)]++;
    }
    for(const id of ids) withinFourSigma(counts[id],row.weights[id]/total,10000,zone+' '+id);
    t.diagnostic(`${zone}: successes=${successes}/10000; conditional weights=${JSON.stringify(counts)}`);
  }
});

test('subset weights are renormalized without changing the encounter chance',()=>{
  const random=seeded(2206),ids=['scorpion','cobra','vulture','scarab'];
  const counts=Object.fromEntries(ids.map(id=>[id,0]));
  for(let i=0;i<10000;i++) {
    let call=0;
    counts[rollEncounter('desert',ids,()=>call++?random():0)]++;
  }
  for(const id of ids) withinFourSigma(counts[id],rates.desert.weights[id]/80,10000,id);
  assert.equal(rollEncounter('desert',ids,()=>1/600),null);
});

test('identical seeds reproduce the full encounter sequence',()=>{
  const sequence=()=>{
    const random=seeded(302082);
    return Array.from({length:10000},(_,i)=>{
      const zone=Object.keys(rates)[i%5];
      return rollEncounter(zone,Object.keys(rates[zone].weights),random);
    });
  };
  assert.deepEqual(sequence(),sequence());
});

test('Sparse bonuses taper to a positive baseline regardless of population',()=>{
  for(const [count,d] of [360,420,480,540,600,600].entries())
    assert.equal(spawnChance('valley',false,false,count),1/d);
  for(const [zone,night,deep,d] of [['valley',true,false,360],['jungle',false,false,240],
    ['jungle',true,false,144],['frost',true,true,240],['desert',false,false,600]])
    assert.equal(spawnChance(zone,night,deep,10000),1/d);
});
