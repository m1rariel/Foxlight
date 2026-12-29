import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { text } from '../game/type.js';
import { createGame, snapshot } from '../game/world.js';
import { isRelic, relicNames, relicDescription, collectRelic } from '../game/relics.js';
import { backpackWindow, packItem } from '../game/pack-ui.js';
import { deposit,take } from '../game/chest-transfer.js';
import { canStore } from '../game/stock.js';
import { CHEST_SIZE, validChestStack } from '../game/chests.js';
import { editPack } from '../game/pack-controls.js';
import { RARITIES } from '../game/rarity.js';

test('all relics have individual icons, names and marks in the pack, including repeated kinds after a chest round trip',()=>{
  let g=createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9});
  g.used=true;
  const reload=()=>g=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  const images=new Set();
  for(const room of [127,128,129,131,133])for(let i=0;i<4;i++){
    const index=g.pack.cells.indexOf(null);
    collectRelic(g,{portal:{room}},1);
    const s=g.pack.cells[index];
    assert.ok(isRelic(s));
    const image=new Screen(24,24);
    packItem(image,12,12,s.item);
    assert.ok(image.data.some(Boolean));
    images.add(Buffer.from(image.bytes).toString('base64'));
    const b=new Screen(),expected=new Screen();
    backpackWindow(b,g,{},(_b,_a,id)=>id==='cell:'+index?'ffcb62':'ffffff');
    text(expected,'Реликвия · '+relicNames[s.item]+' · '+RARITIES[s.rarity].name,36,223,'fff1c8');
    text(expected,relicDescription(s),36,233,'a4e6cc');
    expected.data.forEach((v,i)=>{if(v)assert.equal(b.data[i],v);});
  }
  assert.equal(images.size,15);
  const all=g.pack.cells.filter(isRelic);
  assert.equal(all.length,20);
  const a=all.find(s=>all.some(t=>s.item===t.item && relicDescription(s)!==relicDescription(t)));
  const b=all.find(t=>a.item===t.item && relicDescription(a)!==relicDescription(t));
  g.chests=[{x:216,y:208,id:1,slots:Array(CHEST_SIZE).fill(null)}];
  for(const c of [a,b])assert.equal(deposit(g,g.chests[0],c.item,false,g.pack.cells.indexOf(c)),1);
  reload();
  assert.deepEqual(g.chests[0].slots.slice(0,2),[a,b]);
  for(const i of [0,1])assert.equal(take(g,g.chests[0],i),1);
  editPack(g,{},'sort');
  reload();
  const restored=g.pack.cells.filter(isRelic);
  assert.equal(restored.length,20);
  for(const c of all)assert.deepEqual(restored.find(v=>v.instanceId===c.instanceId),c);
});

test('invalid item names in saved cells cannot be coerced into relic ids',()=>{
  for(const item of [{toString:null},[Object.keys(relicNames)[0]],null,undefined]) {
    assert.equal(canStore(item),false);
    assert.equal(validChestStack({item,count:1}),false);
  }
});
