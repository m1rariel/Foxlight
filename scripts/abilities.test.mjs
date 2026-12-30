import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { place, mine } from '../game/grid.js';
import { closestOre, behindWall } from '../game/abilities.js';
import { at, reload } from './route-actions.mjs';
import { blocked } from '../game/terrain.js';
import { addStock, removeStock, stockRoom } from '../game/inventory.js';

function run(g,n,input={}) {
  for (let i=0;i<n;i++) tick(g,STEP,input);
}
function enemy(g,dx=0) {
  const x=g.h.x+dx;
  const m={...g.slimes[0],perception:null,x,home:x,y:g.h.y,phase:0,hp:30,respawn:0,freeze:0,hurt:0,knock:0,vy:0,grounded:true};
  g.slimes=[m];
  return m;
}
function wall(g,x,y) {
  assert.ok(place(g.grid,x,y,'stone','front',g.map.baseAt).ok);
}

test('Cat holds a wall and reaches a ledge higher than a normal jump',()=>{
  for (const id of ['cat','fox']) {
    const g=createGame(undefined,id);
    g.h.x=264;
    const floor=g.h.y;
    for(let i=1;i<=8;i++) wall(g,288,floor-i*16);
    wall(g,224,floor-80);
    wall(g,240,floor-80);
    tick(g,STEP,{jump:true,right:true});
    run(g,85,{right:true});
    assert.equal(g.h.wall,id==='cat'?1:0);
    if(id!=='cat') continue;
    const held=g.h.y;
    run(g,60,{right:true});
    assert.equal(g.h.y,held);
    tick(g,STEP,{jump:true,left:true});
    assert.ok(g.h.vx<0 && g.h.vy<0);
    run(g,105);
    assert.ok(g.h.grounded);
    assert.equal(g.h.y,floor-80);
    assert.ok(!blocked(g,g.h.x,g.h.y));
    run(g,120,{left:true});
    assert.equal(g.h.hp,100);
  }
});

test('Shadow hides for four seconds, does not refresh, and only the opening swing triples',()=>{
  const g=createGame(undefined,'cat');
  g.h.x=320;
  const first=enemy(g,24);
  tick(g,STEP,{ability:true,slash:true});
  run(g,65);
  assert.ok(first.respawn>0);
  const next=enemy(g,24);
  tick(g,STEP,{ability:true,slash:true});
  run(g,60);
  assert.equal(next.hp,19);
  assert.equal(g.h.shadow,0);
  assert.ok(Math.abs(g.h.shadowCooldown + g.t - 12 - STEP) < 1e-8);
  const timed=createGame(undefined,'cat');
  tick(timed,STEP,{ability:true});
  run(timed,479);
  timed.h.x=320; enemy(timed).phase=0.9;
  assert.equal(timed.h.hp,100);
  assert.ok(timed.h.shadow>0);
  tick(timed,STEP);
  assert.equal(timed.h.shadow,0);
  assert.equal(timed.h.hp,88);
});

test('Missed attacks consume the ambush, a refused spell does not',()=>{
  for (const miss of [true,false]) {
    const g=createGame(undefined,'cat');
    g.h.x=320;
    tick(g,STEP,{ability:true});
    tick(g,STEP,miss?{slash:true}:{cast:{x:330,y:190}});
    run(g,60);
    g.knowsSpark=true;
    const m=enemy(g,36);
    tick(g,STEP,{cast:{x:m.x,y:g.h.y-16}});
    run(g,24);
    assert.equal(m.hp,miss?20:0);
  }
});

