import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, STEP, snapshot, promptFor } from '../game/world.js';
import { selectSlot, editPack } from '../game/pack-controls.js';
import { stockCount, itemName } from '../game/inventory.js';
import { run, walk, act, craft } from './material-route.mjs';

test('from valley spawn: mine stone, harvest wood, craft only wood and reload both named stocks',()=>{
  let g=createGame();
  assert.equal(g.h.x,256);assert.equal(stockCount(g,'wood'),0);assert.equal(stockCount(g,'stone'),0);
  walk(g,264);
  // Two mined dirt cells form a real entrance; their own drops rebuild it.
  act(g,264,208);act(g,264,224);
  assert.equal(g.h.y,240);
  act(g,280,224);
  act(g,280,240);assert.equal(stockCount(g,'stone'),1);
  for(const y of [224,208]) {act(g,264,y,'dirt',true);assert.equal(g.h.y,y);}
  logs(g,6);
  assert.equal(stockCount(g,'stone'),1);
  walk(g,-32);
  craft(g,'R001',true);
  assert.equal(stockCount(g,'wood'),2);assert.equal(stockCount(g,'stone'),1);
  craft(g,'R030');
  assert.equal(stockCount(g,'wood'),1);assert.equal(stockCount(g,'stone'),1);assert.equal(stockCount(g,'plank'),2);
  g=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.deepEqual(['wood','stone','plank'].map(id=>[itemName(id),stockCount(g,id)]),[['Дерево',1],['Камень',1],['Доска',2]]);
  assert.equal(g.workbenches.length,1);
  assert.equal(g.h.hp,100);
});

function logs(g,count){
  walk(g,32);
  const tree=g.nodes.find(n=>n.kind==='tree'&&n.x===32);
  assert.ok(tree);
  for(let log=0;log<count;log++) {
    for(let t=0;tree.respawn>0&&t<55/STEP;t++)run(g,1);
    assert.equal(tree.respawn,0);
    assert.ok(selectSlot(g,{},2));assert.equal(promptFor(g,2)?.x,tree.x);
    for(let hit=0;hit<3;hit++){run(g,1,{press:true,attack:true});run(g,90);}
    assert.equal(stockCount(g,'wood'),log+1);
  }
}

test('ten harvested logs buy a placed bench and chest, nine leave five logs intact',()=>{
  for(const count of [9,10]){
    const g=createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:7});
    logs(g,count);
    walk(g,264);
    craft(g,'R001',true);
    const bench=g.workbenches[0];
    assert.equal(stockCount(g,'wood'),count-4);
    run(g,1,{left:bench.x>g.h.x,right:bench.x<g.h.x});run(g,20);
    const app={};
    editPack(g,app,'craft');
    editPack(g,app,'recipe:R002');
    assert.equal(app.recipeId,'R002');
    assert.equal(editPack(g,app,'makeChest'),count===10);
    assert.equal(editPack(g,app,'placeChest'),count===10);
    const loaded=createGame(JSON.parse(JSON.stringify(snapshot(g))));
    assert.deepEqual(loaded.workbenches,[bench]);
    assert.equal(loaded.chests.length,count===10?1:0);
    assert.equal(stockCount(loaded,'wood'),count===10?0:5);
    assert.equal(stockCount(loaded,'chest'),0);
  }
});
