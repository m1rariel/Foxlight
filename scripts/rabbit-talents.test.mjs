import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, snapshot, STEP } from '../game/world.js';
import { session } from '../game/session.js';
import { names } from '../game/biomes.js';
import { award } from '../game/progression.js';
import { choose } from '../game/talents.js';
import { addStock, stockRoom } from '../game/inventory.js';
import { place, mine } from '../game/grid.js';
import { drawSenses } from '../game/sense-art.js';
import { sensedOres, rabbitGravity } from '../game/rabbit-talents.js';
import { hop } from '../game/slime-motion.js';
import { at } from './route-actions.mjs';

function rabbit(side) {
  const g=createGame(undefined,'rabbit');
  for (let i=126;i<=137;i++) award(g,'room',i);
  for (const id of Object.keys(names))
    for (const kind of ['biome','mini','boss']) award(g,kind,id);
  award(g,'beacon');
  for (const rank of [10,20,30]) assert.ok(choose(g,rank,side),String(g.progression.xp));
  const copy=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  for (const rank of [10,20,30]) {
    assert.equal(copy.h.choices[rank],side);
    assert.equal(choose(copy,rank,side==='a'?'b':'a'),false);
  }
  return copy;
}
function run(g,n,input={}) {
  for (let i=0;i<n;i++) tick(g,STEP,input);
}
function wall(g,x,y) {
  assert.ok(place(g.grid,x,y,'stone','front',g.map.baseAt).ok);
}
function rectangles(g,color) {
  let count=0;
  drawSenses({r(x,y,w,h,c){if (c===color) count++;}},g,0,hop);
  return count;
}
function enemy(g,x) {
  return {...g.slimes[0],x,home:x,y:208,phase:0,respawn:0,hp:30,maxHp:30,freeze:10,grounded:true};
}

test('10a marks distinct nearest veins and includes exactly eight cells',()=>{
  const g=rabbit('a');
  g.h.x=248;
  g.nodes=[{kind:'ore',x:376,y:200,respawn:0},{kind:'ore',x:377,y:200,respawn:0}];
  const base=g.map.baseAt;
  g.map={...g.map,baseAt:(x,y,l)=>y===192 && [256,272].includes(x)?'ironOre':base(x,y,l)};
  assert.deepEqual(sensedOres(g),[{x:264,y:200},{x:376,y:192}]);
  assert.equal(rectangles(g,'72ffdc'),16);
  g.nodes[0].respawn=1;
  assert.equal(sensedOres(g).length,1);
});

test('10b tracks movement behind a wall for 1.5 seconds per encounter',()=>{
  const g=rabbit('b'), m=enemy(g,352);
  g.slimes=[m];
  tick(g,STEP);
  assert.equal(g.rabbitHeard.size,0);
  wall(g,304,192);
  run(g,185); // Standing still does not spend the movement hint.
  m.x-=2;
  tick(g,STEP);
  assert.equal(g.rabbitHeard.get(m).angle,Math.PI);
  assert.ok(rectangles(g,'ffbd7b')>0);
  run(g,179);
  assert.ok(rectangles(g,'ffbd7b')>0);
  tick(g,STEP);
  assert.equal(rectangles(g,'ffbd7b'),0);
  m.respawn=1;
  tick(g,STEP);
  assert.equal(g.rabbitHeard.size,0);
});

test('20a digs exactly three rows down and three columns to either side',()=>{
  for (const face of [-1,1]) {
    const g=rabbit('a');
    tick(g,STEP,{down:true,ability:true});
    run(g,75);
    assert.equal(g.h.y,256);
    assert.equal(at(g,256,256),'stone');
    tick(g,STEP,{ability:true,left:face<0,right:face>0});
    for (const y of [224,240]) {
      for (const dx of [24,40,56]) assert.equal(at(g,256+face*dx,y),null);
      assert.ok(at(g,256+face*72,y));
    }
    assert.ok(at(g,256+face*24,256));
  }
});

