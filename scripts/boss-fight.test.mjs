import { prepare, counter } from './arena-tactics.mjs';
import test from 'node:test';
import {hasStoryVictory} from '../game/finale.js';
import assert from 'node:assert/strict';
import {createGame,STEP,tick,snapshot,promptFor} from '../game/world.js';
import {bossNames} from '../game/gates.js';
import {attackFrame,bossPosition,altar,arenaFloor,period,warning,danger,lavaY} from '../game/boss-fight.js';
import {renderer} from '../game/render.js';
import {sample} from '../game/audio.js';
import {arenaTracks} from '../game/boss-score.js';
import {addStock} from '../game/inventory.js';
import {editPack} from '../game/pack-controls.js';
const draw=renderer();
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const use=g=>tick(g,STEP,{press:true,use:true});
function run(g,n,input={}){
  for(let i=0;i<n;i++)tick(g,STEP,input);
}
function move(g,x,jump=false){
  const s=g.expedition;
  for(let i=0;i<600 && Math.abs(s.x-x)>1.3;i++)
    tick(g,STEP,{right:s.x<x,left:s.x>x,jump:jump&&s.grounded});
  assert.ok(Math.abs(s.x-x)<2,'stuck at '+s.x+' heading toward '+x);
}
import {session} from '../game/session.js';
import {applyCondition} from '../game/conditions.js';
function scene(id,species='fox',rules,prepared=false){
  const g=createGame(undefined,species,{size:'small',seed:42,generatorVersion:9},rules);
  if(prepared)prepare(g);
  const p=g.gates.find(p=>p.biome===id);
  Object.assign(g.h,{x:p.x,y:p.y,grounded:true});
  assert.equal(g.gates.filter(v=>v.color==='red').length,8);
  assert.match(promptFor(g).label,/мини-босса/);
  use(g);assert.ok(!g.expedition);
  g.miniWins.add(id);
  use(g);
  move(g,-96);
  assert.ok(!g.expedition.boss);
  use(g);
  assert.ok(g.expedition.boss.intro>1);
  draw(g,{mode:'play'},512,288);
  run(g,170);
  return g;
}
function approachBoss(g) {
  const id=g.expedition.portal.biome;
  if(id==='jungle') {
    move(g,-10);
    for(let i=0;i<100 && g.expedition.boss.plant;i++)tick(g,STEP,counter(g));
    assert.equal(g.expedition.boss.plant,false);
  }
  if(id==='depths'){
    move(g,-32);move(g,24,true);run(g,100);
    move(g,106,true);run(g,100);
    assert.equal(g.expedition.y,-56);
  }else move(g,106);
}
function finishBoss(g) {
  for(let i=0;i<6000 && g.expedition?.boss && g.h.hp>0;i++)tick(g,STEP,counter(g));
  assert.equal(g.expedition?.boss,null);
  assert.ok(g.h.hp>0);
}
for(const id of Object.keys(bossNames))test(id+' ordinary and enhanced victories, reload and no duplicate reward',()=>{
  let g=scene(id,'fox',undefined,true);
  const story=['valley','mushroom','sky'].includes(id);
  assert.equal(hasStoryVictory(g),false);
  const p=g.expedition.portal,clock=g.clock,baseHp=g.expedition.boss.maxHp;
  approachBoss(g);
  for(let i=0;i<4000 && g.expedition.boss.phase===1;i++)tick(g,STEP,counter(g));
  assert.equal(g.expedition.boss.phase,2);
  draw(g,{mode:'play'},512,288);
  g=reload(g);
  assert.equal(g.expedition.portal.biome,id);
  assert.equal(g.expedition.boss.phase,2);
  finishBoss(g);
  assert.ok(g.bossWins.has(id));
  assert.equal(hasStoryVictory(g),story);
  assert.equal(g.coins,30);
  assert.equal(snapshot(g).bossRematchWins,undefined);
  // This is also the save format of ordinary victories from earlier versions.
  g=createGame({...snapshot(g),hp:100});
  assert.deepEqual([...g.bossRematchWins],[]);
  move(g,altar);run(g,100);
  assert.match(promptFor(g).label,/Вызвать усиленного босса/);
  const arena=g.expedition;
  use(g);
  assert.equal(g.expedition,arena);
  assert.deepEqual(g.expedition.portal,p);
  assert.ok(arena.boss.enhanced);
  assert.equal(arena.boss.hp,Math.round(baseHp*1.25));
  assert.ok(period(arena.boss)<period({...arena.boss,enhanced:false}));
  assert.equal(g.coins,30);
  run(g,170);
  approachBoss(g);
  for(let i=0;i<500 && arena.boss.hp===arena.boss.maxHp;i++)tick(g,STEP,counter(g));
  const wounded=arena.boss;
  assert.ok(wounded.hp>baseHp && wounded.hp<wounded.maxHp);
  g=reload(g);
  assert.equal(g.expedition.boss.hp,wounded.hp);
  assert.equal(g.expedition.boss.maxHp,wounded.maxHp);
  assert.equal(g.expedition.boss.time,wounded.time);
  assert.ok(g.expedition.boss.enhanced);
  finishBoss(g);
  assert.equal(g.coins,90);
  g=reload(g);
  assert.deepEqual([...g.bossRematchWins],[id]);
  assert.deepEqual([...g.bossWins],[id]);
  assert.equal(hasStoryVictory(g),story);
  assert.equal(g.coins,90);
  move(g,-176,id==='depths');
  while(!g.expedition.grounded)tick(g,STEP);
  use(g);
  assert.ok(!g.expedition);
  assert.equal(g.h.x,p.x);assert.equal(g.h.y,p.y);
  assert.equal(g.clock,clock);
  assert.equal(g.coins,90);
});

