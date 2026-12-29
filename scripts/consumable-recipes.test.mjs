import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame,snapshot,promptFor,STEP,tick} from '../game/world.js';
import {addStock,stockCount,itemName} from '../game/inventory.js';
import {RECIPES,makeFixture} from '../game/craft.js';
import {stationNames} from '../game/workshop.js';

const fresh=()=>{
  const g=createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9});
  Object.assign(g.h,{x:264,y:208,grounded:true});
  g.used=true;
  return g;
};
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const table=readFileSync(new URL('../work/tickets/recipes.md',import.meta.url),'utf8')
  .split('\n').filter(line=>/^\|R\d{3}\|/.test(line)).map(line=>line.split('|'));
const recipes=RECIPES.filter(r=>r.id>='R124'&&r.id<='R133');
function workshop(g,r){
  const station=Object.keys(stationNames).find(k=>stationNames[k]===r.station);
  assert.ok(station==='kitchen'||station==='alchemy');
  g.stations=[{item:station,x:248,y:208}];
  g.knownRecipes.add(r.id);
}

test('R124–133 — партии, ингредиенты и станции из каталога',()=>{
  assert.equal(new Set(recipes.map(r=>r.id)).size,10);
  assert.equal(new Set(recipes.map(r=>r.output.item)).size,10);
  for(const {id,station,inputs,output} of recipes){
    const [,,name,place,bill]=table.find(row=>row[1]===id);
    assert.equal(station??'вручную',place,id);
    assert.equal(itemName(output.item).toLowerCase()+' ×'+output.count,name,id);
    assert.equal(inputs.map(i=>itemName(i.item).toLowerCase()+' ×'+i.count).join(' + '),bill,id);
  }
});

for(const r of recipes) test(r.id+' · '+itemName(r.output.item),()=>{
  const g=fresh();
  const item=r.output.item;
  workshop(g,r);
  g.pack.cells.fill(null);
  for(const {item,count} of r.inputs)assert.equal(addStock(g,item,count*5),count*5);
  const skill=r.id<'R129'?'alchemy':'cooking';
  assert.equal(makeFixture(g,item,5),false);
  g.professions[skill].xp=40;
  assert.ok(makeFixture(g,item,5));
  assert.equal(g.professions[skill].xp,65);
  for(const cost of r.inputs)assert.equal(stockCount(g,cost.item),0);
  assert.equal(stockCount(reload(g),item),5);
});

test('R032 → R033 → R128 · два сбора песка, стекло, флаконы и открытие ветра',()=>{
  let g=fresh();
  const site=g.workshopSites.find(s=>s.item==='sand');
  Object.assign(g.h,{x:site.x,y:site.y});
  for(let i=0;i<2;i++){
    assert.equal(promptFor(g)?.entity,site);
    tick(g,STEP,{press:true,use:true});
    for(let t=0;t<(i?1:53)/STEP;t++)tick(g,STEP,t>90&&t<51/STEP?{slash:true}:{});
    assert.equal(stockCount(g,'sand'),i+1);
  }
  Object.assign(g.h,{x:264,y:208});
  g.stations=[{item:'furnace',x:248,y:208}];
  addStock(g,'wood',2);
  assert.ok(makeFixture(g,'glass'));
  assert.equal(stockCount(g,'glass'),2);
  assert.ok(makeFixture(g,'vial'));
  g=reload(g);
  assert.equal(stockCount(g,'glass'),1);
  assert.equal(stockCount(g,'vial'),2);
  assert.ok(g.knownRecipes.has('R128'));
});
