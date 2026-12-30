import test from 'node:test';
import assert from 'node:assert/strict';
import { W,H,c,surface } from '../game/art.js';
import { RECIPES,fixtureInfo,makeFixture } from '../game/craft.js';
import { castFishing,tickFishing } from '../game/fishing.js';
import { addStock,bindQuick,stockCount } from '../game/inventory.js';
import { selectSlot } from '../game/pack-controls.js';
import { session } from '../game/session.js';
import { text } from '../game/type.js';
import { viewport } from '../game/viewport.js';
import { createGame,promptFor,snapshot,STEP } from '../game/world.js';
import { craft,logs,run,walk } from './material-route.mjs';

const rod='fishingRod';
const key='foxlight.world.v2';
const spec={size:'small',seed:42,generatorVersion:9};

function bindRod(g) {
  assert.ok(bindQuick(g,5,{slot:g.pack.cells.findIndex(c=>c?.item===rod)}));
}

function sessionAt(g) {
  bindRod(g);
  const save=snapshot(g);
  const files=new Map([[key,JSON.stringify(save)]]);
  const storage={probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)};
  const app=session({storage,sound:{enable(){},play(){}}});
  let time=0, pixels;
  function frame(n=1) {
    for (let i=0;i<n;i++) {
      const bytes=app.frame(time+=80,W,H);
      pixels=new Uint32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4);
    }
  }
  function keypress(id) {app.keyDown(id);app.release(id);}
  function click(x,y) {app.pointerDown(0,x,y,false,false);app.release(0);}
  const {x,y}=viewport(createGame(save));
  const aim={x:2024-x,y:162-y};
  function load() {
    app.save();
    return createGame(JSON.parse(files.get(key)));
  }
  function choose(direction) {
    const expected=direction===1?'fishing-next':'fishing-prev';
    const x=W/2+(direction===1?98:-98), y=191;
    assert.equal(app.point(x,y)?.id,expected);
    click(x,y);
  }
  function label(str,x,y,color) {
    const ink=c(color);
    const expected=surface(W,H,b=>text(b,str,x,y,color,.5));
    for (const [i,pixel] of expected.data.entries())
      if (pixel===ink) assert.equal(pixels[i],ink,str);
  }
  function hook() {
    click(aim.x,aim.y);
    frame(27);
    click(aim.x,aim.y);
    frame();
  }
  frame();
  keypress('Digit6');
  frame();
  return {app,aim,frame,hook,click,choose,load,label,pixels:()=>pixels,keypress};
}

test('R174 costs two planks and two fiber and restores from a plank or a remembered first plank',()=>{
  const g=createGame(undefined,'fox',spec);
  g.workbenches=[{x:248,y:208}];
  assert.equal(fixtureInfo(g,rod).known,false);
  addStock(g,'fiber',2);
  assert.equal(fixtureInfo(g,rod).known,false);
  const recipe=RECIPES.find(recipe=>recipe.id==='R174');
  assert.equal(recipe.station,'верстак');
  assert.deepEqual(recipe.inputs,[{item:'plank',count:2},{item:'fiber',count:2}]);
  assert.deepEqual(recipe.output,{item:rod,count:1});
  addStock(g,'plank',2);
  assert.ok(g.newRecipes.has('R174'));
  const {knownRecipes,newRecipes,...oldPack}=snapshot(g);
  const fromPlank=createGame(oldPack);
  assert.ok(fromPlank.knownRecipes.has('R174'));
  assert.equal(fromPlank.newRecipes.has('R174'),false);
  fromPlank.workbenches[0].x+=200;
  assert.equal(makeFixture(fromPlank,rod),false);
  assert.equal(stockCount(fromPlank,'plank'),2);
  assert.equal(stockCount(fromPlank,'fiber'),2);
  fromPlank.workbenches[0].x-=200;
  assert.ok(makeFixture(fromPlank,rod));
  assert.equal(stockCount(fromPlank,'plank'),0);
  assert.equal(stockCount(fromPlank,'fiber'),0);
  assert.equal(stockCount(fromPlank,rod),1);
  const oldKnown=createGame({...snapshot(fromPlank),knownRecipes:['R168']});
  assert.equal(stockCount(oldKnown,'plank'),0);
  assert.ok(oldKnown.knownRecipes.has('R174'));
  assert.equal(oldKnown.newRecipes.has('R174'),false);
});

