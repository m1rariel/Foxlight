import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, STEP, tick, snapshot } from '../game/world.js';
import { portalPrompt } from '../game/portal.js';
import { drawFortress } from '../game/ice-fortress.js';
import { Screen } from '../game/art.js';
import { reachDungeonRoom } from './dungeon-travel.mjs';
const scene=(seed=42,size='small')=>createGame(undefined,'fox',{seed,size,generatorVersion:9});
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const use=g=>tick(g,STEP,{press:true,use:true});
const gate=g=>g.gates.find(p=>p.room===132);
function enter(){
  const g=scene();
  const p=gate(g);
  Object.assign(g.h,{x:p.x,y:p.y,grounded:true});
  assert.match(portalPrompt(g),/Ледяная крепость/);
  use(g);
  assert.equal(g.expedition.portal,p);
  reachDungeonRoom(g);
  return g;
}
function travel(g,dir,x){
  for(let i=0;i<600 && (dir==='right'?g.expedition.x<x:g.expedition.x>x);i++)tick(g,STEP,{[dir]:true});
  assert.ok(Math.abs(g.expedition.x-x)<2);
}
function settle(g){
  for(let i=0;i<120;i++)tick(g,STEP);
  assert.equal(g.expedition.slide,0);
}
test('fortress appears in frost separately from observatory and boss, old gate lists are preserved',()=>{
  for(const size of ['small','medium','large'])for(const seed of [0,1,42,999999]){
    const g=scene(seed,size),p=gate(g);
    assert.equal(g.map.biomeAt(p.x,p.y-1),'frost');
    assert.ok(g.gates.every(q=>q===p || Math.hypot(q.x-p.x,q.y-p.y)>=72));
    assert.deepEqual(gate(reload(g)),p);
    const old=snapshot(g);
    old.gates=old.gates.filter(q=>q.room!==132);
    assert.equal(gate(createGame(old)),undefined);
  }
});
test('ice braking survives save, overshoots the portal and allows reversal to the same gate',()=>{
  let g=enter();
  travel(g,'right',-72);
  const ice=g.expedition.x;
  assert.equal(g.expedition.slide,140);
  tick(g,STEP);
  const sliding=g.expedition.slide;
  g=reload(g);
  assert.equal(g.expedition.slide,sliding);
  settle(g);
  const distance=g.expedition.x-ice;
  travel(g,'right',151);
  // The trip unlocked level 5. The running bonus applies on stone only.
  assert.ok(g.professions.athletics.xp>=40);
  assert.equal(g.expedition.slide,154);
  const stone=g.expedition.x;
  settle(g);
  assert.ok(distance>50 && g.expedition.x-stone<12);
  assert.match(portalPrompt(g),/Внутренний двор/);
  assert.ok(g.expedition.roomSeen);
  travel(g,'left',-162);
  settle(g);
  assert.ok(g.expedition.x< -200);
  use(g);
  assert.ok(g.expedition);
  travel(g,'right',-180);
  use(g);
  assert.equal(g.expedition,null);
  assert.equal(g.h.x,gate(g).x);
  assert.equal(g.h.y,gate(g).y);
  assert.equal(g.coins,0);
});
test('jump retains movement, bounds and zero rewards on repeated entry',()=>{
  const g=enter();
  tick(g,STEP,{jump:true,right:true});
  assert.ok(g.expedition.y<0);
  for(let i=0;i<480;i++)tick(g,STEP,{right:true});
  assert.equal(g.expedition.x,218);
  assert.equal(g.expedition.slide,0);
  travel(g,'left',-176);
  use(g);use(g);
  assert.equal(g.expedition.portal,gate(g));
  reachDungeonRoom(g);
  assert.equal(g.coins,0);
});
test('ice and stone draw separate floor surfaces across window sizes',()=>{
  for(const [w,h] of [[512,288],[720,405]]){
    const b=new Screen(w,h);
    drawFortress(b,1);
    const offset=(Math.floor(h/2)+64)*w+Math.floor(w/2);
    assert.notEqual(b.data[offset],b.data[offset+150]);
  }
});
