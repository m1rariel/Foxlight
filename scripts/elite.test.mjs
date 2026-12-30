import {addStock} from '../game/inventory.js';
import {editPack} from '../game/pack-controls.js';
import {series} from '../game/series.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyElite, rollElite, eliteDamage, eliteIncoming, eliteSize } from '../game/elite.js';
import { drawEliteCreature } from '../game/elite-art.js';
import { creature, health, tickEncounters } from '../game/encounters.js';
import { rates } from '../game/encounter-rates.js';
import { mobStats, tickMob } from '../game/mob-ai.js';
import { poiseLimit } from '../game/poise.js';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { Screen } from '../game/art.js';
import { shoot } from '../game/jungle-shots.js';
import { rollBall, tickBalls } from '../game/desert-ball.js';

for(const escalation of [false,true])test(`each species has the ${escalation?'escalated':'baseline'} elite rate, with unique pairs only on frost`,()=>{
  const expected=escalation
    ?{valley:.03,jungle:.075,mushroom:.12,desert:.18,frost:.225}
    :{valley:.02,jungle:.05,mushroom:.08,desert:.12,frost:.15};
  let seed=0;
  for(const zone of Object.keys(expected))for(const id of Object.keys(rates[zone].weights)) {
    let count=0,pairs=0;
    const names=new Set();
    for(let n=0;n<50000;n++) {
      const mods=rollElite({zone,id},++seed,undefined,escalation);
      if(!mods.length)continue;
      count++;
      if(mods.length===2){assert.notEqual(mods[0],mods[1]);pairs++;}
      for(const mod of mods)names.add(mod);
    }
    assert.equal(names.size,6);
    assert.ok(Math.abs(count/50000-(id==='mimic'?.10:expected[zone]))<.006,id+' '+count);
    if(zone==='frost')assert.ok(Math.abs(pairs/count-.25)<.022);
    else assert.equal(pairs,0);
  }
  assert.deepEqual(rollElite({zone:'valley',id:'slime',tutorial:true},1,undefined,escalation),[]);
  const mimic={zone:'desert',id:'mimic'};
  assert.equal(rollElite(mimic,42,.09999,escalation).length,1);
  assert.equal(rollElite(mimic,42,.10,escalation).length,0);
});

function stageEquipment(g,weapon,metal) {
  const items={mainHand:weapon,...Object.fromEntries(Object.entries(series)
    .filter(([,part])=>part.metal===metal && ['head','body','gloves','legs','feet','cloak'].includes(part.kind))
    .map(([item,part])=>[part.kind,item]))};
  for(const [slot,item] of Object.entries(items)) {
    assert.equal(addStock(g,item,1),1);
    const app={};
    editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
    assert.ok(editPack(g,app,'wear:'+slot));
  }
}

function scene(mods=[],gap=140) {
  const g=createGame();
  g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
  const m=creature('leopard',620,208,'frost');applyElite(m,mods);
  g.slimes=[m];Object.assign(g.h,{x:620+gap,y:208,face:-1,grounded:true});
  const advance=()=>{g.t+=STEP;tickMob(g,m,STEP);};
  return {g,m,advance};
}

test('raging and agile multiply actual pursuit speed, raging shortens the tell, agile retreats on a sword cue',()=>{
  for(const [mods,speed,frames] of [[[],1,72],[['agile'],1.25,72],[['raging'],1.3,60],[['raging','agile'],1.625,60]]) {
    const {m,advance}=scene(mods);
    advance();
    assert.ok(Math.abs(m.x-620-1.26*speed)<1e-8);
    for(let i=0;i<120 && !m.warning;i++)advance();
    assert.ok(m.warning);
    let n=0;
    while(m.warning && n<100){advance();n++;}
    assert.equal(n,frames);
    assert.ok(m.attacking);
  }
  for(const mods of [[],['agile']]) {
    const {m,g,advance}=scene(mods,32);
    g.h.action={tool:0,face:-1,t:0};
    for(let i=0;i<12;i++)advance();
    if(mods.length)assert.ok(m.x<605 && m.dodgeReady>g.t);
    else assert.ok(m.warning);
  }
});

