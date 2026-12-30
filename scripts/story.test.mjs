import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, promptFor, snapshot } from '../game/world.js';
import { W,H } from '../game/art.js';
import { session } from '../game/session.js';
import { run, walk } from './material-route.mjs';
import { lightBeacon, use } from './finale-route.mjs';

const create=()=>createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9});
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function readClue(g) {
  walk(g,251);
  use(g,'keeperNote');
  assert.equal(g.keeperNoteRead,true);
  assert.match(g.toast,/Иди на восток к маяку\.\nДля огня нужны урожай, камень, древесина и искра/);
}
function talk(g) {
  walk(g,-145);
  for (let i=0;i<600;i++) run(g,1,{left:g.h.x>-236,slash:true});
  run(g,90);
  walk(g,g.recipeSites.villager.x);
  use(g,'villager');
  assert.match(g.toast,/затмения.*маяк.*на востоке/);
  assert.match(g.toast,/Покрасил стрелки/);
}

test('Read by the home, collect the four existing resources and light the beacon by normal input',()=>{
  const g=create();
  readClue(g);
  assert.deepEqual(g.bag.slice(),[0,0,0,0]);
  lightBeacon(g);
  readClue(g);
  assert.match(g.toast,/Маяк уже зажжён/);
  assert.ok(reload(g).lit);
});

test('The elder can be visited in either order, and the note can be reread after reloading',()=>{
  for (const elderFirst of [true,false]) {
    let g=createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9},{mode:0});
    if (elderFirst) {
      talk(g);
      assert.equal(g.keeperNoteRead,false);
      g=reload(g);
    }
    readClue(g);
    g=reload(g);
    assert.equal(g.keeperNoteRead,true);
    assert.match(promptFor(g)?.label,/Перечитать/);
    use(g,'keeperNote');
    assert.match(g.toast,/Иди на восток/);
    if (!elderFirst) talk(g);
    assert.equal(g.knownRecipes.has('R154'),false);
  }
});

test('E reads the legacy valley clue, saves it, and Q opens the quest book after reload',()=>{
  const g=createGame();
  walk(g,251);
  const key='foxlight.valley.v1';
  const files=new Map([[key,JSON.stringify(snapshot(g))]]);
  const storage={probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)};
  const start=()=>session({storage,sound:{enable(){},play(){}}});
  let app=start(), now=0;
  const frame=()=>app.frame(now+=80,W,H);
  frame();
  app.keyDown('KeyE');app.release('KeyE');
  for (let i=0;i<12;i++) frame();
  assert.equal(JSON.parse(files.get(key)).keeperNoteRead,true);
  app=start();
  frame();
  app.keyDown('KeyQ');app.release('KeyQ');frame();
  assert.equal(app.status().mode,'quest');
});

test('An old save with a lit beacon credits the objective on the first reading',()=>{
  const g=createGame({...snapshot(create()),lit:true,knowsSpark:true});
  assert.equal(g.keeperNoteRead,false);
  readClue(g);
  assert.match(g.toast,/Маяк уже зажжён/);
  assert.ok(g.lit);
});