test('Gather, craft and walk to the lake, then use the belt and mouse to unlock rare fishing',()=>{
  const g=createGame(undefined,'fox',spec,{mode:0});
  logs(g,5);
  walk(g,56);
  const fiber=promptFor(g).entity;
  assert.equal(fiber.item,'fiber');
  run(g,1,{press:true,use:true});
  run(g,100);
  run(g,Math.ceil(fiber.cooldown/STEP)+1);
  run(g,1,{press:true,use:true});
  run(g,100);
  assert.equal(stockCount(g,'fiber'),2);
  walk(g,264);
  craft(g,'R001',true);
  assert.equal(g.knownRecipes.has('R174'),false);
  craft(g,'R030');
  assert.ok(g.newRecipes.has('R174'));
  craft(g,'R174');
  assert.deepEqual(['plank','fiber',rod].map(item=>stockCount(g,item)),[0,0,1]);
  walk(g,2000);

  const {app,aim,choose,click,frame,hook,keypress,label,load,pixels}=sessionAt(g);
  const choice=labelText=>label(labelText,W/2,193,'ffcb62');
  choice('Обычный');
  label('Редкий с ур. 2 · Легендарный с ур. 5',W/2,205,'fff1c8');
  choose(1);frame();
  choice('Обычный');
  hook();
  assert.equal(load().professions.fishing.xp,5);
  choose(1);frame();
  choice('Обычный');
  hook();
  assert.equal(load().professions.fishing.xp,10);
  assert.equal(stockCount(load(),'fish'),2);
  choose(1);frame();
  choice('Редкий');
  click(aim.x,aim.y);
  choose(-1); // An event queued behind the cast cannot change its mode.
  frame();
  choose(-1);frame(); // Nor can a click while the bobber is in the water.
  choice('Редкий');
  frame(25);
  click(aim.x,aim.y);
  frame();

  const start=W/2-50;
  for (let i=0;i<100;i++) {
    const data=pixels();
    const fish=data.subarray(60*W+start,60*W+start+102).indexOf(c('ffdb8a'));
    if (fish<0) break;
    const band=data.subarray(62*W+start,62*W+start+100);
    const first=band.indexOf(c('7d9a64')), last=band.lastIndexOf(c('7d9a64'));
    assert.ok(first>=0 && last>first);
    const offset=fish-(first+last)/2;
    const dir=offset<-2?'ArrowLeft':offset>2?'ArrowRight':null;
    if (dir) app.keyDown(dir);
    frame();
    if (dir) app.release(dir);
  }
  const caught=load();
  assert.equal(stockCount(caught,'rareFish'),1);
  assert.equal(caught.professions.fishing.xp,15);
  assert.equal(caught.fishing,undefined);
  app.keyDown('ArrowLeft');frame(2);app.release('ArrowLeft');
  frame(4);
  assert.ok(load().h.x<caught.h.x-1,'physical arrow still moves outside a fight');

  keypress('KeyQ');frame();
  assert.equal(app.status().mode,'quest');
  keypress('Tab');frame();
  label('Рыбалка · Редкий с ур. 2 · Легендарный с ур. 5',W/2,166,'fff1c8');
  keypress('Tab');frame();
  label('Собери припасы и зажги маяк справа',W/2,53,'fff1c8');
});

test('Hold and release the mouse to fatigue and reel in a legendary fish after reaching level five',()=>{
  const g=createGame(undefined,'fox',spec);
  Object.assign(g.h,{x:2000,y:160,grounded:true});
  addStock(g,rod,1);
  bindRod(g);
  assert.ok(selectSlot(g,{},5));
  for (let i=0;i<8;i++) {
    assert.ok(castFishing(g,{x:2024,y:162}));
    assert.equal(tickFishing(g,2.5,{press:true}),'caught');
  }
  assert.equal(g.professions.fishing.xp,40);
  const {app,aim,choose,frame,hook,label,load,pixels}=sessionAt(g);
  choose(-1);frame();
  label('Легендарный',W/2,193,'ffcb62');
  hook();
  const start=W/2-50;
  let held=false, pulled=false, eased=false;
  for (let i=0;i<185;i++) {
    const tension=pixels().subarray(60*W+start,60*W+start+102).indexOf(c('ffdb8a'));
    if (tension<0) break;
    if (!held && tension<60) {
      app.pointerDown(0,aim.x,aim.y,false,false);
      held=true;
      pulled=true;
    } else if (held && tension>=60) {
      app.release(0);
      held=false;
      eased=true;
    }
    frame();
  }
  app.release(0);
  assert.ok(pulled && eased);
  const caught=load();
  assert.equal(stockCount(caught,'legendaryFish'),1);
  assert.equal(caught.professions.fishing.xp,45);

  const lit=createGame({...snapshot(caught),lit:true,knowsSpark:true});
  assert.ok(lit.finale);
  const quest=sessionAt(lit);
  quest.keypress('KeyQ');quest.frame();
  quest.keypress('Tab');quest.frame();
  quest.label('Рыбалка · Редкий с ур. 2 · Легендарный с ур. 5',W/2,166,'fff1c8');
  quest.keypress('Tab');quest.frame();
  quest.label('Три руны маяка',W/2,46,'ffc967');
  quest.label('Местный мини-босс открывает красный портал',W/2,170,'fff2c5');
});
