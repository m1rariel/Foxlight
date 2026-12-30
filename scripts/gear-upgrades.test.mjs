import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { session } from '../game/session.js';
import { editPack, selectSlot } from '../game/pack-controls.js';
import { nextFang } from '../game/fang.js';
import { ancientItems } from '../game/ancient-items.js';
import { gearEnhancements, gearLimits } from '../game/gear-limits.js';
import { stockCount, addStock, syncInventory } from '../game/inventory.js';
import { vitalLimit } from '../game/vitals.js';
import { CHEST_SIZE } from '../game/chests.js';
import { c, Screen, W, H } from '../game/art.js';
import { text } from '../game/type.js';

const keys=['upgrade','sockets','enchantments'];
const pools=['hp','stamina','mana'];
const reserves=g=>pools.map(pool=>g.h[pool]);
const limits=g=>pools.map(pool=>vitalLimit(g.h,pool));
const byId=(g,id)=>g.pack.cells.find(s=>s?.instanceId===id);
const add=(g,stack)=> {
  const at=g.pack.cells.indexOf(null);
  assert.ok(at>=0);
  g.pack.cells[at]=stack;
  return at;
};
function chest(g,id,x,stock) {
  const slots=Array(CHEST_SIZE).fill(null);
  Object.entries(stock).forEach(([item,count],i)=>{slots[i]={item,count};});
  g.chests.push({id,x,y:208,slots});
}
function scene() {
  const g=createGame(undefined,'fox');
  g.stations=[{item:'anvil',x:232,y:208},{item:'jeweler',x:248,y:208},{item:'enchanting',x:200,y:208}];
  Object.assign(g.h,{x:216,y:208,hp:91,stamina:3,mana:2});
  return g;
}
function blades(g) {
  const slots=[];
  for(let i=0;i<7;i++) {
    const blade=nextFang(g);
    slots[blade.rarity]=add(g,blade);
  }
  return slots;
}

function play(data) {
  const key=data.version===2?'foxlight.world.v2':'foxlight.valley.v1';
  const files=new Map([[key,JSON.stringify(data)]]);
  const app=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},
    sound:{enable(){},play(){}}});
  let now=1, frame;
  const render=()=>{ frame=app.frame(now++,W,H); };
  function hit(id) {
    for(let y=2;y<H;y+=5) for(let x=2;x<W;x+=5) {
      const h=app.point(x,y);
      if(h?.id===id)return h;
    }
  }
  function click(id,modifiers) {
    const h=hit(id);
    assert.ok(h,'Missing '+id);
    app.pointerDown(0,h.x+3,h.y+3,false,false,modifiers);
    app.release(0);
    render();
  }
  function press(key) {app.keyDown(key);app.release(key);render();}
  function save() {app.save();return JSON.parse(files.get(key));}
  function read() {const g=createGame(save());assert.ok(g.used);return g;}
  function hasText(label,x,y,color) {
    const expected=new Screen(W,H);
    text(expected,label,x,y,color,0,1,0);
    const pixels=new Uint32Array(frame.buffer,frame.byteOffset,W*H);
    assert.ok(expected.data.every((pixel,i)=>pixel!==c(color) || pixel===pixels[i]),label);
  }
  render();
  return {press,hit,click,save,read,hasText};
}

function open(p,slot,key) {
  p.click('cell:'+slot);
  p.click('property:gear:'+key);
}
function apply(p,slot,key) {
  open(p,slot,key);
  p.click('property:gear-confirm');
}
function act(g,slot,key) {
  const app={mode:'pack'};
  editPack(g,app,'cell:'+slot);
  editPack(g,app,'property:gear:'+key);
  return editPack(g,app,'property:gear-confirm');
}

