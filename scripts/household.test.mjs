import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame,snapshot,promptFor,STEP,tick} from '../game/world.js';
import {addStock,stockCount,itemName} from '../game/inventory.js';
import {RECIPES} from '../game/craft.js';
import {stationNames} from '../game/workshop.js';
import {place} from '../game/grid.js';
import {editBlock} from '../game/terrain.js';
import {editPack} from '../game/pack-controls.js';
import {locateRecipe} from '../game/recipe-book.js';
import {decorAt} from '../game/decor.js';

const fresh=()=>{
  const g=createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9});
  Object.assign(g.h,{x:264,y:208,grounded:true});
  g.used=true;
  return g;
};
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const table=readFileSync(new URL('../work/tickets/recipes.md',import.meta.url),'utf8')
  .split('\n').filter(line=>/^\|R\d{3}\|/.test(line)).map(line=>line.split('|'));
const recipes=RECIPES.filter(r=>r.id>='R134'&&r.id<='R159');
function workshop(g,r){
  const station=Object.keys(stationNames).find(k=>stationNames[k]===r.station);
  if(station==='workbench')g.workbenches=[{x:248,y:208}];
  else if(station)g.stations=[{item:station,x:248,y:208}];
  g.knownRecipes.add(r.id);
}

test('R134–159 — партии, ингредиенты и станции из каталога',()=>{
  assert.equal(new Set(recipes.map(r=>r.id)).size,26);
  assert.equal(new Set(recipes.map(r=>r.output.item)).size,26);
  for(const {id,station,inputs,output} of recipes){
    const [,,name,place,bill]=table.find(row=>row[1]===id);
    assert.equal(station??'вручную',place,id);
    // The existing roof block is called Крыша in the inventory and Черепица in the catalogue.
    const label=itemName(output.item).toLowerCase();
    if (id==='R152') assert.equal(label,'крыша');
    assert.equal((id==='R152'?'черепица':label)+' ×'+output.count,name,id);
    assert.equal(inputs.map(i=>itemName(i.item).toLowerCase()+' ×'+i.count).join(' + '),bill,id);
  }
});

for(const r of recipes) test(r.id+' · '+itemName(r.output.item),()=>{
  let g=fresh();
  const item=r.output.item;
  workshop(g,r);
  g.pack.cells.fill(null);
  for(const {item,count} of r.inputs)assert.equal(addStock(g,item,count),count);
  const app={};
  editPack(g,app,'craft');
  app.selectedStation=r.station;
  locateRecipe(g,app,r.id);
  assert.ok(editPack(g,app,'make:'+r.id),app.packHint);
  assert.equal(stockCount(g,item),r.output.count);
  const material=({door:'doorBottom',slope:'slopeLeft'})[item]??item;
  const pos={x:288,y:192,layer:item==='wall'?'back':'front'};
  if(item==='shelf'||item==='frame')assert.ok(place(g.grid,288,192,'wall','back',g.map.baseAt).ok);
  if(item==='curtains'||item==='flowerBox')assert.ok(place(g.grid,304,192,'window','front',g.map.baseAt).ok);
  if(item==='vane'||item==='carpet'){
    pos.y=176;
    assert.ok(place(g.grid,288,192,item==='vane'?'roof':'floor','front',g.map.baseAt).ok);
  }
  const put=()=>editBlock(g,{...pos,place:true,material});
  assert.ok(put());
  assert.equal(stockCount(g,item),r.output.count-1);
  if(item==='sign')decorAt(g,pos.x,pos.y).text='У ручья';
  g=reload(g);
  if(item==='sign')assert.equal(decorAt(g,pos.x,pos.y).text,'У ручья');
  assert.equal(addStock(g,item,1),1);
  assert.equal(put(),null);
  assert.equal(stockCount(g,item),r.output.count);
  assert.ok(editBlock(g,pos));
  assert.equal(stockCount(g,item),r.output.count+1);
  assert.ok(put());
  g=reload(g);
  assert.equal(stockCount(g,item),r.output.count);
  assert.ok(editBlock(g,pos));
  assert.equal(stockCount(g,item),r.output.count+1);
});

test('R157 · после загрузки можно отдохнуть у поставленного костра',()=>{
  let g=fresh();
  addStock(g,'campfire',1);
  assert.ok(editBlock(g,{x:288,y:192,place:true,material:'campfire'}));
  g=reload(g);
  Object.assign(g.h,{x:296,y:208,hp:40});
  assert.equal(promptFor(g)?.type,'fire');
  tick(g,STEP,{press:true,use:true});
  for(let i=0;i<60;i++)tick(g,STEP);
  assert.equal(g.h.hp,100);
});

test('Фон с полкой нельзя снять отдельно, проект учитывает совместную установку',async()=>{
  const {previewBlueprint}=await import('../game/blueprint.js');
  const g=fresh();
  const pos={x:288,y:192,layer:'back'};
  const anchor={x:18,y:12};
  const plan={width:1,height:1,parts:[{item:'shelf',layer:'object',x:0,y:0}]};
  assert.equal(previewBlueprint(g,plan,anchor).conflicts.size,1);
  plan.parts.push({item:'wall',layer:'back',x:0,y:0});
  assert.equal(previewBlueprint(g,plan,anchor).conflicts.size,0);
  for(const item of ['wall','shelf'])addStock(g,item,1);
  assert.ok(editBlock(g,{...pos,place:true,material:'wall'}));
  assert.ok(editBlock(g,{...pos,layer:'front',place:true,material:'shelf'}));
  assert.equal(editBlock(g,pos),null);
  assert.equal(stockCount(g,'wall'),0);
  assert.ok(editBlock(g,{...pos,layer:'front'}));
  assert.ok(editBlock(g,pos));
  assert.equal(stockCount(g,'wall'),1);
});

test('Окно под ящиком можно снять, если рядом осталось второе',()=>{
  const g=fresh();
  addStock(g,'flowerBox',1);
  for(const y of [160,192])assert.ok(place(g.grid,288,y,'window','front',g.map.baseAt).ok);
  assert.ok(editBlock(g,{x:288,y:176,place:true,material:'flowerBox'}));
  assert.ok(editBlock(g,{x:288,y:160}));
  assert.equal(editBlock(g,{x:288,y:192}),null);
  assert.equal(stockCount(g,'window'),1);
});
