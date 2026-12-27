// Reproduce the existing #52/#105 controls in one live fight.
// Run with node scripts/weapon-route.mjs. No profile or player save is used.
import assert from 'node:assert/strict';
import { createGame, tick, STEP } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { presets } from '../game/difficulty.js';
import { editPack } from '../game/pack-controls.js';
import { addStock, stockCount } from '../game/inventory.js';
import { bowTool, durability, equippedBow } from '../game/bow.js';

const g=createGame(undefined,'fox',undefined,presets[3]),h=g.h;
g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
Object.assign(h,{x:500,y:208,grounded:true,face:1});
g.combatSeed=1;
const m=creature('boar',720,208,'valley',g);
g.slimes=[m];
addStock(g,'bow',1);
addStock(g,'arrow',2);
addStock(g,'poisonArrow',1);
for(const [item,slot] of [['bow','offHand'],['sword','mainHand']]){
  const app={};
  editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
  assert.ok(editPack(g,app,'wear:'+slot));
}
const hits=[];
for(let i=0;i<540 && m.hp;i++){
  const input={};
  if(i===0)input.slash=true;
  if(i===60){
    assert.equal(m.hp,m.maxHp,'sword out of reach');
    assert.equal(h.action,null);
    editPack(g,{},'wear:offHand',true);
    assert.equal(h.tool,bowTool);
  }
  if([61,73,85].includes(i))input.cast={kind:i===85?'poisonArrow':'arrow',x:m.x,y:m.y-12};
  if(i===138){
    assert.equal(m.hp,m.maxHp-3);
    assert.ok(m.arrowPoison>0);
    assert.match(g.toast,/Z Z V/);
    assert.equal(stockCount(g,'arrow')+stockCount(g,'poisonArrow'),0);
    assert.equal(durability(equippedBow(g)),95.5);
    editPack(g,{},'wear:mainHand',true);
    assert.equal(h.tool,0);
  }
  if(i>=140){
    input.charge=i<224;
    input.right=m.x-h.x>36;
    input.left=m.x-h.x<(i>443?0:-36);
    input.slash=i>224 && Math.abs(m.x-h.x)<54;
    input.guard=i>=414 && i<=443;
  }
  const hp=m.hp;
  tick(g,STEP,input);
  if(i===224)assert.ok(h.action?.heavy);
  if(m.hp<hp)hits.push([hp-m.hp,g.professions.combat.xp]);
}
assert.deepEqual(hits,[[1,1],[1,2],[1,3],[2,4],[1,4],[1,5],[1,6],[1,7]]);
assert.equal(h.hp,100);
assert.equal(m.hp,0);
assert.equal(g.slimes[0],m);
console.log('PASS · sword miss, two arrows, poisoned arrow, charged sword, poison, melee and guard');
