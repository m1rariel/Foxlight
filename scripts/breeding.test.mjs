import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, tick, STEP, promptFor, snapshot} from '../game/world.js';
import {addStock, stockCount, quickItem} from '../game/inventory.js';
import {editPack, selectSlot} from '../game/pack-controls.js';
import {makeFixture} from '../game/craft.js';
import {placeWorkbench, placeStation} from '../game/chest-placement.js';
import {locateRecipe} from '../game/recipe-book.js';
import {plotPrompt, tend, growPlots} from '../game/garden.js';
import {growthFor, hybrids, cross} from '../game/seeds.js';
import {workshopIcons} from '../game/workshop-art.js';
import {craftIcon} from '../game/discovery-art.js';
import {paintObjects} from '../game/props.js';
import {Screen} from '../game/art.js';
import {walkingRate} from '../game/vitals.js';

const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const world=()=>createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:9});
const stand=(g,x,y=g.map.ground(x))=>Object.assign(g.h,{x,y,vx:0,vy:0,grounded:true});
const use=g=>act(g,{use:true});
function act(g,input) {
  tick(g,STEP,{press:true,...input});
  for(let i=0;i<65;i++)tick(g,STEP);
}
function hold(g,item,index=7) {
  const app={};
  editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
  assert.equal(app.packSelection?.item,item);
  assert.ok(editPack(g,app,'slot'+index));
  assert.ok(selectSlot(g,app,index));
  assert.equal(quickItem(g,g.quickSlot),item);
}

function garden() {
  const g=world();
  addStock(g,'wood',5);
  addStock(g,'stone',2);
  assert.ok(makeFixture(g,'workbench') && placeWorkbench(g));
  assert.ok(makeFixture(g,'hoe'));
  const bank=g.workshopSites.find(s=>s.item==='mintSeeds');
  stand(g,bank.x,bank.y);
  assert.equal(promptFor(g)?.entity,bank);
  use(g);
  assert.equal(stockCount(g,'mintSeeds'),1);
  hold(g,'hoe',6);
  for(const x of [1752,1768]) {
    stand(g,x);
    act(g,{attack:true,aim:x+20});
    assert.ok(g.plots.some(p=>p.x===x+16),g.toast);
  }
  return g;
}

