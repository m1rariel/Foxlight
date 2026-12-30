import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, STEP, tick } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { editPack } from '../game/pack-controls.js';
import { nextFang } from '../game/fang.js';

const X={slash:true}, J={attack:true};

function duel(hand) {
  const g=createGame(),app={packFilter:'equipment'};
  Object.assign(g.h,{x:348,y:208,grounded:true,face:1});
  const blade=Array.from({length:7},()=>nextFang(g)).find(c=>c.rarity===6);
  g.pack.cells[g.pack.cells.indexOf(null)]=blade;
  const other=hand==='mainHand'?'offHand':'mainHand';
  for(const [item,slot] of [['fangBlade',hand],['sword',other]]) {
    editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
    assert.ok(editPack(g,app,'wear:'+slot),app.packHint);
  }
  assert.equal(g.h.fangTier,6);
  return {g,fang:()=>editPack(g,app,'wear:'+hand,true),sword:()=>editPack(g,app,'wear:'+other,true)};
}

function strike(g,input,hp=99) {
  const m=creature('slime',398,208,'valley',g);
  Object.assign(m,{hp,maxHp:100,freeze:10});
  g.slimes=[m];
  tick(g,STEP,input);
  assert.ok(g.h.action);
  for(let i=0;i<100 && g.h.action;i++) tick(g,STEP);
  assert.ok(!g.h.action);
  return m;
}

for(const hand of ['mainHand','offHand']) {
  test('#594 · starter sword cannot prepare or trigger a pull with the Fang in '+hand,()=>{
    const {g,sword}=duel(hand);
    sword();
    for(const input of [J,X]) {
      assert.ok(strike(g,input).hp<99);
      assert.ok(!g.h.maw && !g.h.pullCooldown);
    }
  });

  for(const [label,input] of [['J',J],['X',X]]) test('#594 · starter sword '+label+' preserves a pull earned by the Fang in '+hand,()=>{
    const {g,fang,sword}=duel(hand);
    fang();
    assert.ok(strike(g,X).hp<99);
    const window=g.h.maw;
    assert.ok(window>0);
    sword();
    const hit=strike(g,input);
    assert.ok(hit.hp<99 && hit.x>=398);
    assert.ok(g.h.maw>0 && g.h.maw<window);
    assert.ok(!g.h.pullCooldown);
    fang();
    const pulled=strike(g,X);
    assert.ok(pulled.x<380);
    assert.equal(pulled.hp,99);
    assert.ok(!g.h.maw && g.h.pullCooldown>7);
  });

  test('#594 · only X pulls, J strikes normally with the ancient Fang in '+hand,()=>{
    const {g,fang}=duel(hand);
    fang();
    assert.ok(strike(g,X,100).hp<100);
    assert.ok(!g.h.maw);
    assert.ok(strike(g,J).hp<99);
    assert.ok(g.h.maw>0);
    assert.ok(strike(g,J).hp<99);
    assert.ok(g.h.maw>0 && !g.h.pullCooldown);
    const pulled=strike(g,X);
    assert.ok(pulled.x<380);
    assert.equal(pulled.hp,99);
    assert.ok(g.h.pullCooldown>7);
  });
}