test('20b previews without mining, changes axis and requires fresh confirmation',()=>{
  const g=rabbit('b');
  wall(g,272,192);
  tick(g,STEP,{ability:true});
  assert.equal(at(g,272,192),'stone');
  assert.equal(g.rabbitPreview.cells.length,4);
  tick(g,STEP,{ability:true,down:true});
  assert.equal(g.dirt,0);
  assert.equal(g.rabbitPreview.cells[0].y,208);
  tick(g,STEP,{ability:true,down:true});
  run(g,75);
  assert.equal(g.h.y,240);
  assert.equal(g.dirt,4);
  assert.equal(at(g,272,192),'stone');
  assert.equal(g.rabbitPreview,null);
});

test('20b invalidates a preview if the exit becomes occupied',()=>{
  const g=rabbit('b');
  wall(g,272,192);
  tick(g,STEP,{ability:true});
  g.slimes=[enemy(g,296)];
  tick(g,STEP,{ability:true});
  assert.equal(g.rabbitPreview,null);
  assert.equal(at(g,272,192),'stone');
});

function activate(side) {
  const g=rabbit(side);
  g.h.x=336;
  tick(g,STEP,{ultimate:true});
  assert.equal(g.ultimateCooldown,0);
  tick(g,STEP,{jump:true});
  for(let i=0;i<130 && !g.rabbitLanding;i++)tick(g,STEP,{down:true});
  assert.deepEqual(g.rabbitLanding,{x:336,y:208});
  tick(g,STEP,{ultimate:true});
  assert.equal(g.ultimateCooldown,30);
  assert.equal(g.rabbitLanding,null);
  assert.equal(g.rabbitEffect.gravity,side==='a');
  return g;
}

test('30a lowers acceleration only inside the fixed four-cell radius for five seconds',()=>{
  const g=activate('a');
  const before=g.h.vy;
  tick(g,STEP);
  assert.ok(Math.abs(g.h.vy-before-696*.65*STEP)<1e-8);
  assert.ok(rectangles(g,'77ceb9')>0);
  g.h.y=208;
  g.h.x=400;
  assert.equal(rabbitGravity(g),.65);
  g.h.x+=.01;
  assert.equal(rabbitGravity(g),1);
  g.h.x=336;
  run(g,598);
  assert.equal(rabbitGravity(g),.65);
  tick(g,STEP);
  assert.equal(rabbitGravity(g),1);
  assert.equal(g.rabbitEffect,null);
  const copy=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.equal(copy.ultimateCooldown,g.ultimateCooldown);
});

test('30b hits at 1 and 4 seconds only, respects walls and radius, expires at 8',()=>{
  const g=activate('b');
  const edge=enemy(g,384), far=enemy(g,385), covered=enemy(g,294);
  g.slimes=[edge,far,covered];
  wall(g,304,192);
  const grid=JSON.stringify(g.grid);
  assert.ok(rectangles(g,'b6ffcf')>0);
  run(g,119);
  assert.equal(edge.hp,30);
  tick(g,STEP);
  assert.equal(edge.hp,20);
  assert.equal(edge.poiseDamage??0,0);
  run(g,359);
  assert.equal(edge.hp,20);
  tick(g,STEP);
  assert.equal(edge.hp,10);
  assert.ok(edge.freeze<6.01);
  assert.equal(far.hp,30);
  assert.equal(covered.hp,30);
  assert.equal(JSON.stringify(g.grid),grid);
  run(g,479);
  assert.ok(g.rabbitEffect);
  tick(g,STEP);
  assert.equal(g.rabbitEffect,null);
});

test('30b cannot attack from the safe house or strike buried targets',()=>{
  const g=activate('b'), m=enemy(g,376);
  g.slimes=[m];
  g.h.x=256;
  run(g,120);
  assert.equal(m.hp,30);
  g.h.x=336;
  m.ai={buried:true};
  run(g,360);
  assert.equal(m.hp,30);
});

test('physical Space, S and Enter activate the landing and persist its cooldown',()=>{
  const key='foxlight.valley.v1', g=rabbit('b');
  g.used=true;
  const data=new Map([[key,JSON.stringify(snapshot(g))]]);
  const play=session({
    storage:{probe(){},getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)},
    sound:{enable(){},play(){}},
  });
  let now=0;
  const advance=n=>{ for(let i=0;i<n;i++) play.frame(now+=50,512,288); };
  advance(1);
  play.keyDown('Space');
  advance(2);
  play.release('Space');
  play.keyDown('KeyS');
  advance(18);
  play.release('KeyS');
  play.keyDown('Enter');
  advance(2);
  play.release('Enter');
  play.save();
  assert.ok(JSON.parse(data.get(key)).talents.cooldown>29);
});

