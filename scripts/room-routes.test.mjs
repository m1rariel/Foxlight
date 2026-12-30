import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,STEP,tick,promptFor,snapshot} from '../game/world.js';
import {renderer} from '../game/render.js';
import {title} from '../game/gates.js';
import {reachDungeonRoom} from './dungeon-travel.mjs';

const make=(seed=42)=>createGame(undefined,'fox',{seed,size:'small',generatorVersion:8});
const use=g=>tick(g,STEP,{press:true,use:true});
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const draw=renderer();
const frame=g=>draw(g,{mode:'play'},512,288);
test('every extra green entrance is distinct, saved, isolated and returns to its own biome',()=>{
  for(const gate of make().gates.filter(p=>p.room)){
    let g=make();
    Object.assign(g.h,{x:gate.x,y:gate.y,grounded:true});
    assert.ok(promptFor(g).label.includes(title(gate)));
    use(g);
    assert.equal(g.expedition.portal.room,gate.room);
    frame(g);
    g=reload(g);
    assert.equal(g.expedition.portal.room,gate.room);
    frame(g);
    reachDungeonRoom(g);
    frame(g);
    g=reload(g);
    assert.equal(g.expedition.portal.room,gate.room);
    assert.ok(!g.expedition.trail);
    frame(g);
    use(g);
    assert.ok(!g.expedition,gate.room);
    assert.equal(g.h.x,gate.x);
    assert.equal(g.h.y,gate.y);
    assert.equal(g.coins,0);
    assert.ok(!g.greenPortal.claimed);
  }
});
test('read a clue and reload at the same shelf, walk back and leave',()=>{
  let g=make();
  const p=g.gates.find(v=>v.room===128);
  Object.assign(g.h,{x:p.x,y:p.y,grounded:true});
  use(g);
  reachDungeonRoom(g);
  for(let i=0;i<55;i++)tick(g,STEP,{right:true});
  use(g);
  g=reload(g);
  assert.equal(g.expedition.progress,1);
  frame(g);
  for(let i=0;i<55;i++)tick(g,STEP,{left:true});
  use(g);
  assert.ok(!g.expedition);
  assert.equal(g.coins,0);
});
test('no old save gets new green or rare portals',()=>{
  const g=make();
  g.used=true;
  const save=snapshot(g);
  delete save.gates;
  const restored=createGame(save);
  assert.deepEqual(restored.gates,[]);
  assert.ok(restored.greenPortal);
});
