import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, promptFor, tick, STEP } from '../game/world.js';
import { GENERATOR_VERSION } from '../game/generator.js';
import { addStock, stockCount } from '../game/inventory.js';
import { placeChest } from '../game/chest-placement.js';
import { nearbyChests, personalChest } from '../game/chests.js';
import { fixtureInfo } from '../game/craft.js';
import { editPack } from '../game/pack-controls.js';
import { useScribe } from '../game/scribe-ruins.js';
import { MAX_STACK } from '../game/backpack.js';
import { session } from '../game/session.js';

function launch(data) {
  const key = 'foxlight.valley.v1';
  const files = new Map([[key,JSON.stringify(data)],['foxlight.active',key]]);
  const play = session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{enable(){},play(){}}});
  let now = 1;
  const frame = () => play.frame(now+=40,512,288);
  frame();
  return {
    press(k) { play.keyDown(k); play.release(k); frame(); },
    mode:()=>play.status().mode,
    read:()=>JSON.parse(files.get(key)),
    click(id,shiftKey=false) {
      for (let y=4;y<288;y+=8) for (let x=4;x<512;x+=8) {
        if (play.point(x,y)?.id !== id) continue;
        play.pointerDown(0,x,y,false,false,{shiftKey});
        play.release(0);
        frame();
        return;
      }
      assert.fail('Missing hit '+id);
    },
  };
}

test('only the raccoon notices the same unopened slab before reading',()=>{
  for (const species of ['fox','raccoon']) {
    const g = createGame(undefined,species,{size:'small',seed:42,generatorVersion:GENERATOR_VERSION});
    Object.assign(g.h,g.scribe.tiles[2]);
    assert.equal(g.scribe.read,false);
    assert.equal(promptFor(g)?.entity==='tile',species==='raccoon');
  }
});

test('R requires explicit assignment, stores in place and withdraws once across reloads',()=>{
  const g = createGame(undefined,'raccoon');
  addStock(g,'wood',20);
  addStock(g,'chest',1);
  assert.ok(placeChest(g));
  const slot = g.pack.cells.findIndex(c=>c?.item==='wood');
  const home = launch(snapshot(g));
  home.press('KeyR');
  assert.equal(home.mode(),'play');
  home.press('KeyB');
  home.click('chests');
  home.click('assignChest');
  const saved = home.read();
  assert.equal(saved.chests[0].personal,true);
  const away = launch({...saved,x:800});
  away.press('KeyR');
  away.click('deposit:wood:'+slot);
  away.click('take:0');
  const stored = away.read();
  const far = createGame(stored);
  assert.equal(stockCount(far,'wood'),0);
  assert.deepEqual(nearbyChests(far),[]);
  assert.equal(fixtureInfo(far,'workbench').nearby,0);
  const local = createGame({...stored,x:256});
  assert.equal(nearbyChests(local)[0].slots[0].count,20);
  assert.equal(fixtureInfo(local,'workbench').nearby,20);
  const back = launch(snapshot(local));
  back.press('KeyB');
  back.click('chests');
  back.click('take:0',true);
  assert.equal(stockCount(createGame(back.read()),'wood'),20);
  away.press('Escape');
  assert.equal(away.mode(),'play');
  const next = launch(stored);
  next.press('KeyR');
  next.click('take:0',true);
  const loaded = createGame(next.read());
  assert.equal(stockCount(loaded,'wood'),20);
  assert.equal(loaded.chests[0].slots[0],null);
  next.click('chests');
  next.click('chests');
  next.click('chestCraft');
  assert.equal(next.mode(),'pack');
});

