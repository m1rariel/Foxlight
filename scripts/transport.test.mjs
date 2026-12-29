import test from 'node:test';
import assert from 'node:assert/strict';
import { createGrid } from '../game/grid.js';
import { createBackpack } from '../game/backpack.js';
import { addStock, stockCount } from '../game/inventory.js';
import { blocked, vertical, walkGround } from '../game/terrain.js';
import { surface } from '../game/art.js';
import { init, update, actions, configure, hint, remove, transportFloor, paint } from '../game/transport.js';

function setup(kind,baseAt=()=>null) {
  const g={
    grid:createGrid(),pack:createBackpack(),quickSlot:-1,
    map:{west:-512,east:512,top:-512,bottom:512,baseAt},
    h:{x:8,y:160,vy:0,grounded:true,hp:100},
  };
  const n={kind,x:0,y:144,on:false};
  init(g,n);
  g.circuit={nodes:[n],links:[]};
  return {g,n};
}

function signal(g,n,on,dt) {
  update(g,n,on,dt);
  n.on=on;
}

function reload(g,n) {
  const raw=JSON.parse(JSON.stringify(n));
  const copy={kind:n.kind,x:n.x,y:n.y,on:n.on};
  init(g,copy,raw);
  g.circuit.nodes=[copy];
  signal(g,copy,n.on,0);
  assert.deepEqual(copy,n);
  return copy;
}

for (const kind of ['lift','cart']) {
  test(kind+' consumes a zero-time edge once and reloads before the first return step',()=>{
    const {g,n}=setup(kind);
    signal(g,n,true,2);
    assert.equal(n.travel,64);
    const held=reload(g,n);
    signal(g,held,true,.5);
    assert.equal(held.travel,64);
    signal(g,held,false,0);
    update(g,held,true,0);
    assert.equal(held.on,false);
    assert.equal(held.returning,true);
    assert.equal(held.travel,64);
    held.on=true;
    const ready=reload(g,held);
    signal(g,ready,true,0);
    signal(g,ready,true,.5);
    assert.equal(ready.travel,40);
  });
}

test('solid mount blocks installation but never discards an existing belt on load',()=>{
  const {g,n}=setup('belt');
  addStock(g,'stone',1);
  configure(g,n,'cargo');
  g.map.baseAt=()=>'stone';
  assert.match(init(g,{kind:'belt',x:n.x,y:n.y},{}),/свободная клетка/);
  assert.equal(reload(g,n).cargo.item,'stone');
});

test('belt keeps one cargo across zero-time signal changes and loading',()=>{
  const {g,n}=setup('belt');
  addStock(g,'stone',1);
  configure(g,n,'cargo');
  signal(g,n,true,0);
  const saved=reload(g,n);
  signal(g,saved,false,0);
  signal(g,saved,true,0);
  assert.equal(saved.travel,0);
  assert.equal(saved.phase,0);
  assert.equal(stockCount(g,'stone'),0);
  assert.equal(remove(g,saved),'');
  assert.equal(remove(g,saved),'');
  assert.equal(stockCount(g,'stone'),1);
});

test('lift catches a landing and delivers the rider flush with the adjacent floor',()=>{
  const {g,n}=setup('lift',(x,y)=>x>=16 && y===96?'stone':null);
  const h=g.h;
  assert.equal(transportFloor(g,{x:8,y:165},154),Infinity);
  assert.equal(transportFloor(g,{x:8,y:157},162),160);
  signal(g,n,true,0);
  assert.equal(h.y,160);
  for (let i=0;i<120;i++) signal(g,n,true,1/60);
  assert.equal(h.y,96);
  assert.equal(transportFloor(g,h,97),96);
  h.x=walkGround(g,h,26);
  assert.equal(h.x,26);
  assert.equal(vertical(g,h,97),96);
  assert.equal(transportFloor(g,h,97),Infinity);
  signal(g,n,false,0);
  signal(g,n,true,2);
  assert.equal(n.travel,0);
  assert.equal(h.y,96);
});

