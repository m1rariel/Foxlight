import test from 'node:test';
import assert from 'node:assert/strict';
import { applyElite, rollElite, eliteDamage, eliteIncoming, eliteSize } from '../game/elite.js';
import { drawEliteCreature } from '../game/elite-art.js';
import { creature, tickEncounters } from '../game/encounters.js';
import { rates } from '../game/encounter-rates.js';
import { mobStats, tickMob } from '../game/mob-ai.js';
import { poiseLimit } from '../game/poise.js';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { Screen } from '../game/art.js';
import { shoot } from '../game/jungle-shots.js';
import { rollBall, tickBalls } from '../game/desert-ball.js';

test('every species uses its biome probability, unique pairs only on frost, separate mimic chance',()=>{
  const expected={valley:.02,jungle:.05,mushroom:.08,desert:.12,frost:.15,crystal:0,depths:0,sky:0};
  let seed=0;
  for(const [zone,{weights}] of Object.entries(rates))for(const id of Object.keys(weights)) {
    let count=0,pairs=0;
    const names=new Set();
    for(let n=0;n<50000;n++) {
      const mods=rollElite({zone,id},++seed);
      if(!mods.length)continue;
      count++;
      if(mods.length===2){assert.notEqual(mods[0],mods[1]);pairs++;}
      for(const mod of mods)names.add(mod);
    }
    if(expected[zone]===0) {
      assert.equal(count,0,id+' must not roll elite modifiers');
      continue;
    }
    assert.equal(names.size,6);
    assert.ok(Math.abs(count/50000-(id==='mimic'?.10:expected[zone]))<.006,id+' '+count);
    if(zone==='frost')assert.ok(Math.abs(pairs/count-.25)<.022);
    else assert.equal(pairs,0);
  }
  assert.deepEqual(rollElite({zone:'valley',id:'slime',tutorial:true},1),[]);
  const mimic={zone:'desert',id:'mimic'};
  assert.equal(rollElite(mimic,42,.09999).length,1);
  assert.equal(rollElite(mimic,42,.10).length,0);
});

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
  assert.equal(m.maxHp,8);assert.equal(eliteSize(m),1.5);
  assert.equal(eliteDamage(g,m),1.3);
  m.hp=4;
  assert.equal(eliteDamage(g,m),1.3*1.3);
  const a=scene(['giant','leader']).m,b=scene(['leader']).m;
  assert.equal(a.maxHp,10);assert.equal(b.hp,5);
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
  const old=createGame(save).slimes[0];
  assert.deepEqual(old.modifiers,['raging']);
  assert.ok(!old.awake && old.maxHp===15 && old.hp===15);
  Object.assign(save.encounters.live[0],{modifiers:['giant','agile'],hp:30});
  const giant=createGame(save).slimes[0];
  assert.deepEqual(giant.modifiers,['giant']);
  assert.ok(!giant.awake && giant.maxHp===30 && giant.hp===30);
});

test('real encounter selection rolls elites without affecting the protected tutorial slime',()=>{
  const g=createGame(undefined,'fox',{generatorVersion:7,size:'small',seed:42});
  g.used=true;const tutorial=g.slimes[0];
  for(let i=0;i<500;i++) {
    g.slimes=[tutorial];g.encounters.initial=STEP;g.encounters.remaining=0;
    tickEncounters(g,1/60);
    if(g.slimes[1]?.elite)break;
  }
  assert.ok(tutorial.tutorial && !tutorial.elite);
  assert.equal(g.slimes[1]?.modifiers?.length,1);
});

test('world applies size, ferocity, armoured sword reduction and launch power to actual HP',()=>{
  for(const [mods,gap,hp] of [[[],20,100],[['giant'],20,87],[['ferocious'],8,87]]) {
    const {g,m}=scene(mods,gap);
    m.hp=m.maxHp/2;
    tick(g,STEP);
    assert.equal(g.h.hp,hp);
  }
  for(const mods of [[],['armored']]) {
    const {g,m}=scene(mods,32);
    for(let i=0;i<30;i++)tick(g,STEP,{attack:true});
    assert.equal(m.hp,mods.length?4:3);
    if(mods.length)assert.equal(m.eliteRemainder,65);
  }
  const {g,m}=scene(['giant'],120);
  shoot(g,m,'bubble',g.h.x,g.h.y-14);
  g.slimes=[];
  for(let i=0;i<240 && g.h.hp===100;i++)tick(g,STEP);
  assert.equal(g.h.hp,74);
});

test('all six elites can be defeated with ordinary movement and sword input',()=>{
  for(const mod of ['raging','armored','giant','agile','ferocious','leader']) {
    const {g,m}=scene([mod],32);
    for(let i=0;i<1200 && m.hp && g.h.hp;i++) {
      tick(g,STEP,{attack:true,left:g.h.x>m.x+32,right:g.h.x<m.x-32});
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