test('#46 + #47 · B, снять, три обработки у станций, точный расход, экипировка и повторная загрузка',()=>{
  const g=scene(), slot=blades(g)[2], blade=g.pack.cells[slot];
  const rolled=blade.properties;
  addStock(g,'iron',1);
  addStock(g,'crystal',1);
  chest(g,1,184,{stone:1,crystal:1});
  chest(g,2,264,{crystal:1,dewBucket:1});
  const p=play(snapshot(g));
  p.press('KeyB');
  p.click('cell:'+slot);
  p.click('wear:mainHand');
  open(p,slot,'upgrade');
  assert.equal(p.hit('property:gear-confirm'),undefined);
  p.press('Escape');
  p.click('wear:mainHand');
  assert.equal(p.read().gear.mainHand,undefined);

  open(p,slot,'upgrade');
  const panelX=(W-432)/2,panelY=Math.floor((H-205)/2);
  p.hasText('Улучшение +0/7',panelX+16,panelY+82,'fff1c8');
  p.hasText('Улучшение +1/7',panelX+223,panelY+82,'fff1c8');
  assert.deepEqual(gearEnhancements(byId(p.read(),blade.instanceId)),{upgrade:0,sockets:0,enchantments:0});
  p.click('property:gear-confirm');
  assert.equal(p.hit('property:gear-confirm'),undefined);

  open(p,slot,'sockets');
  p.hasText('Гнёзда 1/2 · Чары 0/1',panelX+223,panelY+96,'fff1c8');
  p.click('property:gear-confirm');
  open(p,slot,'enchantments');
  p.hasText('Гнёзда 1/2 · Чары 1/1',panelX+223,panelY+96,'fff1c8');
  p.click('property:gear-confirm');

  const spent=p.read();
  assert.deepEqual(['iron','crystal'].map(item=>stockCount(spent,item)),[0,0]);
  assert.equal(spent.chests[0].slots.filter(Boolean).length,0);
  assert.deepEqual(spent.chests[1].slots.filter(Boolean),[{item:'dewBucket',count:1}]);
  assert.deepEqual(byId(spent,blade.instanceId).properties,rolled);
  assert.deepEqual(limits(spent),[100,5,5]);
  assert.deepEqual(reserves(spent),[91,3,2]);
  p.click('cell:'+slot);
  p.click('wear:mainHand');
  let saved=p.save(), equipped=p.read();
  const base=[100+(rolled.some(x=>x.id==='hp')?5:0),5+(rolled.some(x=>x.id==='stamina')?5:0),5];
  assert.deepEqual(limits(equipped),base.map(n=>n+1));
  assert.deepEqual(reserves(equipped),[91,3,2]);

  // Loading at the new cap must accept the world. Unequipping clamps every pool.
  [saved.hp,saved.stamina,saved.mana]=limits(equipped);
  const again=play(saved);
  assert.deepEqual(reserves(again.read()),base.map(n=>n+1));
  again.press('KeyB');
  again.click('wear:mainHand');
  assert.deepEqual(reserves(again.read()),[100,5,5]);

  // Reforge the same blade, store it in a chest, restart and withdraw it.
  again.click('cell:'+slot);
  again.click('property:open');
  again.click('property:apply');
  let changed=byId(again.read(),blade.instanceId);
  assert.notDeepEqual(changed.properties,rolled);
  assert.deepEqual(gearEnhancements(changed),{upgrade:1,sockets:1,enchantments:1});
  again.click('chests');
  again.click('deposit:fangBlade:'+slot,{shiftKey:true});
  const stored=again.save();
  assert.deepEqual(stored.chests[0].slots.find(Boolean),changed);
  const afterChest=play(stored);
  afterChest.press('KeyB');
  afterChest.click('chests');
  afterChest.click('take:0',{shiftKey:true});
  assert.deepEqual(byId(afterChest.read(),blade.instanceId),changed);
});

test('all seven fang rarities enforce real caps, ancient remains improvable above +20',()=>{
  const g=scene(), slots=blades(g);
  for(const item of ['iron','stone','crystal']) addStock(g,item,200);
  slots.forEach((slot,tier)=>{
    const limits=gearLimits(tier);
    for (const key of keys) {
      const cap=Math.min(limits[key],21);
      for(let i=0;i<cap;i++) assert.ok(act(g,slot,key),`${key} ${tier} ${i}`);
      assert.equal(gearEnhancements(g.pack.cells[slot])[key],cap);
      if(tier===6 && key==='upgrade') continue;
      const before=snapshot(g);
      assert.equal(act(g,slot,key),false);
      assert.deepEqual(snapshot(g),before);
    }
  });
});

