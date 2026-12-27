import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, STEP, snapshot, promptFor } from '../game/world.js';
import { selectSlot } from '../game/pack-controls.js';
import { stockCount } from '../game/inventory.js';
import { materialAt } from '../game/grid.js';
import { run, walk, act, craft } from './material-route.mjs';

const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const at=(g,x,y)=>materialAt(g.grid,x,y,'front',g.map.baseAt);

test('v7 small/156: mine cobalt and titanium, examine the buried forge, build R011 and reload',t=>{
  let g=createGame(undefined,'fox',{size:'small',seed:156,generatorVersion:7});
  assert.equal(g.h.x,256);
  const ruin=g.workshopSites.find(s=>s.item==='forgeRuin');
  assert.equal(ruin.x,200);
  assert.equal(ruin.y,1376);
  const count=id=>stockCount(g,id);
  const stores=()=>['wood','stone','cobaltOre','titaniumOre','cobalt','titanium','forge'].map(count);
  assert.deepEqual(stores(),[0,0,0,0,0,0,0]);
  assert.ok(!g.knownRecipes.has('R011'));
  const x=ruin.x;
  walk(g,x);
  const surface=g.h.y;
  const mined=[];
  function dig(px,py) {
    const id=at(g,px,py);
    if(!id)return;
    const n=count(id);
    act(g,px,py);
    if(id==='cobaltOre'||id==='titaniumOre') {
      assert.equal(g.map.baseAt(px,py,'front'),id);
      assert.equal(count(id),n+1);
      mined.push([id,px,py]);
    }
  }
  for(let step=0;step<130 && count('titaniumOre')<8;step++) {
    const y=g.h.y;
    assert.ok(g.h.grounded && y%16===0);
    if(y===ruin.y) {
      assert.ok(!g.knownRecipes.has('R011'));
      assert.equal(promptFor(g)?.entity,ruin);
      run(g,1,{press:true,use:true});run(g,90);
      assert.ok(g.knownRecipes.has('R011'));
    }
    // Open short horizontal headings in order from the shaft wall outward.
    if(y>=1008 || y%48===0)for(const dir of [-1,1]) {
      dig(x+dir*16,y-16);
      if(y>=1008)dig(x+dir*32,y-16);
    }
    if(count('titaniumOre')>=8)break;
    dig(x,y);
    assert.ok(g.h.y>y);
  }
  assert.ok(count('titaniumOre')>=8 && count('cobaltOre')>=4);
  const depth=g.h.y,bag=stores();
  g=reload(g);
  assert.deepEqual(stores(),bag);
  assert.ok(g.knownRecipes.has('R011'));
  for(const [,px,py] of mined)assert.equal(at(g,px,py),null);
  for(let step=0;g.h.y>surface && step<130;step++) {
    const y=g.h.y-16;
    act(g,x,y,'stone',true);
    assert.equal(g.h.y,y);
  }
  assert.equal(g.h.y,surface);
  walk(g,32);
  const tree=g.nodes.find(n=>n.kind==='tree' && n.x===32);
  for(let log=0;log<12;log++) {
    for(let frame=0;tree.respawn>0 && frame<55/STEP;frame++)run(g,1);
    assert.ok(selectSlot(g,{},2));
    assert.equal(promptFor(g,2)?.x,32);
    for(let i=0;i<3;i++){run(g,1,{press:true,attack:true});run(g,90);}
    assert.equal(count('wood'),log+1);
  }
  walk(g,264);craft(g,'R001',true);
  run(g,1,{left:g.workbenches[0].x>g.h.x,right:g.workbenches[0].x<g.h.x});run(g,20);
  craft(g,'R003',true);
  for(let i=0;i<2;i++)craft(g,'R017');
  for(let i=0;i<4;i++)craft(g,'R018');
  assert.equal(count('wood'),0);
  assert.equal(count('cobaltOre'),bag[2]-4);
  assert.equal(count('titaniumOre'),bag[3]-8);
  assert.equal(count('cobalt'),2);assert.equal(count('titanium'),4);
  const stone=count('stone');
  walk(g,272);run(g,1,{right:true});run(g,20);
  craft(g,'R011',true);
  g=reload(g);
  assert.equal(count('stone'),stone-8);
  assert.deepEqual(stores().slice(4),[0,0,0]);
  const forges=g.stations.filter(s=>s.item==='forge');
  assert.deepEqual(forges,[{item:'forge',x:296,y:208}]);
  assert.ok(g.stations.some(s=>s.item==='furnace'));
  assert.equal(g.workbenches.length,1);
  assert.ok(g.knownRecipes.has('R011'));
  t.diagnostic(JSON.stringify({depth,cobaltOre:bag[2],titaniumOre:bag[3],forge:forges[0],hp:g.h.hp}));
});
