import test from 'node:test';
import assert from 'node:assert/strict';
import { RARITIES } from '../game/rarity.js';
import { nextFang } from '../game/fang.js';
import { gearLimits, gearEnhancements, isGearInstance, upgradeDescription, capacityDescription } from '../game/gear-limits.js';
import { copyStack } from '../game/backpack.js';

const source={};
const blades=Array.from({length:7},()=>nextFang(source)).sort((a,b)=>a.rarity-b.rarity);

test('#46: upgrade display covers every rarity and ordinary legacy items',()=>{
  const caps=[3,5,7,10,15,20,Infinity];
  assert.deepEqual(RARITIES.map(({id})=>gearLimits(id).upgrade),caps);
  assert.deepEqual(blades.map(upgradeDescription),
    ['+0/3','+0/5','+0/7','+0/10','+0/15','+0/20','+0 · без ограничения']);
  assert.deepEqual(blades.map(b=>upgradeDescription({...b,enhancements:{upgrade:3}})),
    ['+3/3','+3/5','+3/7','+3/10','+3/15','+3/20','+3 · без ограничения']);
  assert.equal(upgradeDescription({item:'sword'}),'+0/3');
  assert.equal(isGearInstance({item:'sword',instanceId:'starter:sword',count:1}),false);
  assert.equal(isGearInstance({item:'fangBlade',count:1}),false);
});

test('#47: every rarity shows occupied and total places, has no effects before installation',()=>{
  const pairs=[[0,0],[1,1],[2,1],[3,2],[4,2],[5,3],[6,4]];
  for(const blade of blades) {
    const {rarity:id}=blade,[sockets,enchantments]=pairs[id];
    assert.deepEqual([gearLimits(id).sockets,gearLimits(id).enchantments],[sockets,enchantments]);
    assert.deepEqual(gearEnhancements(blade),{upgrade:0,sockets:0,enchantments:0});
    assert.equal(capacityDescription(blade),`Гнёзда 0/${sockets} · Чары 0/${enchantments}`);
    const partial={...blade,enhancements:{sockets:1,enchantments:1}};
    assert.equal(capacityDescription(partial),
      `Гнёзда ${Math.min(1,sockets)}/${sockets} · Чары ${Math.min(1,enchantments)}/${enchantments}`);
    const full={...blade,enhancements:{sockets,enchantments}};
    assert.equal(capacityDescription(full),`Гнёзда ${sockets}/${sockets} · Чары ${enchantments}/${enchantments}`);
  }
});

test('copy clamps malformed enhancement data and keeps legacy item structure',()=>{
  assert.deepEqual(copyStack(blades[2]),blades[2]);
  const enhanced={...blades[2],enhancements:{upgrade:100,sockets:2,enchantments:1.5}};
  const copied=copyStack(enhanced);
  assert.deepEqual(copied.enhancements,{upgrade:7,sockets:2,enchantments:0});
  assert.equal(copyStack({item:'sword',instanceId:'starter:sword',count:1,enhancements:{upgrade:2}}).enhancements,undefined);
});