test('enhanced fights use the displayed normal HP of all four difficulty presets',()=>{
  for(const [mode,normalHp,enhancedHp] of [[0,240,300],[1,320,400],[2,480,600],[3,576,720]]) {
    const normal=scene('valley','fox',{mode});
    assert.equal(normal.expedition.boss.maxHp,normalHp);
    const previous=snapshot(normal);
    const cleared=createGame({...previous,coins:30,bossWins:['valley'],bossRematchWins:['sky','unknown']});
    assert.equal(cleared.expedition.boss,undefined,'a stale ordinary fight cannot return after a victory');
    assert.equal(cleared.bossRematchWins.size,0);
    use(cleared);
    assert.equal(cleared.expedition.boss.maxHp,enhancedHp);
    const inProgress=snapshot(cleared);
    assert.equal(inProgress.greenPortal.inside.boss.enhanced,true);
    assert.equal(createGame(inProgress).expedition.boss.maxHp,enhancedHp);
    assert.equal(createGame({...inProgress,bossWins:[]}).expedition.boss,undefined);
  }
});

test('in both phases only the pause before the attack warning is 20% shorter',()=>{
  const normal=scene('desert');
  const rematch=createGame({...snapshot(normal),bossWins:['desert']});
  use(rematch);
  const timings=(g,phase)=>{
    const m=g.expedition.boss;
    Object.assign(m,{phase,intro:0,time:0});
    let start,impact,last,end;
    for(let i=1;i<=400;i++){
      tick(g,STEP);
      if(start===undefined && warning(m))start=i*STEP;
      if(impact===undefined && danger(m))impact=i*STEP;
      if(m.time<last){end=i*STEP;break;}
      last=m.time;
    }
    return [start,impact-start,end-impact];
  };
  function close(actual,expected){assert.ok(Math.abs(actual-expected)<=STEP+1e-8,actual+' vs '+expected);}
  for(const [phase,pause] of [[1,.75],[2,.375]]){
    const baseline=timings(normal,phase),enhanced=timings(rematch,phase);
    close(baseline[0],pause);close(enhanced[0],.8*pause);
    for(const [,tell,active] of [baseline,enhanced]){
      close(tell,.5);
      close(active,.3);
    }
  }
});