test('armored carries fractional damage and gains half again as much elite poise',()=>{
  const {m}=scene(['armored']);
  assert.equal(poiseLimit(m,mobStats.leopard),10.5);
  assert.equal(poiseLimit(scene(['agile']).m,mobStats.leopard),7);
  assert.equal(Array.from({length:20},()=>eliteIncoming(m,1)).reduce((a,b)=>a+b),13);
});

test('giant and leader health multiply, nearby leaders never stack, ferocity tracks lost health',()=>{
  const {g,m}=scene(['giant','ferocious']);
  assert.equal(m.maxHp,health('leopard')*2);assert.equal(eliteSize(m),1.5);
  assert.equal(eliteDamage(g,m),1.3);
  m.hp=m.maxHp/2;
  assert.equal(eliteDamage(g,m),1.3*1.3);
  const a=scene(['giant','leader']).m,b=scene(['leader']).m;
  assert.equal(a.maxHp,Math.round(health('leopard')*2.5));assert.equal(b.hp,Math.round(health('leopard')*1.25));
  a.x=b.x=m.x+128;g.slimes.push(a,b);
  assert.equal(eliteDamage(g,m),1.3*1.3*1.15);
  a.hp=0;b.x++;
  assert.equal(eliteDamage(g,m),1.3*1.3);
});

test('shot, ball and shards keep launch damage after the leader dies',()=>{
  const {g,m}=scene(['leader']);
  const ally=creature('scarab',640,208,'desert');
  shoot(g,ally,'rock',730,208);
  const ball=rollBall(g,ally,1,false);
  m.hp=0;
  g.map.baseAt=(x,y)=>x>=688 || y>=208?'stone':null;
  tickBalls(g,.6,()=>assert.fail('wall must block ball'));
  assert.equal(ball.eliteDamage,1.15);
  assert.equal(g.enemyShots.length,4);
  assert.ok(g.enemyShots.every(p=>p.eliteDamage===1.15));
});

test('old saves, oversized HP, pairs and armour remainder survive reload, tutorial ignores injected modifiers',()=>{
  const g=createGame(undefined,'fox',{generatorVersion:7,size:'small',seed:42});
  const x=-6000;
  for(const mods of [[],['giant','leader'],['armored','agile']]) {
    const m=creature('leopard',x,g.map.ground(x),'frost');
    applyElite(m,mods);m.hp--;eliteIncoming(m,1);
    g.slimes=[g.slimes[0],m];
    const save=JSON.parse(JSON.stringify(snapshot(g)));
    save.encounters.live[0].modifiers=['giant'];
    const loaded=createGame(save);
    assert.ok(loaded.slimes[0].tutorial && !loaded.slimes[0].elite);
    const next=loaded.slimes[1];
    assert.deepEqual(next.modifiers??[],mods);
    assert.equal(next.hp,m.hp);assert.equal(next.maxHp,m.maxHp);
    assert.equal(next.eliteRemainder,m.eliteRemainder);
  }
});

test('legacy mimic flag retains HP and sleep, new saves enforce one modifier and preserve giant HP',()=>{
  const g=createGame(undefined,'fox',{size:'small',seed:147,generatorVersion:7});
  const m=creature('mimic',4440,g.map.ground(4440),'desert');
  m.elite=true;g.slimes=[m];
  const save=snapshot(g);
  delete save.encounters.live[0].hpScale;
  save.encounters.live[0].hp=15;
  const old=createGame(save).slimes[0];
  assert.deepEqual(old.modifiers,['raging']);
  assert.ok(!old.awake && old.maxHp===health('mimic') && old.hp===health('mimic'));
  Object.assign(save.encounters.live[0],{modifiers:['giant','agile'],hp:30});
  const giant=createGame(save).slimes[0];
  assert.deepEqual(giant.modifiers,['giant']);
  assert.ok(!giant.awake && giant.maxHp===2*health('mimic') && giant.hp===2*health('mimic'));
  Object.assign(save.encounters.live[0],{hpScale:2,hp:72});
  const current=createGame(save).slimes[0];
  assert.deepEqual(current.modifiers,['giant']);
  assert.ok(!current.awake && current.maxHp===2*health('mimic') && current.hp===2*health('mimic'));
});