test('Nine lethal hits survive reloads, then normal respawn never refills the counter',()=>{
  for(const spec of [undefined,{seed:147,size:'small',generatorVersion:6}]) {
    let g=createGame(undefined,'cat',spec);
    for(let i=9;i>0;i--) {
      g.h.hp=1;
      g.h.x=320; enemy(g).phase=0.9;
      tick(g,STEP);
      assert.equal(g.h.hp,1);
      assert.equal(g.respawn,0);
      g=createGame(snapshot(g));
      assert.equal(g.lives,i-1);
      // Reloading no longer cancels protection. Let it expire away from the enemy.
      assert.equal(g.h.inv,.7);
      g.h.x=256;
      run(g,83);
      assert.ok(g.h.inv>0);
      tick(g,STEP);
      assert.equal(g.h.inv,0);
      assert.equal(g.lives,i-1);
    }
    g.h.x=320; enemy(g).phase=0.9;
    tick(g,STEP);
    assert.ok(g.respawn>0);
    assert.equal(snapshot(g).lives,0);
    run(g,152);
    assert.equal(g.h.hp,100);
    assert.equal(g.lives,0);
  }
  const old=snapshot(createGame(undefined,'cat'));
  delete old.lives;
  assert.equal(createGame(old).lives,9);
  for(const lives of [null,'9',10,-1,1.2]) assert.equal(createGame({...old,lives}).lives,0);
});

test('Rabbit digs down then opens two walkable cells in either direction and reloads',()=>{
  for(const dir of [-1,1]) {
    const g=createGame(undefined,'rabbit');
    const {x,y}=g.h;
    tick(g,STEP,{ability:true,down:true});
    run(g,80);
    assert.equal(g.h.y,y+32);
    assert.equal(g.dirt,4);
    tick(g,STEP,{ability:true,left:dir<0,right:dir>0});
    run(g,22,dir<0?{left:true}:{right:true});
    assert.ok((g.h.x-x)*dir>=16);
    const copy=reload(g);
    assert.ok(!blocked(copy,copy.h.x,copy.h.y));
    assert.equal(copy.dirt,g.dirt);
    assert.equal(at(copy,x+dir*20,y+16),null);
    assert.equal(at(copy,x+dir*20,y+32),'stone');
  }
});

test('Burrow respects protected rows, unmineable cells and inventory capacity',()=>{
  for(const id of ['fox','wolf','raccoon','cat','rabbit']) {
    const g=createGame(undefined,id);
    addStock(g,'dirt',998);
    addStock(g,'wood',stockRoom(g,'wood'));
    tick(g,STEP,{ability:true,down:true});
    assert.equal(at(g,g.h.x,g.h.y),'dirt');
    assert.equal(g.dirt,998);
  }
  const g=createGame(undefined,'rabbit');
  const base=g.map.baseAt;
  g.map={...g.map,baseAt:(x,y,l)=>x===256 && y===208?'protected':base(x,y,l)};
  tick(g,STEP,{ability:true,down:true});
  assert.equal(at(g,256,208),'protected');
  assert.equal(at(g,240,208),'dirt');
  assert.equal(at(g,256,224),'dirt');
});

test('A mixed burrow slice reserves separate stacks before opening either cell',()=>{
  const g=createGame(undefined,'rabbit');
  const {y}=g.h, base=g.map.baseAt;
  g.map={...g.map,baseAt:(x,v,l)=>x===256 && v===y && l==='front'?'stone':base(x,v,l)};
  addStock(g,'wood',stockRoom(g,'wood')-999);
  tick(g,STEP,{ability:true,down:true});
  assert.equal(at(g,240,y),'dirt');
  assert.equal(at(g,256,y),'stone');
  assert.equal(g.dirt,0);
  assert.equal(g.bag[1],0);
  assert.equal(g.professions.mining.xp,0);

  removeStock(g,'wood',999);
  tick(g,STEP,{ability:true,down:true});
  assert.equal(at(g,240,y),null);
  assert.equal(at(g,256,y),null);
  assert.equal(g.dirt,3);
  assert.equal(g.bag[1],1);
  assert.equal(g.professions.mining.xp,5);
});