for(const ring of [false,true])test(`in-place victory saves coins and portrait once${ring?' with the Greed Ring':''}`,()=>{
  const g=scene('desert');
  const equip=(item,slot)=>{
    const app={};
    editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
    assert.ok(editPack(g,app,'wear:'+slot));
  };
  addStock(g,'bow',1);addStock(g,'arrow',12);
  equip('sword','mainHand');equip('bow','offHand');
  if(ring){addStock(g,'greedRing',1);equip('greedRing','ring1');}
  g.expedition.boss.hp=1;
  const key='foxlight.world.v2';
  const files=new Map([[key,JSON.stringify(snapshot(g))],['foxlight.active',key]]);
  const read=()=>JSON.parse(files.get(key)),writes=[];
  const connect=()=>{
    const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem(k,v){
      files.set(k,v);
      if(k===key)writes.push(JSON.parse(v));
    }},sound:{enable(){},play(){}}});
    let now=0;
    const frame=()=>play.frame(now+=50,512,288);
    frame();
    return {play,frame};
  };
  function fire({play,frame}){
    play.point(386,192);
    play.keyDown('KeyZ');
    frame();
    play.release('KeyZ');
    for(let i=0;i<32;i++)frame();
  }
  let client=connect();
  client.play.keyDown('KeyE');
  client.frame();
  fire(client);
  const ordinary=ring?36:30;
  const rewarded=ordinary+(ring?72:60);
  assert.equal(read().coins,ordinary);
  assert.deepEqual(read().bossWins,['desert']);
  assert.equal(read().bossRematchWins,undefined);
  assert.equal(read().greenPortal.inside.boss,undefined);
  client.play.release('KeyE');
  client.play.keyDown('KeyE');
  client.frame();
  assert.ok(read().greenPortal.inside.boss.enhanced);

  function loadFinalHit() {
    const checkpoint=read();
    Object.assign(checkpoint.greenPortal.inside.boss,{hp:1,intro:0});
    files.set(key,JSON.stringify(checkpoint));
    return connect();
  }
  fire(loadFinalHit());
  assert.equal(read().coins,rewarded);
  assert.deepEqual(read().bossRematchWins,['desert']);
  assert.equal(read().greenPortal.inside.boss,undefined);
  for(const save of writes.filter(save=>save.coins>=rewarded))assert.deepEqual(save.bossRematchWins,['desert']);
  for(const save of writes.filter(save=>save.bossRematchWins?.length))assert.equal(save.coins,rewarded);

  client=connect();
  for(let i=0;i<45;i++)client.frame();
  assert.equal(read().coins,rewarded);
  assert.deepEqual(read().bossRematchWins,['desert']);
  client.play.keyDown('KeyE');
  client.frame();
  assert.ok(read().greenPortal.inside.boss.enhanced);
  fire(loadFinalHit());
  assert.equal(read().coins,rewarded);
  assert.deepEqual(read().bossRematchWins,['desert']);
  assert.equal(read().greenPortal.inside.boss,undefined);
});
test('root wall blocks walking and allows jumping over it',()=>{
  const g=scene('valley'),s=g.expedition;
  s.boss.phase=2;
  run(g,150,{right:true});
  assert.ok(s.x<27);
  move(g,96,true);
  assert.ok(s.x>61);
});
test('a copy disappears without damaging or defeating the real mother',()=>{
  const g=scene('mushroom'),s=g.expedition;
  Object.assign(s.boss,{phase:2,mask:3,hp:8});
  move(g,-54);run(g,30,{attack:true});
  assert.equal(s.boss.mask,2);assert.equal(s.boss.hp,8);
  assert.equal(g.coins,0);
});
test('storm warning locks before damage and clears again',()=>{
  const g=scene('desert'),s=g.expedition;
  run(g,93);
  assert.ok(warning(s.boss) && !danger(s.boss));
  const x=s.boss.target;
  move(g,2);
  assert.equal(s.boss.target,x);
  run(g,15);
  assert.equal(g.h.hp,100);
  assert.ok(!warning(s.boss));
  move(g,x);
  assert.equal(g.h.hp,100);
  run(g,160);
  assert.ok(g.h.hp<100);
});
test('cut the healing vine and verify the next pulse has no effect',()=>{
  const g=scene('jungle'),s=g.expedition;
  s.boss.hp=12;run(g,245);assert.equal(s.boss.hp,22);
  move(g,-10);run(g,30,{slash:true});
  assert.ok(!s.boss.plant);
  run(g,300);assert.equal(s.boss.hp,22);
});
test('lava rises past lower ledges and does not damage the upper ledge',()=>{
  const g=scene('depths'),s=g.expedition;
  const initial=lavaY(s.boss);
  s.boss.phase=2;s.boss.change=0;
  run(g,210);
  assert.ok(lavaY(s.boss)<initial && g.h.hp<100);
  assert.ok(arenaFloor('depths',120,2)<lavaY(s.boss));
});
test('eclipse lowers local gravity and exiting does not advance the world clock',()=>{
  // Compare identical gear under both gravity settings while the boss attacks.
  const g=scene('sky','fox',undefined,true),s=g.expedition,clock=g.clock;
  tick(g,STEP,{jump:true});run(g,42);const low=s.y;
  run(g,80);s.boss.phase=2;
  tick(g,STEP,{jump:true});run(g,42);
  assert.ok(s.y<low);run(g,180);move(g,-176);
  for(let i=0;i<110 && s.y<0;i++)tick(g,STEP,{down:true});
  assert.equal(s.y,0);use(g);
  assert.equal(g.clock,clock);assert.ok(!g.expedition);
});
test('all original phase loops have different sounding samples',()=>{
  const signatures=new Set();
  for(const id of arenaTracks){
    const wave=sample(id);
    assert.ok(wave.length>=4*44100);
    assert.ok(wave.every(Number.isFinite));
    assert.ok(wave.some(x=>Math.abs(x)>.06));
    signatures.add([wave.length,wave[999],wave[70000]].join('/'));
  }
  assert.equal(signatures.size,arenaTracks.length);
});
test('arena R calls the pack through session, wolves can finish a fight',()=>{
  const g=scene('sky','wolf');
  move(g,106);
  const key='foxlight.world.v2',files=new Map([[key,JSON.stringify(snapshot(g))],['foxlight.active',key]]);
  const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{enable(){},play(){}}});
  play.frame(1,512,288);play.keyDown('KeyR');play.frame(41,512,288);play.release('KeyR');play.save();
  const loaded=createGame(JSON.parse(files.get(key)));
  assert.equal(loaded.wolves.ghosts.length,2);
  loaded.expedition.boss.hp=1;
  run(loaded,60);
  assert.equal(loaded.coins,30);
  assert.equal(loaded.wolves.companion.xp,1);
});
test('arena sword attacks use rage, combos, charge and stamina',()=>{
  const g=scene('desert','wolf'),h=g.h;
  move(g,106);
  g.wolves.rage.value=10;
  const indices=[];
  for(let i=0;i<180 && indices.length<4;i++){
    const a=h.action;
    tick(g,STEP,{slash:true});
    if(h.action && !a){indices.push(h.action.index);assert.ok(h.action.t>STEP);}
  }
  assert.deepEqual(indices,[1,2,3,1]);
  run(g,60);run(g,90,{charge:true});tick(g,STEP);
  assert.ok(h.action.heavy);assert.equal(h.stamina,3);
  run(g,100);tick(g,STEP,{dash:true});
  assert.ok(h.dash>0);
});
test('arena vulnerability expires and a frontal area hit can be blocked but never parried',()=>{
  const g=scene('desert'),s=g.expedition;
  applyCondition(g.h,'vulnerable');
  run(g,361);
  assert.equal(g.h.conditions,null);
  assert.equal(g.h.hp,28);
  Object.assign(s.boss,{time:1.25,inv:0,target:s.x,hit:false});
  tick(g,STEP,{guard:true});
  assert.equal(g.h.hp,19);
  assert.equal(g.h.stamina,3);
  assert.equal(g.h.parryFlash,0);
});
test('boss damage interrupts G until released without spending stamina',()=>{
  const g=scene('desert'),h=g.h;
  run(g,100,{charge:true});
  assert.equal(h.charge,.7);
  Object.assign(g.expedition.boss,{time:1.25,target:g.expedition.x,hit:false});
  run(g,75,{charge:true});
  assert.equal(h.hp,70);
  assert.equal(h.charge,0);
  tick(g,STEP);
  assert.ok(!h.action);
  assert.equal(h.stamina,5);
  run(g,90,{charge:true});
  tick(g,STEP);
  assert.ok(h.action.heavy);
});
test('old unlabelled red gate and expedition still point to depths',()=>{
  const g=scene('depths'),save=JSON.parse(JSON.stringify(snapshot(g)));
  save.gates=save.gates.filter(p=>p.color!=='red'||p.biome==='depths');
  delete save.gates.find(p=>p.color==='red').biome;
  save.greenPortal.inside={id:'red',x:-176,y:0,vy:0};
  const loaded=createGame(save);
  assert.equal(loaded.expedition.portal.biome,'depths');
  assert.equal(loaded.gates.filter(p=>p.color==='red').length,1);
  use(loaded);
  assert.equal(loaded.expedition,null);
});
test('session changes the music after the phase switch and restores it on victory',()=>{
  const g=scene('sky','fox',undefined,true);
  move(g,106);
  g.expedition.boss.hp=721;
  const key='foxlight.world.v2',files=new Map([[key,JSON.stringify(snapshot(g))],['foxlight.active',key]]);
  const tracks=[];
  const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},
    sound:{enable(){},play(id){if(id.startsWith('boss_')||id==='music')tracks.push(id);}}});
  play.frame(1,512,288);
  play.keyDown('KeyX');
  for(let i=1;i<=600 && !tracks.includes('music');i++){
    play.frame(1+50*i,512,288);
    play.save();
    const room=JSON.parse(files.get(key)).greenPortal.inside;
    if(!room.boss)break;
    const input=counter({expedition:{...room,portal:{biome:'sky'}},h:{face:room.x<130?1:-1}});
    for(const [code,pressed] of [['KeyA',input.left],['KeyD',input.right],['Space',input.jump]])
      if(pressed)play.keyDown(code);else play.release(code);
  }
  assert.deepEqual(tracks,['boss_sky_1','boss_sky_2','music']);
  assert.equal(JSON.parse(files.get(key)).coins,30);
});