test('changing the personal chest revokes the old binding and isolates remote actions',()=>{
  const g = createGame(undefined,'raccoon');
  addStock(g,'chest',2);
  assert.ok(placeChest(g));
  g.h.face = -1;
  assert.ok(placeChest(g));
  const app = {};
  const click = id=>editPack(g,app,id,false);
  click('chests');
  for (const chest of g.chests) {
    click('chest:'+chest.id);
    assert.ok(click('assignChest'));
    assert.deepEqual(g.chests.filter(c=>c.personal),[chest]);
  }
  app.remoteChest = true;
  for (const id of ['chest:1','assignChest','moveChest','renameChest','stash','stashMenu','craft','chestCraft']) {
    assert.equal(click(id),false);
    assert.equal(app.chestId,2);
    assert.ok(!app.movingChest && !app.stashMenu && !app.chestCraft && app.chestNameDraft==null);
  }
  g.chests[0].slots[0]={item:'wood',count:1};
  app.chestId = 1;
  assert.equal(click('lootAll'),false);
  const save = snapshot(g);
  save.chests[0].personal = true;
  assert.equal(createGame(save).chests.filter(c=>c.personal).length,1);
  g.h.species = 'fox';
  assert.equal(personalChest(g),undefined);
  const fox = launch(snapshot(g));
  fox.press('KeyR');
  assert.equal(fox.mode(),'play');
});

test('a full personal chest never spills over into another chest or consumes the cursor stack',()=>{
  const g = createGame(undefined,'raccoon');
  addStock(g,'chest',2);
  addStock(g,'wood',7);
  assert.ok(placeChest(g));
  g.h.face = -1;
  assert.ok(placeChest(g));
  const [remote,local] = g.chests;
  remote.personal = true;
  remote.x = 800;
  remote.slots = remote.slots.map(()=>({item:'stone',count:999}));
  const app = {remoteChest:true,chestOpen:true,chestId:remote.id};
  const slot = g.pack.cells.findIndex(c=>c?.item==='wood');
  assert.equal(editPack(g,app,'deposit:wood:'+slot,false,{shiftKey:true}),false);
  assert.equal(stockCount(g,'wood'),7);
  assert.ok(local.slots.every(c=>!c));
  assert.equal(editPack(g,app,'take:0',false),false);
  const loaded = createGame(snapshot(g));
  assert.equal(stockCount(loaded,'stone'),0);
  assert.equal(personalChest(loaded).slots[0].count,999);
  for (const flags of [{expedition:{}},{respawn:1},{noclip:true}]) {
    assert.equal(personalChest({...g,...flags}),undefined);
  }
});

const reward = g=>['plank','nail','silver'].map(item=>stockCount(g,item));
const claspText = 'А под ящиком — серебряная застёжка!';
function atDesk(seed,species='raccoon') {
  const g = createGame(undefined,species,{size:'small',seed,generatorVersion:GENERATOR_VERSION});
  Object.assign(g.h,g.scribe.desk);
  useScribe(g,'read');
  assert.equal(promptFor(g)?.entity,'dismantle');
  return g;
}

test('desk rewards depend on seed and species, with the clasp announced on E',()=>{
  for (const [seed,species,bonus] of [[0,'raccoon',0],[1,'raccoon',1],[1,'fox',0],[3,'raccoon',1],[4,'raccoon',0]]) {
    const g = atDesk(seed,species);
    tick(g,STEP,{press:true,use:true});
    for (let i=0;i<120 && (g.h.action || g.h.queue);i++) tick(g,STEP);
    assert.deepEqual(reward(g),[2,1,bonus],species+' seed '+seed);
    assert.equal(g.toast,bonus ? claspText : 'Доска ×2 · Гвозди ×1');
    assert.ok(g.scribe.dismantled);
  }
});

test('two free cells cannot split the clasp reward, retry after reload grants it exactly once',()=>{
  let g = atDesk(1);
  g.pack.cells = g.pack.cells.map(c=>c ?? {item:'stone',count:MAX_STACK});
  g.pack.cells.fill(null,-2);
  const before = structuredClone(g.pack.cells);
  assert.match(useScribe(g,'dismantle'),/нет места/);
  assert.deepEqual(g.pack.cells,before);
  assert.equal(g.scribe.dismantled,false);
  g = createGame(JSON.parse(JSON.stringify(snapshot(g))));
  Object.assign(g.h,g.scribe.desk);
  assert.match(useScribe(g,'dismantle'),/нет места/);
  g.pack.cells[g.pack.cells.length-3] = null;
  assert.equal(useScribe(g,'dismantle'),claspText);
  assert.deepEqual(reward(g),[2,1,1]);
  g = createGame(JSON.parse(JSON.stringify(snapshot(g))));
  Object.assign(g.h,g.scribe.desk);
  assert.equal(useScribe(g,'dismantle'),'Недоступно');
  assert.deepEqual(reward(g),[2,1,1]);
});