test('Burrow reserves wood by species before cutting either half of a passage',()=>{
  for (const [free,stored,opens] of [[1,0,false],[2,0,true],[1,1,true],[0,2,true],[0,1,false]]) {
    let g=createGame(undefined,'rabbit');
    const wood=[[192,'maple'],[176,'jungle']];
    for (const [y,species] of wood) {
      assert.ok(place(g.grid,272,y,'wood','front',g.map.baseAt).ok);
      g.materials.wood.set('272,'+y,species);
    }
    for (const [,species] of wood.slice(0,stored)) addStock(g,'wood',998,species);
    addStock(g,'stone',stockRoom(g,'stone')-999*free);
    g=createGame(snapshot(g));
    tick(g,STEP,{ability:true});
    for (const world of [g,createGame(snapshot(g))]) {
      for (const [i,[y,species]] of wood.entries()) {
        assert.equal(at(world,272,y),opens?null:'wood');
        assert.equal(world.materials.wood.get('272,'+y),opens?undefined:species);
        const stack=world.pack.cells.find(c=>c?.item==='wood' && c.species===species);
        assert.equal(stack?.count??0,(i<stored?998:0)+Number(opens));
      }
    }
  }
});

test('Hearing samples inside a slope and across partial spikes without rereading empty tiles',()=>{
  let reads=0, material=null;
  const g=createGame(undefined,'rabbit');
  g.map={...g.map,baseAt:x=>{reads++;return x===16?material:null}};
  g.h.x=0;
  g.h.y=200;
  assert.equal(behindWall(g,128,184),false);
  assert.equal(reads,8);
  material='slopeRight';
  assert.equal(behindWall(g,23,184),false);
  assert.equal(behindWall(g,31,184),true);
  material='openDoorTop';
  assert.equal(behindWall(g,128,184),false);
  g.spikes={x:16,y:186};
  assert.equal(behindWall(g,32,187),true);
  assert.equal(behindWall(g,32,185),false);
});

test('Rabbit senses nearest remaining deposit and detects a wall between hero and enemy',()=>{
  const g=createGame(undefined,'rabbit');
  const base=g.map.baseAt;
  g.map={...g.map,baseAt:(x,y,l)=>y===208 && x===-32?'rareOre':y===208 && x===16?'ore':base(x,y,l)};
  g.h.x=-8;
  g.nodes=[];
  assert.deepEqual(closestOre(g),{x:-24,y:216});
  assert.equal(behindWall(g,40,192),false);
  wall(g,16,192);
  assert.equal(behindWall(g,40,192),true);
  assert.equal(behindWall(g,280,192),false);
});

test('Only a deliberate high rabbit landing stuns nearby enemies and breaks soft soil once',()=>{
  for (const [id,jump,down] of [['rabbit',true,true],['rabbit',true,false],['rabbit',false,true],['fox',true,true]]) {
    const g=createGame(undefined,id);
    const {x,y}=g.h;
    const m=enemy(g,46);
    if(!jump) { g.h.y-=90; g.h.grounded=false; }
    tick(g,STEP,{jump});
    run(g,108,{down});
    const hit=id==='rabbit' && jump && down;
    assert.equal(m.freeze>0,hit);
    assert.equal(at(g,x,y),hit?null:'dirt');
    assert.equal(at(g,x,y+16),'dirt');
    assert.equal(at(g,x,y+32),'stone');
    run(g,150,{down});
    assert.equal(m.freeze,0);
    assert.equal(at(g,x,y+16),'dirt');
  }
});