test('real encounter selection rolls elites without affecting the protected tutorial slime',()=>{
  const g=createGame(undefined,'fox',{generatorVersion:7,size:'small',seed:42});
  g.lit=true;g.bossWins.add('valley');
  g.used=true;const tutorial=g.slimes[0];
  for(let i=0;i<500;i++) {
    g.slimes=[tutorial];g.encounters.initial=STEP;g.encounters.remaining=0;
    tickEncounters(g,1/60);
    if(g.slimes[1]?.elite)break;
  }
  assert.ok(tutorial.tutorial && !tutorial.elite);
  assert.equal(tutorial.awakened,undefined);
  assert.equal(tutorial.maxHp,30);
  assert.equal(g.slimes[1]?.modifiers?.length,1);
});

test('ordinary and elite Mimics keep their spawn, disguise and HP under escalation',()=>{
  function ruins(escalation) {
    const g=createGame(undefined,'fox',{size:'small',seed:147,generatorVersion:7});
    g.used=true;
    g.lit=escalation;
    if(escalation)g.bossWins.add('sky');
    Object.assign(g.h,{x:4179,y:224});
    Object.assign(g,{cam:3923,camY:80});
    return g;
  }
  const base=ruins(false),escalated=ruins(true);
  // Both encounter seeds select a Mimic and produce an awakening roll below 10%.
  for(const [seed,elite] of [[3334539213,false],[3823657552,true]]) {
    for(const g of [base,escalated]){
      g.slimes=[];
      Object.assign(g.encounters,{initial:0,remaining:0,rng:seed});
      tickEncounters(g,1/60);
      const [m]=g.slimes;
      assert.equal(m.id,'mimic');
      assert.equal(m.elite,elite);
      assert.equal(m.awake,false);
      assert.equal(m.awakened,undefined);
    }
    assert.deepEqual(escalated.slimes,base.slimes);
    const save=snapshot(escalated);
    save.encounters.live[0].awakened=true;
    const [m]=createGame({...save,bossWins:['sky']}).slimes;
    assert.equal(m.awakened,undefined);
    assert.equal(m.maxHp,escalated.slimes[0].maxHp);
  }
});

test('world applies size, ferocity, armoured sword reduction and launch power to actual HP',()=>{
  for(const [mods,gap,hp] of [[[],20,100],[['giant'],20,84],[['ferocious'],8,84]]) {
    const {g,m}=scene(mods,gap);
    m.hp=m.maxHp/2;
    tick(g,STEP);
    assert.equal(g.h.hp,hp);
  }
  for(const mods of [[],['armored']]) {
    const {g,m}=scene(mods,32);
    for(let i=0;i<30;i++)tick(g,STEP,{attack:true});
    assert.equal(m.hp,m.maxHp-(mods.length?6:10));
    if(mods.length)assert.equal(m.eliteRemainder,50);
  }
  const {g,m}=scene(['giant'],120);
  shoot(g,m,'bubble',g.h.x,g.h.y-14);
  g.slimes=[];
  for(let i=0;i<240 && g.h.hp===100;i++)tick(g,STEP);
  assert.equal(g.h.hp,82);
});

test('all six elites can be defeated with ordinary movement and sword input',()=>{
  for(const mod of ['raging','armored','giant','agile','ferocious','leader']) {
    const {g,m}=scene([mod],32);
    stageEquipment(g,'gearR051','iron');
    const distance=mod==='giant'?48:32;
    for(let i=0;i<1200 && m.hp && g.h.hp;i++) {
      tick(g,STEP,{attack:true,left:g.h.x>m.x+distance,right:g.h.x<m.x-distance});
    }
    assert.ok(g.h.hp>0 && m.respawn>0 && m.hp===0,mod);
  }
});

test('each modifier has a distinct signal, sleeping mimic suppresses all effects',()=>{
  function draw(id,mods,awake) {
    const m=creature(id,60,72,'desert');applyElite(m,mods);m.awake=awake;
    const b=new Screen(120,96);
    drawEliteCreature(b,m,{state:'idle',seconds:0},60,72,.2);
    return b.data;
  }
  const names=['raging','armored','giant','agile','ferocious','leader'];
  const samples=names.map(name=>draw('cobra',[name],true));
  for(let i=0;i<samples.length;i++)for(let j=0;j<i;j++)assert.notDeepEqual(samples[i],samples[j]);
  assert.deepEqual(draw('mimic',[],false),draw('mimic',['leader'],false));
  assert.notDeepEqual(draw('mimic',[],true),draw('mimic',['leader'],true));
});
