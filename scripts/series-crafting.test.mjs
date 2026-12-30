import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame,snapshot } from '../game/world.js';
import { RECIPES } from '../game/craft.js';
import { editPack,selectSlot } from '../game/pack-controls.js';
import { itemName,addStock,stockCount,bindQuick } from '../game/inventory.js';
import { locateRecipe,recipePageEntries } from '../game/recipe-book.js';
import { gearItems } from '../game/gear.js';
import { series } from '../game/series.js';
import { armorPoints } from '../game/armor.js';
import { CHEST_SIZE } from '../game/chests.js';
import { deposit } from '../game/chest-transfer.js';
import { stationNames } from '../game/workshop.js';

const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const rows=readFileSync(new URL('./fixtures/recipes.md',import.meta.url),'utf8').split('\n')
  .filter(line=>/^\|R\d{3}\|/.test(line)).map(s=>s.split('|')).filter(([,id])=>id>='R039'&&id<='R123');

test('R039–123 have 85 distinct products, quantities, stations and prices from the design table',()=>{
  assert.equal(rows.length,85);
  assert.equal(new Set(rows.map(([,id])=>id)).size,85);
  const items=new Set();
  for(const [,id,name,station,bill] of rows){
    const matches=RECIPES.filter(r=>r.id===id);
    assert.equal(matches.length,1,id);
    const [{inputs,output,station:place}]=matches;
    assert.equal(station,place,id);
    assert.equal(output.count,1);
    assert.ok(gearItems[output.item],name);
    assert.equal(inputs.map(({item,count})=>itemName(item).toLowerCase()+' ×'+count).join(' + '),bill,id);
    items.add(output.item);
  }
  assert.equal(items.size,85);
});

test('every equipment recipe can be selected, paid for, equipped and reloaded independently',()=>{
  // Model an established workshop and known blueprints. Discovery paths are
  // covered separately in series-discovery, mint-ring-route and loadout-route.
  for(const [,id] of rows){
    let g=createGame();
    g.used=true;
    const recipe=RECIPES.find(r=>r.id===id),item=recipe.output.item;
    Object.assign(g.h,{x:264,y:208,grounded:true});
    const station=Object.keys(stationNames).find(k=>stationNames[k]===recipe.station);
    const at={x:248,y:208};
    if(station==='workbench')g.workbenches=[at];
    else g.stations=[{...at,item:station}];
    g.knownRecipes.add(id);
    for(const input of recipe.inputs)assert.equal(addStock(g,input.item,input.count),input.count);
    const app={};
    editPack(g,app,'craft');
    app.selectedStation=recipe.station;
    locateRecipe(g,app,id);
    const previous={R063:'gearR059',R067:'gearR063',R071:'gearR067',R075:'gearR071',
      R064:'gearR060',R068:'gearR064',R072:'gearR068',R076:'gearR072'}[id];
    if(previous){
      assert.equal(recipePageEntries(g,app).current.ready,false,id);
      assert.equal(editPack(g,app,'make:'+id),false,id);
      assert.equal(app.packHint,(series[item].kind==='axe'?'Нужен ':'Нужна ')+itemName(previous).toLowerCase());
      assert.equal(addStock(g,previous,1),1);
    }
    const {current}=recipePageEntries(g,app);
    assert.equal(current.recipe.id,id);
    assert.ok(current.ready,id);
    assert.ok(editPack(g,app,'make:'+id),id);
    assert.equal(editPack(g,app,'make:'+id),false);
    for(const cost of recipe.inputs)assert.equal(stockCount(g,cost.item),0,id);
    g=reload(g);
    assert.equal(stockCount(g,item),1,id);
    if(previous)assert.equal(stockCount(g,previous),1,id);
    const ui={packFilter:'equipment'},hand=gearItems[item].slots[0];
    editPack(g,ui,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
    assert.ok(editPack(g,ui,'wear:'+hand),id);
    g=reload(g);
    assert.equal(g.gear[hand],item,id);
    if(series[item]?.defense)assert.equal(armorPoints(g),series[item].defense,id);
    g.chests=[{x:232,y:208,id:1,slots:Array(CHEST_SIZE).fill(null)}];
    assert.equal(deposit(g,g.chests[0],item),1,id);
    assert.equal(g.gear[hand],undefined,id);
    assert.equal(armorPoints(g),0,id);
    assert.equal(reload(g).chests[0].slots[0].item,item,id);
  }
});

test('switching tools from the belt changes the actual weapon and leaves the shield in place',()=>{
  let g=createGame();
  g.used=true;
  const ui={};
  for (const [index,item] of ['gearR055','gearR078','gearR056'].entries()){
    addStock(g,item,1);
    const slot=g.pack.cells.findIndex(c=>c?.item===item);
    if(index===2){
      editPack(g,ui,'cell:'+slot);
      assert.ok(editPack(g,ui,'wear:offHand'));
    }else assert.ok(bindQuick(g,6+index,{slot}));
  }
  for (const [index,id] of [[6,'gearR055'],[7,'gearR078'],[6,'gearR055'],[0,'sword']]){
    assert.ok(selectSlot(g,ui,index));
    g=reload(g);
    assert.equal(g.gear.mainHand,id);
    assert.equal(g.gear.offHand,'gearR056');
    assert.equal(g.h.seriesWeapon?.item,index===6?id:undefined);
    assert.equal(g.h.seriesTool?.item,index===7?id:undefined);
  }
});

for (const [id,previous] of [['R063','gearR059'],['R064','gearR060']])
test(id+' · a nearby chest supplies the previous tool without consuming it',()=>{
  const g=createGame(),app={};
  Object.assign(g.h,{x:264,y:208,grounded:true});
  g.workbenches=[{x:248,y:208}];
  g.knownRecipes.add(id);
  addStock(g,'bronze',3);
  addStock(g,'wood',2);
  addStock(g,previous,1);
  const chest={x:232,y:208,id:1,slots:Array(CHEST_SIZE).fill(null)};
  g.chests=[chest];
  assert.equal(deposit(g,chest,previous),1);
  editPack(g,app,'craft');
  locateRecipe(g,app,id);
  chest.x=g.h.x+97;
  assert.equal(editPack(g,app,'make:'+id),false);
  assert.equal(stockCount(g,'bronze'),3);
  chest.x=g.h.x+96;
  assert.ok(editPack(g,app,'make:'+id));
  assert.equal(stockCount(g,'gear'+id),1);
  assert.equal(chest.slots[0].item,previous);
});
