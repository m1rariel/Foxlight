import test from 'node:test';
import assert from 'node:assert/strict';
import { text } from '../game/type.js';
import { recipeHint } from '../game/recipe-discovery.js';
import { session } from '../game/session.js';
import { createGame, snapshot } from '../game/world.js';
import { addStock, stockCount, itemName } from '../game/inventory.js';
import { editPack, recipePageEntries } from '../game/pack-controls.js';
import { searchBook, locateRecipe } from '../game/recipe-book.js';
import { RECIPES, STATIONS } from '../game/craft.js';
import { hud } from '../game/ui.js';
import { Screen, c } from '../game/art.js';
import { interfaceLayer } from '../game/ui-scale.js';

test('Atlas native input path: search, fence → nails → anvil, install, return, craft and reload',()=>{
  const g=createGame({...snapshot(createGame()),x:264,workbenches:[{x:248,y:208}],knownRecipes:['R150']});
  for(const [item,count] of [['stone',2],['plank',3],['iron',5]]) addStock(g,item,count);
  const key='foxlight.valley.v1';
  const saves=new Map([[key,JSON.stringify(snapshot(g))],['foxlight.active',key]]);
  const play=session({storage:{probe(){}, getItem:k=>saves.get(k), setItem:(k,v)=>saves.set(k,v)},
    sound:{enable(){},play(){}}});
  let now=0;
  const frame=()=>play.frame(now+=40);
  const press=(code,chars='')=>{play.keyDown(code,chars);play.release(code);frame()};
  function click(id) {
    for(let y=4;y<288;y+=8) for(let x=4;x<512;x+=8) {
      if(play.point(x,y)?.id!==id) continue;
      play.pointerDown(0,x,y,false,false);
      play.release(0);
      frame();
      return;
    }
    assert.fail('Missing hit '+id);
  }
  frame();
  press('KeyB');
  click('craft');
  click('recipes:stations');
  assert.equal(play.wheel(1),null);
  click('recipes:stations');
  assert.notEqual(play.wheel(1),null);
  frame(); click('recipes:prev');
  click('recipes:bench');
  click('recipes:search');
  // #505: a trackpad movement must not turn Cyrillic И into the B shortcut.
  press('Text','Щ');
  assert.equal(play.wheel(1),null);
  assert.equal(play.wheel(-1),null);
  press('KeyB','и');
  assert.equal(play.status().mode,'pack');
  press('Backspace');
  assert.equal(play.commandEnabled('Backspace'),true);
  press('Backspace');
  for(const char of 'заборр') press('Text',char);
  assert.equal(play.commandEnabled('Backspace'),true);
  press('Backspace');
  press('Enter');
  assert.equal(play.commandEnabled('Backspace'),false);
  click('recipe:R150');
  click('link:nail');
  click('link:anvil');
  click('make:R004');
  click('place:R004');
  press('Escape');
  click('make:R035');
  click('recipes:back');
  click('make:R150');
  click('recipes:clear');
  press('KeyB');
  assert.equal(play.status().mode,'play');
  play.save();
  const saved=JSON.parse(saves.get(key)), loaded=createGame(saved);
  assert.deepEqual(loaded.stations,[{item:'anvil',x:280,y:208}]);
  for(const [item,count] of [['iron',0],['stone',0],['plank',0],['nail',6],['fence',3]])
    assert.equal(stockCount(loaded,item),count,item);
  assert.equal(saved.recipeTrail,undefined);
});

test('Atlas links only to learned dependencies, preserves station and search and hides unknown names',()=>{
  const g=createGame(), app={mode:'pack'};
  const click=id=>editPack(g,app,id);
  const current=()=>recipePageEntries(g,app).current?.recipe.id;
  click('craft');
  searchBook(g,app,'забор');
  assert.equal(current(),undefined);
  g.knownRecipes.add('R150');
  assert.equal(current(),'R150');
  click('link:nail');
  click('link:chest');
  assert.equal(current(),'R150');
  assert.equal(app.recipeTrail.length,0);
  g.knownRecipes.add('R035');
  click('recipes:stations');
  click('station:1');
  click('link:nail');
  assert.equal(current(),'R035');
  assert.equal(app.selectedStation,null);
  assert.equal(app.recipeQuery,'');
  click('recipes:back');
  assert.equal(current(),'R150');
  assert.equal(app.selectedStation,'верстак');
  assert.equal(app.recipeQuery,'забор');
  click('chests');
  click('craft');
  assert.equal(app.recipeQuery,'');
  assert.equal(app.recipeTrail.length,0);
  assert.equal(app.selectedStation,null);
});