test('#530 · warning, first damage and attack reset land on their exact steps after reload',()=>{
  const base=scene('desert');
  const rematch=createGame({...snapshot(base),bossWins:['desert']});
  use(rematch);
  for(const [initial,phase,pause] of [[base,1,90],[base,2,45],[rematch,1,72],[rematch,2,36]]){
    let g=reload(initial);
    const m=g.expedition.boss;
    Object.assign(m,{phase,hp:phase===1?m.maxHp:5,intro:0,time:0});
    for(let i=0;i<2;i++){
      const hp=g.h.hp;
      run(g,pause-1);
      assert.equal(warning(g.expedition.boss),false);
      g=reload(g);
      tick(g,STEP);
      assert.ok(warning(g.expedition.boss));
      run(g,59);
      assert.equal(danger(g.expedition.boss),false);
      assert.equal(g.h.hp,hp);
      g=reload(g);
      tick(g,STEP);
      assert.ok(danger(g.expedition.boss));
      assert.ok(g.h.hp<hp);
      run(g,35);
      assert.ok(danger(g.expedition.boss));
      tick(g,STEP);
      assert.equal(g.expedition.boss.time,0);
    }
  }
});

test('#530 · healing vine restores one point on step 240',()=>{
  const g=scene('jungle'),m=g.expedition.boss;
  m.hp--;m.heal=0;
  run(g,239);
  assert.equal(m.hp,m.maxHp-1);
  tick(g,STEP);
  assert.equal(m.hp,m.maxHp);
  assert.equal(m.heal,0);
});