test('both improved tunnels stop before protected or partially affordable slices',()=>{
  for (const side of ['a','b']) {
    const g=rabbit(side), base=g.map.baseAt;
    g.map={...g.map,baseAt:(x,y,l)=>x===256 && y===224?'protected':base(x,y,l)};
    const dig={ability:true,down:true};
    tick(g,STEP,dig);
    if (side==='b') {
      assert.equal(g.rabbitPreview.cells.length,2);
      tick(g,STEP,dig);
    }
    assert.equal(g.dirt,2);
    assert.equal(at(g,240,224),'dirt');
    assert.equal(at(g,256,224),'protected');
    assert.equal(at(g,256,240),'stone');
    const full=rabbit(side);
    addStock(full,'dirt',998);
    addStock(full,'wood',stockRoom(full,'wood'));
    tick(full,STEP,dig);
    assert.equal(full.dirt,998);
    assert.equal(at(full,240,208),'dirt');
    assert.equal(at(full,256,208),'dirt');
    assert.equal(full.rabbitPreview,null);
  }
});

test('#549 · a cached vein follows edits, surface respawn and terrain changes at negative coordinates',()=>{
  const g=rabbit('a');
  let reads=0;
  g.map={...g.map,baseAt:(x,y)=>{
    reads++;
    return y===192 && (x===-32 || x===-16)?'ironOre':null;
  }};
  g.h.x=-24;g.h.y=216;
  g.nodes=[{kind:'ore',x:-40,y:208,respawn:1}];
  const initial=sensedOres(g);
  assert.deepEqual(initial,[{x:-24,y:200}]);
  const first=reads;
  assert.ok(first>0);
  initial[0].x=0;
  g.h.x=-22;
  g.nodes[0].respawn=0;
  assert.deepEqual(sensedOres(g),[{x:-24,y:200},{x:-40,y:200}]);
  assert.equal(reads,first);
  assert.ok(mine(g.grid,-24,200,'front',g.map.baseAt).ok);
  assert.deepEqual(sensedOres(g),[{x:-8,y:200},{x:-40,y:200}]);
  assert.ok(reads>first+1);
  g.map={...g.map,baseAt:()=>null};
  assert.deepEqual(sensedOres(g),[{x:-40,y:200}]);
});

test('#551 · starting Rabbit and hearing 10b mark one nearest deposit of every modern ore',()=>{
  const spec={size:'small',seed:42,generatorVersion:9};
  // Standing positions in the generated terrain, not a route from spawn.
  const positions=[
    [-8856,720,-8904,728,'silverOre'],[-8824,1168,-8856,1144,'cobaltOre'],
    [-8200,1568,-8088,1544,'titaniumOre'],[-2552,800,-2600,776,'tinOre'],
    [-24,208,-56,248,'copperOre'],[600,736,584,712,'ironOre'],[4744,864,4712,888,'goldOre']
  ];
  for(const improved of [false,true]){
    const g=createGame(undefined,'rabbit',spec);
    if(improved){
      for(let i=126;i<=137;i++)award(g,'room',i);
      for(const id of Object.keys(names))award(g,'biome',id);
      assert.ok(choose(g,10,'b'));
    }
    for(const [x,y,u,v,id] of positions){
      Object.assign(g.h,{x,y});
      assert.equal(at(g,u,v),id);
      assert.deepEqual(sensedOres(g),[{x:u,y:v}]);
      assert.equal(rectangles(g,'72ffdc'),8);
    }
    const [{x,y}]=sensedOres(g);
    assert.ok(mine(g.grid,x,y,'front',g.map.baseAt).ok);
    const after=sensedOres(g);
    assert.notDeepEqual(after,[{x,y}]);
    const loaded=createGame(JSON.parse(JSON.stringify(snapshot(g))));
    assert.ok(loaded.used);
    assert.equal(loaded.h.choices[10],improved?'b':undefined);
    assert.deepEqual(sensedOres(loaded),after);
  }
});