test('Atlas exposes each station and keeps linked controls disjoint for all known and hidden recipes',()=>{
  const g=createGame(), app={mode:'pack'};
  const screen=new Screen(512,288);
  const click=id=>editPack(g,app,id);
  const draw=()=>{
    hud(screen,g,0,app);
    for(const [index,a] of app.hits.entries()){
      assert.ok(a.x>=0 && a.y>=0 && a.x+a.w<=512 && a.y+a.h<=288,a.id);
      for(const b of app.hits.slice(index+1)) {
        assert.ok(a.x+a.w<=b.x || b.x+b.w<=a.x || a.y+a.h<=b.y || b.y+b.h<=a.y,a.id+' / '+b.id);
      }
    }
  };
  click('craft');
  for(const [index,station] of STATIONS.entries()){
    click('recipes:stations'); draw();
    assert.ok(app.hits.some(h=>h.id==='station:'+(index+1)));
    click('station:'+(index+1));
    const {entries}=recipePageEntries(g,app);
    assert.ok(entries.length && entries.every(i=>i.recipe.station===station));
  }
  click('recipes:stations');click('station:0');
  for(const known of [false,true]){
    g.knownRecipes=new Set(known?RECIPES.map(r=>r.id):[]);
    for(const r of RECIPES){
      locateRecipe(g,app,r.id);
      draw();
      if(!recipePageEntries(g,app).current.known)
        assert.ok(!app.hits.some(h=>/^(link:|make|place)/.test(h.id)));
      click('recipes:bag');draw();click('recipes:bag');
    }
  }
});

test('Returning to a chest after spending the wood keeps its preview without enabling a different craft',()=>{
  const g=createGame({...snapshot(createGame()),x:264,bag:[0,0,6,0],workbenches:[{x:248,y:208}]});
  const app={mode:'pack'}, click=id=>editPack(g,app,id);
  click('craft');
  click('recipes:ready');
  click('recipe:R002');
  click('link:workbench');
  assert.equal(click('makeWorkbench'),true);
  click('recipes:back');
  const {entries,current}=recipePageEntries(g,app);
  assert.equal(app.recipeFilter,'ready');
  assert.equal(current.recipe.id,'R002');
  assert.equal(current.missing,4);
  assert.ok(entries.some(i=>i.recipe.id==='R030'));
  assert.ok(entries.every(i=>i.ready));
  hud(new Screen(),g,0,app);
  assert.ok(app.hits.some(h=>h.id==='recipes:reveal'));
  assert.ok(!app.hits.some(h=>/^(make|place)/.test(h.id)));
  for(const id of ['make:R030','makeChest','placeChest']) assert.equal(click(id),false);
  click('recipes:reveal');
  assert.equal(app.recipeFilter,'all');
  assert.equal(recipePageEntries(g,app).current.recipe.id,'R002');
  assert.equal(stockCount(g,'wood'),2);
});

test('R155 shows the full bench clue beside the recipe list and the backpack',()=>{
  const g=createGame(),app={mode:'pack'};
  const lines=['Поставь верстак и поправь','скамью у плотника в пустыне'];
  assert.equal(lines.join(' '),recipeHint('R155'));
  editPack(g,app,'craft');
  locateRecipe(g,app,'R155');
  for(const left of [200,270]) {
    const actual=new Screen(),expected=new Screen();
    hud(actual,g,0,app);
    const mid=(left+492)/2;
    lines.forEach((s,i)=>text(expected,s,mid,192+i*12,'fff1c8',.5));
    for(let y=192;y<212;y++) for(let x=left;x<492;x++){
      const index=y*512+x;
      if(expected.data[index])assert.equal(actual.data[index],expected.data[index],x+','+y);
    }
    assert.ok(!app.hits.some(h=>/^(link:|make|place)/.test(h.id)));
    editPack(g,app,'recipes:bag');
  }
});

test('#503 · the last letter stays visible beside the clear button at every scale',()=>{
  const g=createGame(),app={mode:'pack',px:-1,py:-1};
  editPack(g,app,'craft');
  for(const scale of [80,90,100]){
    app.scale=scale;
    editPack(g,app,'recipes:search');
    searchBook(g,app,'Ш'.repeat(21)+'Я');
    const actual=new Screen(),expected=new Screen();
    interfaceLayer()(actual,app,b=>hud(b,g,0,app));
    interfaceLayer()(expected,{scale,hits:[]},b=>{
      text(b,'Ш'.repeat(21)+'Я',Math.floor((b.w-496)/2)+144,Math.floor((b.h-272)/2)+18,'ffcb62');
    });
    let count=0;
    for(let i=0;i<expected.data.length;i++)if(expected.data[i]===c('ffcb62')){
      assert.equal(actual.data[i],expected.data[i],[scale,i].join(' '));
      count++;
    }
    assert.ok(count>100);
    const hit=id=>app.hits.find(h=>h.id===id);
    const field=hit('recipes:search'),clear=hit('recipes:clear');
    assert.ok(field.x+field.w<=clear.x && clear.x+clear.w<=hit('chests').x);
    editPack(g,app,'recipes:clear');
    assert.equal(app.recipeQuery,'');
  }
});

test('#504 · material separators do not hide known recipes or reveal unknown ones',()=>{
  const g=createGame(),app={mode:'pack'};
  editPack(g,app,'craft');
  const finds=(query,r)=>{
    searchBook(g,app,query);
    return recipePageEntries(g,app).entries.some(info=>info.recipe.id===r.id);
  };
  const series=RECIPES.filter(r=>itemName(r.output.item).includes(' · '));
  assert.ok(series.length>0);
  for(const r of series){
    const name=itemName(r.output.item);
    assert.equal(finds(name,r),false);
    g.knownRecipes.add(r.id);
    assert.ok(finds(name,r),name);
    assert.ok(finds(name.replace(' · ','  ').toUpperCase(),r),name);
    assert.ok(finds(name.replace(' · ',' '),r),name);
    assert.ok(finds(name.replace(' · ','·'),r),name);
  }
  app.recipeFilter='ready';
  assert.equal(finds(itemName(series[0].output.item),series[0]),false);
});
