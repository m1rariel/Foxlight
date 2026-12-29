import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP } from '../game/world.js';
import { editBlock } from '../game/terrain.js';
import { place, mine } from '../game/grid.js';
import { addStock } from '../game/inventory.js';
import { tickCaveLife } from '../game/cave-life.js';
import { plantSources } from '../game/light-sources.js';
import { creature } from '../game/encounters.js';

const world=(seed=42,size='small',generatorVersion=8)=>createGame(undefined,'fox',{size,seed,generatorVersion});
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function room(id) {
  const g=world();
  g.used=true;
  Object.assign(g.h,{x:264,y:208});
  g.slimes=[];
  g.caveLife=[{id,x:296,y:196,dir:-1}];
  return g;
}
function torch(g,x){
  addStock(g,'torch',1);
  assert.ok(editBlock(g,{x,y:192,place:true,material:'torch'}));
}
test('new maps have all four residents with no migration into older saves',()=>{
  for(const size of ['small','medium','large']) for(const seed of [0,1,42,147,174365,999999]){
    const g=world(seed,size);
    g.used=true;
    assert.deepEqual(g.caveLife.map(m=>m.id),['shade','eater','moth','watcher']);
    for(const m of g.caveLife){
      assert.equal(g.map.baseAt(m.x,m.y,'front'),null);
      if(m.id==='watcher'||m.id==='moth')assert.equal(g.map.biomeAt(m.x,m.y),m.id==='moth'?'crystal':'depths');
      else assert.equal(g.map.biomeAt(m.x,0),'valley');
    }
    assert.deepEqual(reload(g).caveLife.map(m=>m.x),g.caveLife.map(m=>m.x));
    const old=snapshot(g);
    delete old.caveLife;
    assert.equal(createGame(old).caveLife.length,0);
  }
  assert.equal(world(42,'small',7).caveLife.length,0);
});
test('shade retreats from a lit torch and approaches the hero again after removal',()=>{
  const g=room('shade'),m=g.caveLife[0];
  tickCaveLife(g,STEP);
  assert.ok(m.x<296);
  torch(g,240);
  tickCaveLife(g,STEP);
  assert.equal(m.mode,'retreat');
  assert.ok(m.x>296);
  assert.ok(editBlock(g,{x:240,y:192}));
  tickCaveLife(g,STEP);
  assert.equal(m.mode,'approach');
});
test('a light eater extinguishes a placed torch for five seconds including a reload',()=>{
  let g=room('eater');
  torch(g,288);
  tickCaveLife(g,STEP);
  assert.equal(g.decor[0].out,5);
  for(let i=0;i<120;i++)tickCaveLife(g,STEP);
  g=reload(g);
  for(let i=0;i<479;i++)tickCaveLife(g,STEP);
  assert.ok(g.decor[0].out>0);
  tickCaveLife(g,STEP);
  assert.equal(g.decor[0].out,undefined);
  assert.equal(g.decor.length,1);
});
test('the moth turns after its only light is relocated',()=>{
  const g=room('moth'),m=g.caveLife[0];
  m.x=269;
  torch(g,240);tickCaveLife(g,STEP);
  assert.equal(m.dir,-1);
  assert.ok(editBlock(g,{x:240,y:192}));
  torch(g,288);tickCaveLife(g,STEP);
  assert.equal(m.dir,1);
});
test('a lit watcher stands still until a shadow crosses it',()=>{
  const g=room('watcher'),m=g.caveLife[0];
  torch(g,240);
  tickCaveLife(g,STEP);
  assert.equal(m.mode,'still');
  assert.equal(m.x,296);
  g.h.x=322;
  place(g.grid,272,192,'stone','front',g.map.baseAt);
  tickCaveLife(g,STEP);
  assert.ok(m.x>296);
  mine(g.grid,272,192,'front',g.map.baseAt);
  tickCaveLife(g,STEP);
  assert.equal(m.mode,'still');
});
test('all six fungi cross the same visible light boundary without changing species',()=>{
  const g=world(),light=plantSources(g,-3000,1600,0,400)[0];
  assert.ok(light);
  const ids=['amanita','snail','jelly','mantis','mole','puffball'];
  g.slimes=ids.map(id=>creature(id,light[0]+1,light[1]+10,'mushroom'));
  tickCaveLife(g,STEP);
  assert.ok(g.slimes.every(m=>m.plantLit));
  for(const m of g.slimes) m.y-=90;
  tickCaveLife(g,STEP);
  assert.ok(g.slimes.every(m=>m.plantLit===false));
  assert.deepEqual(g.slimes.map(m=>m.id),ids);
});
