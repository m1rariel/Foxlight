import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,snapshot,STEP,tick} from '../game/world.js';
import {award,level} from '../game/progression.js';
import {choose} from '../game/talents.js';
import {names} from '../game/biomes.js';
import {bossNames} from '../game/gates.js';
import {creature} from '../game/encounters.js';
import {place,CELL} from '../game/grid.js';
import {drawFoxMagic} from '../game/fox-art.js';
import {foxGuard,foxStrike,foxSpeed} from '../game/fox-talents.js';
import {saveFromDefeat} from '../game/fox-magic.js';
import {swordDamage} from '../game/sword.js';
import {Screen} from '../game/art.js';

const run=(g,n,input={})=>{for(let i=0;i<n;i++)tick(g,STEP,input);};
function reload(g) {
  const world=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  world.map={...world.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
  Object.assign(world.h,{x:500,y:208,face:1,grounded:true});
  world.slimes=[];
  world.combatSeed=1;
  return world;
}
function scene(choices,lights=0) {
  const g=createGame(undefined,'fox');
  g.used=true;
  award(g,'beacon');
  for(const id of Object.keys(names)) {
    award(g,'biome',id);
    award(g,'mini',id);
  }
  for(const id of Object.keys(bossNames))award(g,'boss',id);
  for(let id=126;id<=137;id++)award(g,'room',id);
  assert.equal(level(g),30);
  for(const [rank,side] of Object.entries(choices)) {
    assert.ok(choose(g,+rank,side));
    assert.equal(choose(g,+rank,side==='a'?'b':'a'),false);
  }
  g.wisps=lights;
  const world=reload(g);
  assert.deepEqual(world.h.choices,choices);
  return world;
}
function target(g,x=540) {
  const m=creature('boar',x,208,'valley');
  m.hp=m.maxHp=300;
  m.freeze=20;
  g.slimes.push(m);
  return m;
}
function swing(g) {
  const m=target(g);
  tick(g,STEP,{press:true,slash:true});
  run(g,30);
  g.slimes=[];
  return 300-m.hp;
}
function shot(g) {
  const hp=g.h.hp;
  g.enemyShots.push({x:g.h.x+3,y:g.h.y-16,vx:-1,vy:0,gravity:0,life:.3,kind:'bubble'});
  tick(g,STEP);
  return hp-g.h.hp;
}

test('switching to fox before the first tick allows saving, drawing and dashing',()=>{
  const g=createGame(undefined,'raccoon');
  g.used=true;
  g.h.species='fox';
  assert.equal(g.foxTimers,undefined);
  assert.equal(snapshot(g).foxTimers,undefined);
  assert.equal(reload(g).h.species,'fox');
  drawFoxMagic(new Screen(224,240),g,g.h.x-112);
  tick(g,STEP,{dash:true});
  assert.equal(g.decoys.length,1);
  assert.deepEqual(g.foxTimers,{attack:0,guard:0,spirit:0});
});

test('each fox action can run first without timer state',()=>{
  for(const side of ['a','b']) {
    const g=scene({10:side,30:side},1);
    delete g.foxTimers;
    assert.equal(foxSpeed(g),1);
    if(side==='a')assert.equal(foxStrike(g,target(g),{power:10},swordDamage),20);
    else assert.equal(foxGuard(g,15),5);
    assert.equal(g.foxTimers[side==='a'?'attack':'guard'],side==='a'?2:3);
    delete g.foxTimers;
    tick(g,STEP,{ultimate:true});
    assert.equal(g.foxTimers.spirit,8-STEP);
    delete g.foxTimers;
    g.h.hp=0;
    assert.equal(saveFromDefeat(g),false);
  }
});

test('10a: one extra point per two seconds, never spent, including after reload',()=>{
  assert.equal(swing(scene({10:'a'})),10);
  const g=scene({10:'a'},5);
  assert.equal(swing(g),20);
  assert.equal(g.wisps,5);
  const again=reload(g);
  assert.equal(swing(again),10);
  run(again,215);
  assert.equal(again.foxTimers.attack,0);
  assert.equal(swing(again),20);
  assert.equal(again.wisps,5);
});
test('10a: one wisp per group, no wisp or spirit multiplier on a charged strike',()=>{
  const g=scene({10:'a'},3);
  const first=target(g,526),second=target(g,550);
  tick(g,STEP,{press:true,slash:true});
  run(g,30);
  assert.deepEqual([first.hp,second.hp],[280,290]);
  assert.equal(g.wisps,3);
  const heavy=scene({10:'a',30:'a'},3);
  const m=target(heavy);
  tick(heavy,STEP,{ultimate:true});
  run(heavy,84,{charge:true});
  tick(heavy,STEP);
  assert.ok(heavy.h.action.heavy);
  run(heavy,50);
  assert.equal(300-m.hp+m.swordRemainder/1000,22);
  assert.equal(heavy.foxTimers.attack,0);
});
test('10a + 30a: a counter after parrying gets neither ordinary bonus and leaves the wisp ready',()=>{
  const g=scene({10:'a',30:'a'},1);
  g.professions.combat.xp=40;
  tick(g,STEP,{ultimate:true});
  const m=creature('slime',508,208,'valley',g);
  m.hp=m.maxHp=100;
  m.phase=.9;
  g.slimes.push(m);
  tick(g,STEP,{guard:true});
  assert.ok(g.sounds.includes('parry'));
  tick(g,STEP,{special:true});
  assert.equal(g.h.action.counter,true);
  run(g,22);
  assert.ok(g.foxTimers.spirit>0);
  assert.equal(100-m.hp,20);
  assert.equal(g.foxTimers.attack,0);
});
test('10b: absorb ten direct HP every three seconds, bypass poison',()=>{
  const base=shot(scene({10:'b'}));
  assert.ok(base>=10);
  const g=scene({10:'b'},1);
  g.h.conditions={poison:{remaining:1,next:STEP}};
  tick(g,STEP);
  assert.equal(g.h.hp,97);
  assert.equal(g.foxTimers.guard,0);
  assert.equal(shot(g),base-10);
  run(g,119);
  assert.equal(shot(g),base);
  run(g,240);
  assert.equal(shot(g),base-10);
  assert.equal(g.wisps,1);
});
test('20a: takeoff and actual landing each have a separate two-second double',()=>{
  const g=scene({20:'a'});
  tick(g,STEP,{dash:true});
  assert.equal(g.decoys.length,1);
  run(g,21);
  assert.deepEqual(g.decoys.map(d=>d.x),[500,g.h.x]);
  assert.ok(g.h.x>563);
  run(g,218);
  assert.equal(g.decoys.length,1);
  run(g,22);
  assert.equal(g.decoys.length,0);
});
test('20b: repeat swaps once for free, expiry returns to regular dash',()=>{
  const g=scene({20:'b'});
  tick(g,STEP,{dash:true});
  run(g,24);
  const {x,stamina}=g.h;
  tick(g,STEP,{dash:true});
  assert.equal(g.h.x,500);
  assert.equal(g.decoys[0].x,x);
  assert.equal(g.h.stamina,stamina);
  assert.equal(g.h.dash,0);
  run(g,214);
  assert.equal(g.decoys.length,0);
  tick(g,STEP,{dash:true});
  assert.ok(g.h.dash>0);
});
test('20b: obstruction, harmful liquid or a live enemy prevents swapping into danger',()=>{
  for(const hazard of ['wall','enemy','lava','honey','poison']) {
    const g=scene({20:'b'});
    tick(g,STEP,{dash:true});
    run(g,24);
    if(hazard==='wall')assert.ok(place(g.grid,496,192,'stone','front',g.map.baseAt).ok);
    else if(hazard==='enemy')target(g,500);
    else g.water={settled:true,elapsed:0,cells:new Map([['496,192',[496,192,hazard]]])};
    const {x,stamina}=g.h;
    tick(g,STEP,{dash:true});
    assert.equal(g.h.x,x);
    assert.equal(g.h.stamina,stamina);
    assert.equal(g.decoys[0].x,500);
  }
});
test('30a: Enter grants eight seconds of movement and fractional ordinary sword damage',()=>{
  const g=scene({30:'a'}),normal=scene({});
  tick(g,STEP,{ultimate:true});
  assert.equal(g.ultimateCooldown,30);
  for(const w of [normal,g])run(w,60,{right:true});
  assert.ok(Math.abs(g.h.vx-normal.h.vx*1.25)<1e-8);
  const saved=reload(g);
  assert.equal(saved.foxTimers.spirit,g.foxTimers.spirit);
  const m=target(saved);
  tick(saved,STEP,{press:true,slash:true});
  run(saved,30);
  assert.equal(300-m.hp+m.swordRemainder/1000,13);
  run(g,899);
  assert.equal(g.foxTimers.spirit,0);
  tick(g,STEP,{ultimate:true});
  assert.equal(g.foxTimers.spirit,0);
});
test('30b: pulses on 1, 4 and 7 seconds include the five-block edge, never beyond',()=>{
  const g=scene({30:'b'});
  const edge=target(g,500+5*CELL),near=target(g,455),far=target(g,419);
  tick(g,STEP,{ultimate:true});
  for(const [frames,hp] of [[118,300],[1,280],[359,280],[1,260],[359,260],[1,240],[120,240]]) {
    run(g,frames);
    assert.deepEqual([edge.hp,near.hp,far.hp],[hp,hp,300]);
  }
  assert.equal(g.foxTimers.spirit,0);
});
test('30b: cover and protected origins block the giant, loading never repeats a pulse',()=>{
  for(const safe of [false,true]) {
    const g=scene({30:'b'});
    if(safe)g.h.x=270;
    else for(const y of [176,192])assert.ok(place(g.grid,512,y,'stone','front',g.map.baseAt).ok);
    const m=target(g,g.h.x+50);
    tick(g,STEP,{ultimate:true});
    run(g,119);
    assert.equal(m.hp,300);
    const saved=reload(g),fresh=target(saved,455);
    run(saved,359);
    assert.equal(fresh.hp,300);
    tick(saved,STEP);
    assert.equal(fresh.hp,280);
  }
});
test('both spirits draw distinct pixels and disappear at eight seconds',()=>{
  const images=[];
  for(const side of ['a','b']) {
    const g=scene({30:side});
    const draw=()=>{const b=new Screen(224,240);drawFoxMagic(b,g,388);return b.data;};
    const before=draw();
    tick(g,STEP,{ultimate:true});
    images.push(draw());
    assert.notDeepEqual(images.at(-1),before);
    run(g,959);
    assert.deepEqual(draw(),before);
  }
  assert.notDeepEqual(...images);
});
