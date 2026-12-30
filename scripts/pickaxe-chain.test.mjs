import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { CELL, materialAt, mine, place } from '../game/grid.js';
import { stockCount, addStock, bindQuick, quickItem } from '../game/inventory.js';
import { selectSlot } from '../game/pack-controls.js';
import { RECIPES, makeFixture } from '../game/craft.js';
import { blockTarget, editBlock } from '../game/terrain.js';
import { placeWorkbench, placeStation } from '../game/chest-placement.js';
import { ORES } from '../game/ore-veins.js';
import { learnRecipe } from '../game/recipe-discovery.js';

// A production/selection chain, not a continuous traversal from spawn. Fixture
// preparation grants only fuel wood, clears local non-ore approaches, prepares
// a station floor and records the two explicitly allowed research discoveries.
// Every ore, metal, pickaxe and station is obtained with the real game rules.
test('#574: one v9/42 world progresses from starter to deep pickaxe through natural veins', () => {
  let g = createGame(undefined, 'fox', {size:'small', seed:42, generatorVersion:9});
  const at = (x,y) => materialAt(g.grid,x,y,'front',g.map.baseAt);
  const stand = (x,y) => Object.assign(g.h,{x,y,vx:0,vy:0,grounded:true});
  const select = item => {
    const slot=g.pack.cells.findIndex(c=>c?.item===item);
    assert.ok(slot>=0,item+' exists');
    assert.ok(bindQuick(g,9,{slot}));
    assert.ok(selectSlot(g,{},9));
    assert.equal(quickItem(g,g.quickSlot),item);
  };
  const load = item => {
    const chunks=JSON.stringify(g.grid.chunks);
    const amounts=Object.fromEntries([...ORES,'copper','tin','bronze','iron','silver','gold','cobalt','titanium','steel','deepAlloy'].map(id=>[id,stockCount(g,id)]));
    g=createGame(JSON.parse(JSON.stringify(snapshot(g))));
    assert.ok(g.used);
    assert.equal(JSON.stringify(g.grid.chunks),chunks,'mined terrain survives load');
    assert.equal(g.mapSpec.generatorVersion,9);
    assert.equal(quickItem(g,9),item,'belt binding survives load');
    assert.ok(selectSlot(g,{},9),'reselect saved belt binding after load');
    assert.equal(g.h.tool,1);
    assert.equal(g.h.seriesTool?.item,item==='pickaxe'?undefined:item);
    for(const [id,count] of Object.entries(amounts))assert.equal(stockCount(g,id),count,id+' survives load');
  };
  function candidate(material) {
    const m=g.map;
    for(let radius=0;radius<650;radius++)for(const x of [256-radius*CELL,256+radius*CELL]) {
      if(x<=m.west+CELL||x>=m.east-CELL)continue;
      for(let y=26*CELL;y<150*CELL;y+=CELL) {
        if(at(x,y)!==material||m.baseAt(x,y,'front')!==material)continue;
        for(const dx of [-CELL,CELL]) {
          const hx=x+dx;
          if(!at(hx,y+CELL)||ORES.includes(at(hx,y))||ORES.includes(at(hx,y-CELL)))continue;
          // Only the two body cells are cleared; the target and floor remain.
          mine(g.grid,hx,y,'front',m.baseAt);
          mine(g.grid,hx,y-CELL,'front',m.baseAt);
          stand(hx+CELL/2,y+CELL);
          return {x,y};
        }
      }
    }
    assert.fail('No untouched natural '+material);
  }
  function strike(target,success,material) {
    const before=stockCount(g,material);
    assert.equal(blockTarget(g,target)?.ok,success,material+' target permission');
    tick(g,STEP,{block:target});
    for(let i=0;i<128;i++)tick(g,STEP);
    if(success)assert.notEqual(at(target.x,target.y),material,material+' mined by actual input');
    else assert.equal(at(target.x,target.y),material,material+' refused by actual input');
    assert.equal(stockCount(g,material),before+(success?1:0));
    assert.ok(g.h.hp>0&&!g.respawn,'hero remains alive');
  }
  function gather(material,count,weak,strong) {
    const first=candidate(material);
    if(weak) {
      select(weak);load(weak);
      const chunks=JSON.stringify(g.grid.chunks);
      strike(first,false,material);
      assert.equal(editBlock(g,first),null,'direct edit also refuses weak pickaxe');
      assert.equal(JSON.stringify(g.grid.chunks),chunks);
    }
    select(strong);load(strong);
    strike(first,true,material);
    for(let i=1;i<count;i++)strike(candidate(material),true,material);
    const final=stockCount(g,material);
    load(strong);
    assert.equal(stockCount(g,material),final);
  }
  function home() { stand(608,208); }
  function craft(id,batches=1) {
    home();
    const recipe=RECIPES.find(r=>r.id===id);
    assert.ok(recipe,id);
    assert.ok(g.knownRecipes.has(id)||id==='R001',id+' learned naturally');
    const before=stockCount(g,recipe.output.item);
    for(let batch=0;batch<batches;batch++)
      assert.ok(makeFixture(g,recipe.output.item,1,id),id+' craft '+(batch+1));
    assert.equal(stockCount(g,recipe.output.item),before+recipe.output.count*batches,id+' output');
  }
  function install(id,item) {
    craft(id);
    for(let x=552;x<=680;x+=CELL) {
      stand(x,208);g.h.face=1;
      if(item==='workbench'?placeWorkbench(g):placeStation(g,item))return;
    }
    assert.fail('Could not install crafted '+item);
  }
  // Flat local workshop preparation. This does not put blocks in inventory.
  for(let x=528;x<=720;x+=CELL) {
    for(const y of [160,176,192])mine(g.grid,x,y,'front',g.map.baseAt);
    if(!at(x,208))assert.ok(place(g.grid,x,208,'stone','front',g.map.baseAt).ok);
  }
  assert.ok(addStock(g,'wood',100)); // Explicit fuel/handle fixture allowance.
  select('pickaxe');load('pickaxe');
  for(let i=0;i<18;i++)strike(candidate('stone'),true,'stone');
  install('R001','workbench');install('R003','furnace');
  gather('copperOre',10,null,'pickaxe');craft('R012',5);craft('R059');
  gather('tinOre',2,'pickaxe','gearR059');craft('R013');craft('R019');craft('R063');
  gather('ironOre',22,'gearR059','gearR063');craft('R014',11);
  install('R004','anvil');craft('R067');
  gather('silverOre',2,'gearR063','gearR067');craft('R015');
  gather('goldOre',2,'gearR063','gearR067');craft('R016');
  gather('cobaltOre',10,'gearR063','gearR067');craft('R017',5);
  craft('R029',2);craft('R020',2);
  assert.equal(RECIPES.find(r=>r.id==='R071').inputs.find(i=>i.item==='cobalt')?.count,1);
  craft('R071');
  gather('titaniumOre',12,'gearR067','gearR071');craft('R018',6);
  // Research/site approach itself is outside this isolated chain fixture.
  assert.ok(learnRecipe(g,'R011',false));
  assert.ok(learnRecipe(g,'R021',false));
  install('R011','forge');craft('R021',2);craft('R075');
  select('gearR075');load('gearR075');
  for(const material of ORES)strike(candidate(material),true,material);
  load('gearR075');
  // Switching back must enforce the selected tool even with all upgrades owned.
  gather('titaniumOre',1,'pickaxe','gearR075');
  for(const id of ['R059','R063','R067','R071','R075'])assert.equal(stockCount(g,'gear'+id),1);
  assert.equal(g.workbenches.length,1);
  assert.deepEqual(g.stations.map(s=>s.item).sort(),['anvil','forge','furnace']);
});