test('Rabbit digs a natural shaft and walks through stone, stopping at the map floor',()=>{
  const g=createGame(undefined,'rabbit');
  const {y}=g.h;
  g.h.x=280;
  for(let i=0;i<3;i++) {
    tick(g,STEP,{ability:true,down:true});
    run(g,80);
    assert.equal(g.h.y,y+32*(i+1));
  }
  tick(g,STEP,{ability:true,right:true});
  run(g,30,{right:true});
  assert.ok(g.h.x>=304);
  assert.equal(g.bag[1],8);
  const loaded=reload(g);
  assert.equal(at(loaded,312,y+80),null);
  const floor=createGame(undefined,'rabbit');
  floor.map={...floor.map,bottom:floor.h.y};
  tick(floor,STEP,{ability:true,down:true});
  assert.equal(floor.dirt,0);
  assert.equal(floor.h.y,y);
});

test('A low ceiling prevents quake, and a high landing on stone preserves it',()=>{
  for (const low of [false,true]) {
    const g=createGame(undefined,'rabbit');
    const y=g.h.y;
    if(low) {
      wall(g,240,y-64);
      wall(g,256,y-64);
    } else {
      wall(g,240,y-16);
      wall(g,256,y-16);
      g.h.y-=16;
    }
    tick(g,STEP,{jump:true});
    run(g,110,{down:true});
    if(low) assert.equal(g.dirt,0);
    else assert.equal(at(g,256,y-16),'stone');
    assert.equal(at(g,256,y),'dirt');
  }
});

test('Other species cannot dig or hide with R, even with empty inventory',()=>{
  for (const id of ['fox','wolf','raccoon']) {
    const g=createGame(undefined,id);
    tick(g,STEP,{ability:true,down:true});
    assert.equal(g.h.shadow,0);
    assert.equal(g.dirt,0);
    assert.ok(!('lives' in snapshot(g)));
  }
});

test('Rabbit markers track a real wall, the closest node, and mined stone',async()=>{
  const {drawSenses}=await import('../game/sense-art.js');
  const {Screen,c}=await import('../game/art.js');
  const {hop}=await import('../game/world.js');
  const {editBlock}=await import('../game/terrain.js');
  const g=createGame(undefined,'rabbit');
  g.h.x=280;
  const draw=()=>{
    const b=new Screen();
    drawSenses(b,g,0,hop);
    return b.data;
  };
  assert.equal(draw().includes(c('ff927b')),false);
  assert.ok(draw().includes(c('72ffdc')));
  wall(g,304,176);
  wall(g,304,192);
  assert.ok(draw().includes(c('ff927b')));
  for (const y of [176,192]) assert.ok(editBlock(g,{x:304,y}));
  assert.equal(draw().includes(c('ff927b')),false);
  g.nodes.find(n=>n.x===390).respawn=10;
  assert.equal(draw().includes(c('72ffdc')),false);
});

test('#550 · Rabbit keeps row order on ties and sees edits and respawning ore without moving',()=>{
  const g=createGame(undefined,'rabbit');
  let reads=0;
  g.map={...g.map,baseAt:(x,y)=>{
    reads++;
    return y===192 && (x===-32 || x===0) ? 'ore' : null;
  }};
  g.h.y=216;
  g.h.x=0;
  g.nodes=[];
  assert.deepEqual(closestOre(g),{x:8,y:200});
  g.h.x=-8;
  const first=closestOre(g);
  assert.deepEqual(first,{x:-24,y:200});
  first.x=999;
  const before=reads;
  g.nodes=[{kind:'ore',x:-8,y:208,respawn:1}];
  assert.deepEqual(closestOre(g),{x:-24,y:200});
  g.nodes[0].respawn=0;
  assert.deepEqual(closestOre(g),{x:-8,y:200});
  assert.equal(reads,before);
  g.nodes=[];
  assert.ok(mine(g.grid,-24,200,'front',g.map.baseAt).ok);
  assert.deepEqual(closestOre(g),{x:8,y:200});
  g.map={...g.map,baseAt:()=>null};
  assert.equal(closestOre(g),null);
  g.nodes.push({kind:'ore',x:120,y:208});
  assert.deepEqual(closestOre(g),{x:120,y:200});
  g.h.x-=.01;
  assert.equal(closestOre(g),null);
});