for (const kind of ['lift','cart']) {
  test(kind+' pauses without input, reloads, stops at the endpoint and returns on a new edge',()=>{
    const {g,n}=setup(kind);
    configure(g,n,'direction');
    configure(g,n,'length');
    signal(g,n,true,.5);
    signal(g,n,false,0);
    signal(g,n,false,20);
    assert.equal(n.travel,24);
    configure(g,n,'length');
    assert.equal(n.length,5);
    const resumed=reload(g,n);
    signal(g,resumed,true,3);
    assert.equal(resumed.travel,80);
    const end=reload(g,resumed);
    signal(g,end,true,3);
    assert.equal(end.travel,80);
    assert.deepEqual([g.h.x,g.h.y],kind==='lift'?[8,240]:[-72,160]);
    signal(g,end,false,0);
    signal(g,end,true,0);
    signal(g,end,true,2);
    assert.deepEqual([g.h.x,g.h.y],[8,160]);
  });
  test(kind+' sweeps against solids and leaves jumping heroes free',()=>{
    const {g,n}=setup(kind,(x,y)=>kind==='lift' ? (y===96?'stone':null) : (x===32?'stone':null));
    signal(g,n,true,4);
    assert.equal(n.travel,16);
    assert.ok(!blocked(g,g.h.x,g.h.y));
    const pos=[g.h.x,g.h.y];
    g.map.baseAt=()=>null;
    g.h.vy=-50;
    signal(g,n,true,2);
    assert.equal(n.travel,64);
    assert.deepEqual([g.h.x,g.h.y],pos);
  });
}

test('belt moves a real item once, preserves species, stops without signal and returns cargo',()=>{
  const {g,n}=setup('belt');
  addStock(g,'wood',2,'maple');
  const slot=g.pack.cells.findIndex(c=>c?.species==='maple');
  g.quickSlot=6;
  g.pack.quick[6]={slot};
  const before=stockCount(g,'wood');
  configure(g,n,'cargo');
  assert.equal(stockCount(g,'wood'),before-1);
  signal(g,n,false,3);
  assert.equal(n.travel,0);
  signal(g,n,true,.5);
  signal(g,n,false,3);
  assert.equal(n.travel,24);
  const saved=reload(g,n);
  configure(g,saved,'direction');
  assert.equal(saved.dir,1);
  signal(g,saved,true,4);
  assert.equal(saved.travel,64);
  assert.equal(saved.cargo.species,'maple');
  assert.equal(g.h.x,8);
  configure(g,saved,'cargo');
  assert.equal(remove(g,saved),'');
  assert.equal(stockCount(g,'wood'),before);
  assert.equal(g.pack.cells[slot].count,2);
});

test('full pack prevents dismantling and malformed cargo cannot mint items',()=>{
  const {g,n}=setup('belt');
  init(g,n,{cargo:{item:'stone',count:999},travel:20,length:1e9,dir:0});
  assert.equal(n.cargo,null);
  assert.equal(n.travel,0);
  g.pack.cells.fill({item:'stone',count:999});
  configure(g,n,'cargo');
  g.pack.cells.fill({item:'stone',count:999});
  assert.match(remove(g,n),/рюкзак/);
  assert.equal(n.cargo.item,'stone');
  g.pack.cells[0]=null;
  assert.equal(remove(g,n),'');
  assert.equal(g.pack.cells[0].count,1);
});

test('compact controls and deterministic PixelFX drawing including offscreen mount',()=>{
  for (const kind of ['lift','cart','belt']) {
    const {g,n}=setup(kind);
    if (kind==='belt') {
      addStock(g,'stone',1);
      configure(g,n,'cargo');
    }
    assert.ok(actions(g,n).length<=3 && actions(g,n).every(a=>a.label.length<=14));
    assert.ok(hint(g,n).length<=65);
    const draw=()=>{
      const b=surface(96,180);
      paint(b,g,kind==='lift'?0:32,n);
      return b.data;
    };
    const start=draw();
    signal(g,n,true,2);
    const end=draw();
    assert.ok(end.some(Boolean));
    assert.notDeepEqual(start,end);
    assert.deepEqual(draw(),end);
  }
});