function plant(g,index,kind) {
  const plot=g.plots[index];
  stand(g,plot.x,plot.y);
  if(kind==='crop')assert.ok(selectSlot(g,{},3));
  else hold(g,kind+'Seeds');
  assert.equal(promptFor(g)?.kind,kind);
  use(g);
  assert.equal(plot.kind,kind,g.toast);
}
function pick(g,index) {
  const plot=g.plots[index];
  stand(g,plot.x,plot.y);
  assert.equal(promptFor(g)?.entity,plot);
  use(g);
  assert.equal(plot.kind,null,g.toast);
}
test('#626 · from the mint bank through both branches to a stable star flower, four brews and reload',()=>{
  let g=garden();
  plant(g,0,'crop');
  plant(g,1,'mint');
  assert.equal(stockCount(g,'mintSeeds'),0);
  for(let i=0;i<10/STEP;i++)tick(g,STEP);
  assert.match(plotPrompt(g,g.plots[0]).label,/ждать .*Заряница/);
  g=reload(g);
  for(let i=0;i<3/STEP;i++)tick(g,STEP);
  assert.match(plotPrompt(g,g.plots[0]).label,/Семена заряницы/);
  pick(g,0);
  assert.equal(stockCount(g,'dawnBloomSeeds'),1);
  assert.equal(g.knownRecipes.has('R244'),false);
  plant(g,0,'dawnBloom');
  growPlots(g,14);
  pick(g,1);
  assert.equal(stockCount(g,'moonBellSeeds'),1);
  assert.equal(stockCount(g,'mintSeeds'),1);
  plant(g,1,'crop');
  growPlots(g,9);
  pick(g,0);
  assert.equal(stockCount(g,'sunBloomSeeds'),1);
  assert.ok(g.knownRecipes.has('R244'));
  pick(g,1);
  assert.equal(stockCount(g,'sunBloomSeeds'),1);
  plant(g,0,'moonBell');
  plant(g,1,'sunBloom');
  growPlots(g,16);
  g=reload(g);
  pick(g,1);
  pick(g,0);
  assert.equal(stockCount(g,'starBloomSeeds'),1);
  plant(g,0,'starBloom');
  growPlots(g,20);
  pick(g,0);
  for(const kind of hybrids) {
    assert.equal(stockCount(g,kind.id),1);
    assert.equal(stockCount(g,kind.seed),1);
    assert.ok(g.knownRecipes.has(kind.recipe));
  }
  plant(g,1,'starBloom');
  g=reload(g);
  assert.equal(g.plots[1].kind,'starBloom');
  assert.equal(stockCount(g,'starBloomSeeds'),0);
  growPlots(g,20);
  pick(g,1);
  assert.equal(stockCount(g,'starBloomSeeds'),1);
  assert.equal(stockCount(g,'starBloom'),2);
  assert.deepEqual(g.crops,[-1,-1,-1]);
  stand(g,256,208);
  g.h.face=-1;
  for(const [item,n] of Object.entries({wood:6,stone:8,sand:4,plank:4,copper:1}))addStock(g,item,n);
  assert.ok(makeFixture(g,'furnace') && placeStation(g,'furnace'));
  for(let i=0;i<2;i++)assert.ok(makeFixture(g,'glass') && makeFixture(g,'vial'));
  assert.ok(makeFixture(g,'alchemy'));
  stand(g,264,208);
  assert.ok(placeStation(g,'alchemy'));
  g=reload(g);
  for(const [id,item,stat,amount] of [
    ['R244','healingPotion','hp',20],['R245','clarityPotion','mana',3],
    ['R246','staminaPotion','stamina',3],['R247','windPotion'],
  ]){
    const app={chestOpen:true,chestCraft:true,selectedStation:'алхимический стол'};
    locateRecipe(g,app,id);
    editPack(g,app,'recipe:'+id);
    assert.equal(app.recipeId,id);
    assert.ok(editPack(g,app,'make:'+id),app.packHint);
    assert.equal(stockCount(g,item),1);
    const bag={};
    editPack(g,bag,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
    if(stat)g.h[stat]=1;
    assert.ok(editPack(g,bag,'consume'),bag.packHint);
    assert.equal(stockCount(g,item),0);
    if(stat)assert.equal(g.h[stat],1+amount);
  }
  assert.equal(stockCount(g,'vial'),0);
  assert.equal(walkingRate(reload(g).h,true),1.1);
  assert.equal(stockCount(g,'starBloom'),1);
});

test('#626 · insufficient space preserves the entire cross, retry grants every reward once',()=>{
  const g=garden();
  plant(g,0,'crop');
  plant(g,1,'mint');
  growPlots(g,12);
  const plot=g.plots[1],target=promptFor(g),before=structuredClone(plot);
  const free=[];
  for(const [i,cell] of g.pack.cells.entries())if(!cell) {
    free.push(i);
    g.pack.cells[i]={item:'stone',count:999};
  }
  for(let i=0;i<2;i++)g.pack.cells[free.pop()]=null;
  const cells=structuredClone(g.pack.cells);
  use(g);
  assert.match(g.toast,/нет места/);
  assert.deepEqual(g.pack.cells,cells);
  assert.deepEqual(plot,before);
  assert.equal(g.professions.farming.xp,0);
  g.pack.cells[free.pop()]=null;
  pick(g,1);
  const xp=g.professions.farming.xp;
  assert.ok(xp>0);
  tend(g,target);
  for(const item of ['mint','mintSeeds','dawnBloomSeeds'])assert.equal(stockCount(g,item),1);
  assert.equal(g.professions.farming.xp,xp);
  assert.equal(g.plots[0].kind,'crop');
});

test('#626 · an empty seed stack, a changed belt and a replayed input cannot plant for free',()=>{
  const g=garden();
  stand(g,g.plots[0].x);
  hold(g,'mintSeeds');
  const stale=promptFor(g);
  assert.ok(selectSlot(g,{},3));
  tend(g,stale);
  assert.equal(stockCount(g,'mintSeeds'),1);
  assert.equal(g.plots[0].kind,null);
  assert.ok(selectSlot(g,{},7));
  use(g);
  assert.equal(g.plots[0].kind,'mint');
  assert.equal(quickItem(g,7),null);
  const other=g.plots[1];
  tend(g,{...stale,entity:other});
  assert.equal(other.kind,null);
  assert.equal(stockCount(g,'mintSeeds'),0);
  growPlots(g,12);
  tend(g,stale);
  assert.equal(g.plots[0].kind,'mint');
});

test('#626 · pairs are symmetric and choose a ripe neighbor, then the left one',()=>{
  const g=world();
  for(const {id,parents:[a,b]} of hybrids) {
    assert.equal(cross(a,b)?.id,id);
    assert.equal(cross(b,a)?.id,id);
    assert.equal(cross(a,a),undefined);
  }
  const center={kind:'dawnBloom',age:14,x:88,y:208};
  const left={kind:'crop',age:9,x:72,y:208};
  const right={kind:'mint',age:12,x:104,y:208};
  g.plots=[right,center,left];
  const label=()=>plotPrompt(g,center).label;
  assert.match(label(),/Семена солнцецвета/);
  left.age=8;
  assert.match(label(),/Семена лунника/);
  right.y-=16;
  assert.match(label(),/ждать/);
  left.x-=16;
  assert.doesNotMatch(label(),/ждать|Семена/);
});

test('#626 · occupied, restored and harvested plot keys cannot be reused for another crop',()=>{
  const g=garden();
  plant(g,0,'mint');
  g.cropSeq=0;
  plant(g,1,'crop');
  assert.notEqual(g.plots[0].key,g.plots[1].key);
  const duplicate=snapshot(g);
  duplicate.plots[1].key=duplicate.plots[0].key;
  assert.equal(createGame(duplicate).plots[1].kind,null);
  const old={...g.plots[0]};
  growPlots(g,12);
  pick(g,0);
  const saved=snapshot(g);
  saved.plots[0]=old;
  assert.equal(createGame(saved).plots[0].kind,null);
});

test('#626 · all flowers, seed pouches and ripe plants have distinct pixel silhouettes or colours',()=>{
  const icons=new Set(),ripe=new Set();
  for(const {id,seed} of hybrids) {
    for(const item of [id,seed]) {
      const rows=workshopIcons[item];
      assert.equal(rows.length,14);
      assert.ok(rows.every(row=>row.length===14));
      const b=new Screen(32,32);
      craftIcon(b,16,16,item);
      assert.ok(b.data.some(Boolean));
      icons.add(b.data.join(','));
    }
    const stages=new Set();
    for(const age of [0,growthFor(id)*.6,growthFor(id)]) {
      const b=new Screen(48,64);
      paintObjects(b,{nodes:[],plots:[{x:24,y:48,kind:id,age}],t:0,crops:[-1,-1,-1]},0);
      const frame=b.data.join(',');
      stages.add(frame);
      if(age===growthFor(id))ripe.add(frame);
    }
    assert.equal(stages.size,3);
  }
  assert.equal(icons.size,8);
  assert.equal(ripe.size,4);
});
