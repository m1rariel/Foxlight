import test from 'node:test';
import assert from 'node:assert/strict';
import {session} from '../game/session.js';
import {createGame,snapshot} from '../game/world.js';
import {addStock,stockCount} from '../game/inventory.js';
import {editPack} from '../game/pack-controls.js';
import {equippedBow,durability} from '../game/bow.js';

function setup(){
  const g=createGame(),app={};
  addStock(g,'bow',1);
  addStock(g,'arrow',3);
  addStock(g,'poisonArrow',1);
  editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item==='bow'));
  assert.ok(editPack(g,app,'wear:mainHand'));
  const key='foxlight.valley.v1',data=new Map([[key,JSON.stringify(snapshot(g))]]);
  const play=session({storage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),probe(){}},
    sound:{play(){},enable(){}}});
  let now=0;
  function advance(n){
    for(let i=0;i<n;i++)play.frame(now+=50,512,288);
  }
  advance(2);
  play.point(460,130);
  const saved=()=>{play.save();return createGame(JSON.parse(data.get(key)))};
  return {play,advance,saved};
}

test('Z Z V from the keyboard spends exactly two arrows and one poisoned arrow, then G consumes the last arrow',()=>{
  const {play,advance,saved}=setup();
  for(const k of ['KeyZ','KeyZ','KeyV']){
    play.keyDown(k);play.release(k);advance(2);
  }
  const before=saved();
  assert.equal(stockCount(before,'arrow'),1);
  assert.equal(stockCount(before,'poisonArrow'),0);
  assert.equal(durability(equippedBow(before)),97);
  play.keyDown('KeyG');advance(16);
  assert.equal(saved().h.stamina,5);
  play.release('KeyG');advance(1);
  const after=saved();
  assert.equal(after.h.stamina,3);
  assert.equal(stockCount(after,'arrow'),0);
  assert.equal(durability(equippedBow(after)),96);
});

for(const interrupt of ['blur','Digit1','ShiftLeft'])test(interrupt+' cancels a full bow charge without a shot or sword strike',()=>{
  const {play,advance,saved}=setup();
  play.keyDown('KeyG');advance(16);
  if(interrupt==='blur'){play.blur();play.keyDown('Escape');}
  else play.keyDown(interrupt);
  advance(2);
  play.release('KeyG');play.release(interrupt);advance(2);
  const g=saved();
  assert.equal(g.h.stamina,5);
  assert.equal(stockCount(g,'arrow'),3);
  assert.equal(durability(equippedBow(g)),100);
});

test('charged bow pose draws a longer pull than the idle bow and differs from the raised sword',async()=>{
  const {drawHero}=await import('../game/hero.js');
  const {surface}=await import('../game/art.js');
  const h=createGame().h;
  function pose(tool,charge){
    const b=surface(144,112);
    drawHero(b,{...h,tool,charge},72,76,0);
    return b.data.slice(50*144,83*144);
  }
  const bow=pose(6,.7);
  for(const other of [pose(6,0),pose(6,.1),pose(0,.7)])
    assert.ok(bow.some((p,i)=>p!==other[i]));
});

test('#105 #402 · switching hands and parrying the same boar on hardcore',async()=>{
  await import('./weapon-route.mjs');
});