test('#562 · portal save preserves attack name, movement and contact through a full rotation',()=>{
  for(const id of Object.keys(bossNames)){
    const g=scene(id,'fox',undefined,true);
    approachBoss(g);
    const m=g.expedition.boss;
    const names=new Set(),first=m.pattern;
    for(let i=0;i<8;i++){
      // The King suspends his ordinary tell during a 1.6 s burrow.
      const limit=id==='desert'?490:200;
      for(let j=0;j<limit && !danger(m);j++)tick(g,STEP,counterWithoutStrike(g));
      assert.ok(danger(m),id);
      const frame=attackFrame(m);
      names.add(frame.name);
      const loaded=reload(g).expedition.boss;
      assert.deepEqual(attackFrame(loaded),frame);
      assert.equal(bossPosition(loaded),bossPosition(m));
      assert.equal(loaded.hit,m.hit);
      for(let j=0;j<40 && danger(m);j++)tick(g,STEP,counterWithoutStrike(g));
      assert.ok(!danger(m),id);
    }
    assert.equal(names.size,8,id);
    assert.equal(m.pattern,first,id);
  }
  function counterWithoutStrike(g) {
    const {boss:m}=g.expedition;
    if(m.arena==='depths'){
      const {x,grounded}=g.expedition;
      const left=period(m)-m.time;
      return {right:x<128,left:x>131,jump:grounded && left<.54 && left>.3,guard:danger(m)};
    }
    return {...counter(g),slash:false};
  }
});