test('confirmation refuses a changed instance or state, missing station, distant/short stock and an equipped blade',()=>{
  for(const failure of ['id','state','station','distance','stock','equipped','alias']) {
    const g=scene(), slot=blades(g)[2], blade=g.pack.cells[slot];
    const app={mode:'pack'};
    const key=failure==='alias'?'enchantments':'upgrade';
    addStock(g,'iron',1);
    chest(g,1,184,{stone:1,crystal:1});
    if(failure==='alias') chest(g,2,192,{});
    editPack(g,app,'cell:'+slot);
    editPack(g,app,'property:gear:'+key);
    if(failure==='id') g.pack.cells[slot]={...blade,instanceId:'fang:12345'};
    if(failure==='state') g.pack.cells[slot]={...blade,enhancements:{sockets:1}};
    if(failure==='station') g.stations.shift();
    if(failure==='distance') g.chests[0].x=600;
    if(failure==='stock') g.chests[0].slots[0]=null;
    if(failure==='equipped') {
      g.gear.mainHand='fangBlade';
      g.equippedFangId=blade.instanceId;
      syncInventory(g);
    }
    if(failure==='alias') g.chests[1].slots=g.chests[0].slots;
    const before=snapshot(g);
    assert.equal(editPack(g,app,'property:gear-confirm'),false,failure);
    assert.deepEqual(snapshot(g),before,failure);
  }
});

test('three ancient weapons accept operations and the precise instance remains equipped after reload and shortcuts',()=>{
  const g=scene();
  const slots=Object.keys(ancientItems).map(item=>add(g,{item,count:1,rarity:6,instanceId:'fixture:'+item}));
  const item=g.pack.cells[slots[1]].item;
  const duplicate=add(g,{item,count:1,rarity:6,instanceId:'fixture:duplicate'});
  addStock(g,'iron',3);
  addStock(g,'stone',3);
  addStock(g,'crystal',9);
  const p=play(snapshot(g));
  p.press('KeyB');
  for(const slot of slots) for(const key of keys) apply(p,slot,key);
  p.click('cell:'+slots[1]);
  p.click('wear:mainHand');
  const equipped=p.read(), id=equipped.pack.cells[slots[1]].instanceId;
  assert.equal(equipped.equippedAncientId,id);
  assert.deepEqual(limits(equipped),[101,6,6]);
  assert.deepEqual(reserves(equipped),[91,3,2]);
  assert.deepEqual(slots.map(slot=>gearEnhancements(equipped.pack.cells[slot])),
    slots.map(()=>({upgrade:1,sockets:1,enchantments:1})));
  const app={mode:'pack'};
  editPack(equipped,app,'cell:'+duplicate);
  assert.equal(editPack(equipped,app,'wear:mainHand'),true);
  assert.deepEqual(limits(equipped),[100,5,5]);
  equipped.pack.quick[8]={slot:slots[1]};
  assert.equal(selectSlot(equipped,app,8),true);
  assert.equal(equipped.equippedAncientId,id);
  assert.deepEqual(limits(equipped),[101,6,6]);
  assert.deepEqual(limits(createGame(snapshot(equipped))),[101,6,6]);
});

test('the backpack offers no enhancement actions for starters or ordinary stacks without IDs',()=>{
  const g=scene();
  const sword=g.pack.cells.findIndex(s=>s?.item==='sword');
  const access=[sword,add(g,{item:'fangBlade',count:1}),add(g,{item:'ribbon',count:1})];
  const p=play(snapshot(g));
  p.press('KeyB');
  for(const slot of access) {
    p.click('cell:'+slot);
    for(const key of keys) assert.equal(p.hit('property:gear:'+key),undefined);
    p.click('cell:'+slot);
    for(const key of keys) assert.equal(act(g,slot,key),false);
  }
});
