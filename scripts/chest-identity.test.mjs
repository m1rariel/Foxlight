import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,snapshot} from '../game/world.js';
import {nextFang} from '../game/fang.js';
import {editPack} from '../game/pack-controls.js';
import {take} from '../game/chest-transfer.js';
import {CHEST_SIZE} from '../game/chests.js';

const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function scene(){
  const g=createGame();
  g.used=true;
  const blade=nextFang(g),shown=nextFang(g);
  g.pack.cells[g.pack.cells.indexOf(null)]=blade;
  g.decor=[{x:0,y:32,item:'mannequin',display:shown}];
  const slots=Array(CHEST_SIZE).fill(null);
  const rare={item:'stone',count:1,instanceId:'rare',rarity:2};
  slots.splice(0,7,blade,shown,{item:'stone',instanceId:'bad',count:3,rarity:2},
    {item:'wood',instanceId:'missing-tier',count:1},rare,rare,{item:'wood',count:8});
  g.chests=[{id:1,x:344,y:208,slots}];
  g.h.x=344;g.h.y=208;
  const loaded=reload(g);
  assert.ok(loaded.used);
  assert.deepEqual(loaded.chests[0].slots,slots);
  assert.deepEqual(loaded.decor[0].display,shown);
  return loaded;
}
const panel=()=>({chestOpen:true,chestId:1});
test('loot all skips unsafe instances and moves valid rare items only once',()=>{
  const g=scene(),before=structuredClone(g.chests[0].slots);
  assert.ok(editPack(g,panel(),'lootAll'));
  const loaded=reload(g);
  assert.ok(loaded.used);
  assert.deepEqual(loaded.decor,g.decor);
  assert.deepEqual(loaded.pack.cells.find(c=>c?.instanceId==='rare'),before[4]);
  before[4]=before[6]=null;
  assert.deepEqual(loaded.chests[0].slots,before);
});
for(const method of ['take','shift','move','one','swap','reverse'])test('unsafe chest instances stay put on '+method,()=>{
  const g=scene(),before=snapshot(g);
  const free=g.pack.cells.indexOf(null),occupied=g.pack.cells.findIndex(c=>c?.item==='apple');
  assert.ok(occupied>=0);
  for(let i=0;i<4;i++){
    const app=panel(),from='take:'+i,to='deposit::'+free,full='deposit:apple:'+occupied;
    if(method==='take')assert.equal(take(g,g.chests[0],i),0);
    else if(method==='shift')assert.equal(editPack(g,app,from,false,{shiftKey:true}),false);
    else {
      editPack(g,app,method==='reverse'?full:from);
      assert.ok(app.packSelection);
      assert.equal(editPack(g,app,method==='reverse'?from:method==='swap'?full:to,method==='one'),false);
    }
  }
  assert.deepEqual(snapshot(g),before);
  assert.ok(reload(g).used);
});
