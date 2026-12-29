import test from 'node:test';
import assert from 'node:assert/strict';
import { changeGear, gearItems, restoreGear } from '../game/gear.js';
import { editPack } from '../game/pack-controls.js';
import { gearPanel } from '../game/gear-ui.js';
import { Screen } from '../game/art.js';
import { createGame, snapshot } from '../game/world.js';
import { session } from '../game/session.js';
import { healthLimit, staminaLimit } from '../game/vitals.js';

function rings(g=createGame()) {
  for (const [i,item] of ['heartRing','trailRing'].entries()) g.pack.cells[28+i]={item,count:1};
  return g;
}
function wear(g,app,item,slot) {
  editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
  return editPack(g,app,'wear:'+slot);
}

test('rings use either ring slot, move without duplication and reject incompatible slots',()=>{
  for (const item of ['heartRing','trailRing']) {
    assert.deepEqual(gearItems[item].slots,['ring1','ring2']);
    assert.deepEqual(changeGear({ring1:item},'ring2',item),{ring2:item});
    const gear=Object.freeze({ring1:'heartRing',ring2:'trailRing'});
    for (const slot of ['head','mainHand','offHand','pet','unknown']) assert.equal(changeGear(gear,slot,item),gear);
  }
  assert.deepEqual(restoreGear({ring1:'heartRing',ring2:'trailRing'}),{ring1:'heartRing',ring2:'trailRing'});
  assert.deepEqual(restoreGear({ring1:'heartRing',ring2:'heartRing'}),{ring1:'heartRing'});
});

test('B controller equips both owned rings, exposes effects and removes each independently',()=>{
  const g=rings(), app={}, before=structuredClone(g.pack.cells);
  assert.ok(wear(g,app,'heartRing','ring1'));
  assert.match(app.packHint,/\+5 HP/);
  assert.equal(healthLimit(g.h),105);
  assert.ok(wear(g,app,'trailRing','ring2'));
  assert.match(app.packHint,/\+5 выносливости/);
  assert.equal(staminaLimit(g.h),10);
  assert.deepEqual(g.gear,{ring1:'heartRing',ring2:'trailRing'});
  assert.deepEqual(g.pack.cells,before,'Equipment references the existing owned stock');
  assert.equal(g.h.hp,100,'Equipping does not heal');
  assert.equal(g.h.stamina,5,'Equipping does not refill stamina');
  g.h.hp=105;g.h.stamina=10;
  assert.ok(editPack(g,app,'wear:ring1'));
  assert.equal(g.h.hp,100);
  assert.equal(g.h.stamina,10);
  assert.deepEqual(g.gear,{ring2:'trailRing'});
  assert.ok(editPack(g,app,'wear:ring2'));
  assert.equal(g.h.stamina,5);
  assert.deepEqual(g.gear,{});
});

test('ownership, stale selection, chest origin and incompatible requests preserve equipment',()=>{
  const g=rings(), app={};
  assert.ok(wear(g,app,'heartRing','ring1'));
  for(const held of [
    {item:'trailRing',slot:29,chestId:'chest'},
    {item:'trailRing',slot:28}, {item:'trailRing',slot:-1},
    {item:'trailRing',slot:'29'}, {item:'trailRing',slot:30},
    {item:'constructor',slot:29},
  ]) {
    app.packSelection=held;
    assert.equal(editPack(g,app,'wear:ring1'),false);
    assert.deepEqual(g.gear,{ring1:'heartRing'});
    assert.equal(healthLimit(g.h),105);
  }
  g.pack.cells[29].count=0;
  app.packSelection={item:'trailRing',slot:29,count:1};
  assert.equal(editPack(g,app,'wear:ring2'),false);
  g.pack.cells[29].count=1;
  assert.equal(wear(g,{},'trailRing','mainHand'),false);
  assert.deepEqual(g.gear,{ring1:'heartRing'});
});

test('moving a ring and removing the other keeps the remaining bonus',()=>{
  const g=rings(), app={};
  assert.ok(wear(g,app,'heartRing','ring1'));
  assert.ok(wear(g,app,'trailRing','ring2'));
  assert.ok(wear(g,app,'heartRing','ring2'));
  assert.deepEqual(g.gear,{ring2:'heartRing'});
  assert.equal(staminaLimit(g.h),5);
  assert.equal(healthLimit(g.h),105);
  assert.ok(wear(g,app,'trailRing','ring1'));
  assert.ok(editPack(g,app,'wear:ring1'));
  assert.deepEqual(g.gear,{ring2:'heartRing'});
  assert.equal(healthLimit(g.h),105);
});

test('constellation displays equipped rings and their effect on hover',()=>{
  const g=rings(), app={};
  wear(g,app,'heartRing','ring1');wear(g,app,'trailRing','ring2');
  for (const [slot,item] of [['ring1','heartRing'],['ring2','trailRing']]) {
    const hint=gearPanel(new Screen(196,180),g,{},(b,app,id)=>id==='wear:'+slot?'ffcb62':'fff1c8',8,4);
    assert.ok(hint.includes(gearItems[item].name));
    assert.ok(hint.includes(gearItems[item].effect));
  }
});

for(const spec of [undefined,{seed:42,size:'small',generatorVersion:7}]) test('B ring click input and independent removal survive v'+(spec?2:1),()=>{
  const g=rings(createGame(undefined,'fox',spec));
  const key=spec?'foxlight.world.v2':'foxlight.valley.v1';
  const files=new Map([[key,JSON.stringify(snapshot(g))],['foxlight.active',key]]);
  const p=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{enable(){},play(){}}});
  let now=1;
  const frame=()=>p.frame(now+=60);
  const read=()=>{p.save();return JSON.parse(files.get(key));};
  function click(id) {
    for(let y=2;y<288;y+=4)for(let x=2;x<512;x+=4) {
      if(p.point(x,y)?.id!==id)continue;
      p.pointerDown(0,x,y,false,false);p.release(0);frame();return;
    }
    assert.fail('Missing hit '+id);
  }
  frame();p.keyDown('KeyB');p.release('KeyB');frame();
  for(const [slot,item] of [['ring1','heartRing'],['ring2','trailRing']]) {
    const cells=read().inventory.cells;
    click('cell:'+cells.findIndex(c=>c?.item===item));click('wear:'+slot);
  }
  assert.deepEqual(read().gear,{ring1:'heartRing',ring2:'trailRing'});
  click('wear:ring1');assert.deepEqual(read().gear,{ring2:'trailRing'});
  const restored=createGame(read());
  assert.equal(staminaLimit(restored.h),10);
  assert.equal(healthLimit(restored.h),100);
  click('wear:ring2');assert.deepEqual(read().gear??{},{});
});
