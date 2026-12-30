import test from 'node:test';
import assert from 'node:assert/strict';
import { BEACON } from '../game/valley.js';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { creature, health, tickEncounters } from '../game/encounters.js';
import { playSurfacePair, use } from './finale-route.mjs';

function beacon(complete=true) {
  const g=createGame(undefined,'fox',{generatorVersion:7,size:'small',seed:0});
  Object.assign(g.h,{x:BEACON,y:g.map.ground(BEACON),grounded:true});
  g.bag=[1,1,Number(complete),1];
  for(let i=0;i<125;i++)tick(g,STEP,i===0?{press:true,use:true}:{});
  return g;
}
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const storyWorld=()=>createGame(undefined,'fox',{generatorVersion:9,size:'small',seed:0},{mode:0});
const at=(g,x)=>createGame({...snapshot(g),x,y:g.map.ground(x)});

test('Only successful beacon input awakens new encounters, leaving the tutorial and existing enemies alone',()=>{
  const before=beacon(false),after=beacon();
  assert.equal(before.lit,false);
  assert.equal(after.lit,true);
  const normal=before.slimes.find(m=>m.id==='boar');
  const strong=after.slimes.find(m=>m.id==='boar');
  assert.equal(normal.hp,health('boar'));
  assert.equal(strong.hp,Math.ceil(health('boar')*1.25));
  assert.equal(strong.home,normal.home);
  assert.equal(strong.elite,undefined);
  assert.equal(after.slimes.find(m=>m.tutorial).maxHp,30);
  before.bag[2]=1;
  for(let i=0;i<60;i++)tick(before,STEP,i===0?{press:true,use:true}:{});
  assert.equal(before.lit,true);
  assert.equal(normal.maxHp,health('boar'));
  assert.equal(reload(before).slimes.find(m=>m.id==='boar').maxHp,health('boar'));
});

test('The lit beacon and wounded variant survive repeated use and saves without another bonus or payment',()=>{
  let g=beacon();
  g.slimes.find(m=>m.id==='boar').hp=80;
  for(let i=0;i<2;i++){
    g=reload(g);
    assert.equal(g.lit,true);
    assert.equal(g.win,0);
    const boar=g.slimes.find(m=>m.id==='boar');
    assert.equal(boar.maxHp,Math.ceil(health('boar')*1.25));
    assert.equal(boar.hp,80);
    g.bag=[1,1,1,1];
    for(let n=0;n<45;n++)tick(g,STEP,n===0?{press:true,use:true}:{});
    assert.equal(g.win,0);
    assert.deepEqual(g.bag,[1,1,1,1]);
  }
});

function spawn(g,seed){
  g.slimes=[];
  g.used=true;
  Object.assign(g.encounters,{initial:1/60,remaining:0,rng:seed});
  tickEncounters(g,1/60);
  assert.equal(g.encounters.last.reason,'spawn');
  return g.slimes[0];
}

test('Awakening changes about one tenth of ordinary spawns, preserving elite rolls and ignoring optional boss victories',()=>{
  const lit=snapshot(beacon());
  const before=createGame({...lit,lit:false}),after=createGame(lit);
  const victory=createGame({...lit,bossWins:['desert','frost','crystal','depths','jungle']});
  assert.equal(victory.bossWins.size,5);
  let ordinary=0,strong=0,elite=0;
  for(let seed=0;seed<512;seed++){
    const base=spawn(before,seed),m=spawn(after,seed);
    assert.deepEqual(spawn(victory,seed),m);
    assert.equal(base.id,m.id);
    assert.equal(base.awakened,undefined);
    if(base.elite){
      assert.deepEqual(m,base);
      elite++;
    }else{
      ordinary++;
      if(m.awakened){
        strong++;
        assert.equal(m.hp,Math.ceil(base.hp*1.25));
      }else assert.deepEqual(m,base);
    }
  }
  assert.ok(elite>0);
  assert.ok(Math.abs(strong/ordinary-.1)<.025, strong+'/'+ordinary);
});

test('An old lit save preserves its HP scale and rejects pre-escalation elite and tutorial awakening flags',()=>{
  const save=snapshot(beacon());
  const boar=save.encounters.live.find(m=>m.id==='boar');
  delete boar.awakened;
  delete boar.hpScale;
  boar.hp=4;
  assert.equal(createGame(save).slimes.find(m=>m.id==='boar').maxHp,health('boar'));
  boar.awakened=true;
  boar.modifiers=['giant'];
  save.encounters.live.find(m=>m.tutorial).awakened=true;
  const loaded=createGame(save);
  assert.equal(loaded.slimes.find(m=>m.id==='boar').maxHp,2*health('boar'));
  assert.equal(loaded.slimes.find(m=>m.tutorial).maxHp,30);
  assert.ok(loaded.slimes.every(m=>!m.awakened));
});

