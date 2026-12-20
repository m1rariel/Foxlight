import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rates,rollEncounter} from '../game/encounter-rates.js';

const atlas=JSON.parse(readFileSync(new URL('../assets/foxlight/creatures/atlas.json',import.meta.url)));
const expected={
  valley:[.2,2,{slime:40,hedgehog:20,wasp:12,boar:10,magpie:10,stump:8}],
  jungle:[.25,2,{frog:28,leech:20,heron:10,crab:16,dragonfly:18,doll:8}],
  mushroom:[.3,3,{amanita:24,snail:20,jelly:14,mantis:12,mole:18,puffball:12}],
  desert:[.35,3,{mimic:6,scorpion:30,cobra:20,vulture:12,scarab:18,hound:14}],
  frost:[.4,3,{ibex:22,owl:15,golem:12,leopard:15,bat:20,centipede:16}],
};
function seeded(seed) {
  let state=seed>>>0;
  return ()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
}
function withinFourSigma(actual,p,n,label) {
  assert.ok(Math.abs(actual/n-p)<=4*Math.sqrt(p*(1-p)/n),`${label}: ${actual}/${n}, expected ${p}`);
}

test('approved rates and all 30 distinct atlas IDs match the plan',()=>{
  assert.deepEqual(Object.keys(rates),Object.keys(expected));
  for(const [zone,[p,cap,weights]] of Object.entries(expected)) {
    assert.deepEqual(rates[zone],{p,cap,weights});
    assert.equal(Object.values(weights).reduce((a,b)=>a+b,0),100);
  }
  const ids=Object.values(rates).flatMap(row=>Object.keys(row.weights));
  assert.equal(ids.length,30);
  assert.equal(new Set(ids).size,30);
  assert.deepEqual(ids.toSorted(),atlas.creatures.map(a=>a.id).toSorted());
  assert.ok(Object.isFrozen(rates));
  for(const row of Object.values(rates)) {
    assert.ok(Object.isFrozen(row));
    assert.ok(Object.isFrozen(row.weights));
  }
});

test('empty biomes and unavailable compositions consume no draws',()=>{
  const never=()=>assert.fail('unexpected random draw');
  for(const zone of ['crystal','depths','sky','sandstone','unknown','constructor','__proto__'])
    assert.equal(rollEncounter(zone,atlas.creatures.map(a=>a.id),never),null);
  for(const zone of Object.keys(rates)) {
    assert.equal(rollEncounter(zone,[],never),null);
    assert.equal(rollEncounter(zone,['unknown'],never),null);
  }
});

test('chance and cumulative weight boundaries, stable ordering and deduplication',()=>{
  for(const [zone,row] of Object.entries(rates)) {
    const ids=Object.keys(row.weights);
    let calls=0;
    assert.equal(rollEncounter(zone,ids,()=>{calls++;return row.p;}),null);
    assert.equal(calls,1);
    assert.equal(rollEncounter(zone,ids,()=>0),ids[0]);
    assert.equal(rollEncounter(zone,ids,()=>1-Number.EPSILON),null);
    let cursor=0;
    for(let i=0;i<ids.length;i++) {
      let n=0;
      // Interior of each interval avoids floating point boundary ambiguity.
      assert.equal(rollEncounter(zone,[...ids].reverse().concat(ids[0]),()=>n++? (cursor+.5)/100:0),ids[i]);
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
    let successes=0;
    for(let i=0;i<10000;i++) if(rollEncounter(zone,ids,random)!==null) successes++;
    withinFourSigma(successes,row.p,10000,zone);
    const weightsRandom=seeded(1206+index),counts=Object.fromEntries(ids.map(id=>[id,0]));
    for(let i=0;i<10000;i++) {
      let call=0;
      counts[rollEncounter(zone,ids,()=>call++?weightsRandom():0)]++;
    }
    for(const id of ids) withinFourSigma(counts[id],row.weights[id]/100,10000,zone+' '+id);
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
  assert.equal(rollEncounter('desert',ids,()=>.35),null);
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