test('One story victory is enough in any order, further victories and hero levels never stack',()=>{
  const lit={...snapshot(at(storyWorld(),-6000)),lit:true};
  const first=createGame({...lit,bossWins:['valley']});
  const others=[['mushroom'],['sky'],['sky','sky'],['mushroom','sky','valley']]
    .map(bossWins=>reload(createGame({...lit,bossWins})));
  others.at(-1).progression.xp=2900;
  let combined=0;
  for(let seed=0;seed<128;seed++){
    const expected=spawn(first,seed);
    if(expected.elite && expected.awakened)combined++;
    for(const world of others)assert.deepEqual(spawn(world,seed),expected);
  }
  assert.ok(combined>0);
});

test('Winning a story fight before the beacon leaves spawns at baseline until the actual lighting',()=>{
  const g=storyWorld();
  const site=g.miniSites.find(m=>m.biome==='valley');
  const gate=g.gates.find(m=>m.biome==='valley');
  const early=at(playSurfacePair(g,site,gate),BEACON);
  const before=at(storyWorld(),BEACON);
  assert.equal(early.lit,false);
  assert.deepEqual([...early.bossWins],['valley']);
  for(let seed=0;seed<256;seed++)assert.deepEqual(spawn(early,seed),spawn(before,seed));
  const survivor=early.slimes[0],maxHp=survivor.maxHp;

  early.bag=[1,1,1,1];
  use(early,'beacon');
  assert.equal(early.lit,true);
  assert.ok(early.slimes.includes(survivor));
  assert.equal(survivor.maxHp,maxHp);
  assert.equal(survivor.awakened,undefined);

  const baseline=snapshot(early);
  // Remove the matching altar receipt along with the win. Keep mini rewards.
  if(baseline.victoryLoot)delete baseline.victoryLoot['boss-valley'];
  const awakened=createGame({...baseline,bossWins:[]});
  let newElites=0,combined=0;
  for(let seed=0;seed<512;seed++){
    const old=spawn(awakened,seed),current=spawn(early,seed);
    if(current.elite && !old.elite)newElites++;
    if(current.elite && current.awakened)combined++;
  }
  assert.ok(newElites>0 && combined>0);
});

test('Real frost encounters add awakened elites and restore a wounded pair with its elite HP bonus',t=>{
  const lit={...snapshot(at(storyWorld(),-6000)),lit:true};
  const awakened=createGame(lit),escalated=createGame({...lit,bossWins:['mushroom']});
  let totalElite=0,strongElite=0,strongOrdinary=0,pairs=0,awakenedElites=0;
  let wounded;
  const samples=4096;
  for(let seed=0;seed<samples;seed++){
    const old=spawn(awakened,seed),m=spawn(escalated,seed);
    assert.deepEqual([m.id,m.x,m.y],[old.id,old.x,old.y]);
    assert.equal(escalated.encounters.rng,awakened.encounters.rng);
    assert.equal(m.zone,'frost');
    if(old.elite){
      assert.deepEqual(m.modifiers,old.modifiers);
      awakenedElites++;
    }
    const mods=m.modifiers??[];
    const baseHp=creature(m.id,m.x,m.y,m.zone,escalated).maxHp;
    const eliteHp=Math.round(baseHp*(mods.includes('giant')?2:1)*(mods.includes('leader')?1.25:1));
    assert.equal(m.maxHp,m.awakened?Math.ceil(eliteHp*1.25):eliteHp);
    assert.equal(m.hp,m.maxHp);
    if(m.elite){
      totalElite++;
      if(m.awakened)strongElite++;
      if(mods.length===2)pairs++;
      if(!wounded && m.awakened && mods.length===2 && eliteHp>baseHp){
        wounded={...m,hp:m.maxHp-1};
        assert.ok(wounded.hp>eliteHp);
      }
    }else if(m.awakened)strongOrdinary++;
  }
  t.diagnostic(`Frost ${samples} spawns: ${awakenedElites} baseline elites, ${totalElite} escalated elites, ${pairs} pairs, ${strongElite} awakened elites, ${strongOrdinary} awakened ordinary mobs`);
  assert.ok(Math.abs(awakenedElites/samples-.15)<.018);
  assert.ok(Math.abs(totalElite/samples-.225)<.018);
  assert.ok(Math.abs(pairs/totalElite-.25)<.035);
  assert.ok(Math.abs(strongElite/totalElite-.1)<.025);
  assert.ok(Math.abs(strongOrdinary/(samples-totalElite)-.1)<.02);
  assert.ok(wounded);

  escalated.slimes=[wounded];
  let restored=escalated;
  for(let i=0;i<2;i++){
    restored=reload(restored);
    assert.deepEqual([...restored.bossWins],['mushroom']);
    assert.equal(restored.slimes.length,1);
    const [m]=restored.slimes;
    assert.ok(m.awakened && m.elite);
    assert.deepEqual(m.modifiers,wounded.modifiers);
    assert.equal(m.maxHp,wounded.maxHp);
    assert.equal(m.hp,wounded.hp);
  }
});
