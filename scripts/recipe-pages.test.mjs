import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../game/world.js';
import { RECIPES, STATIONS, fixtureInfo } from '../game/craft.js';
import { editPack, markRecipesRead, recipePageEntries } from '../game/pack-controls.js';
import { Screen } from '../game/art.js';
import { chestWindow } from '../game/chest-ui.js';
import { insert } from '../game/stock.js';

const setup = () => {
  const g = createGame();
  g.knownRecipes = new Set(RECIPES.map(recipe => recipe.id));
  g.newRecipes = new Set(g.knownRecipes);
  return { g, app: { chestOpen:true, chestCraft:true, recipeFilter:'all', recipePage:0 } };
};
function buttons(g, app) {
  const hits = new Map();
  const b = new Screen(800,600);
  chestWindow(b, g, app, () => {}, (b, app, id, ...rect) => {
    hits.set(id, rect.slice(0,4));
    return 'fff1c8';
  }, () => {});
  return hits;
}

test('Recipe pages retain fixture controls and expose every catalog recipe once', () => {
  const { g, app } = setup();
  const seen = [];
  let first = buttons(g,app);
  assert.ok(first.has('makeWorkbench'));
  assert.ok(first.has('placeWorkbench'));
  assert.equal(first.has('makeChest'),false);
  editPack(g,app,'recipe:R002');
  first = buttons(g,app);
  assert.ok(first.has('makeChest'));
  assert.ok(first.has('placeChest'));
  assert.equal(first.has('makeWorkbench'),false);
  assert.equal(first.has('recipes:prev'),false);
  const { pages } = recipePageEntries(g,app);
  for (let page=0; page<pages; page++) {
    assert.equal(app.recipePage,page);
    const {entries,current} = recipePageEntries(g,app);
    assert.equal(entries.length,Math.min(6,RECIPES.length-page*6));
    assert.equal(current.recipe.id,page===0?'R002':entries[0].recipe.id);
    seen.push(...entries.map(info => info.recipe.id));
    editPack(g,app,'recipes:next',false);
  }
  const sorted=[...RECIPES].sort((a,b)=>STATIONS.indexOf(a.station)-STATIONS.indexOf(b.station));
  assert.deepEqual(seen,sorted.map(recipe=>recipe.id));
  assert.equal(new Set(seen).size,RECIPES.length);
  assert.deepEqual([...seen].sort(),RECIPES.map(recipe=>recipe.id).sort());
  assert.equal(seen[0],'R001');
  const groups=seen.map(id=>RECIPES.find(recipe=>recipe.id===id).station);
  assert.equal(new Set(groups).size,groups.filter((station,i)=>i===0||station!==groups[i-1]).length);
  assert.equal(app.recipePage,pages-1);
  assert.equal(buttons(g,app).has('recipes:next'),false);
});

test('Leaving a page marks only its known recipes read and filters reset the page', () => {
  const { g, app } = setup();
  g.knownRecipes.delete('R003');
  const firstPage=recipePageEntries(g,app).entries;
  editPack(g,app,'recipes:next',false);
  for(const info of firstPage) assert.equal(g.newRecipes.has(info.recipe.id),!info.known);
  assert.equal(g.newRecipes.has('R003'),true);
  const outgoing = recipePageEntries(g,app).entries;
  editPack(g,app,'recipes:bench',false);
  assert.equal(app.recipePage,0);
  for (const info of outgoing) assert.equal(g.newRecipes.has(info.recipe.id),!info.known);
  const viewed = recipePageEntries(g,app).entries;
  editPack(g,app,'pack',false);
  for (const info of viewed) if (info.known) assert.equal(g.newRecipes.has(info.recipe.id),false);
  app.chestOpen = false;
  const before = [...g.newRecipes];
  markRecipesRead(g,app);
  assert.deepEqual([...g.newRecipes],before);
});

test('Unknown, unselected and off-page recipes expose no crafting or placement action', () => {
  const {g,app}=setup();
  g.knownRecipes.delete('R003');
  const before=JSON.stringify(g.pack);
  assert.equal(editPack(g,app,'makeChest',false),false);
  assert.equal(editPack(g,app,'placeChest',false),false);
  assert.equal(buttons(g,app).has('makeChest'),false);
  while(!recipePageEntries(g,app).entries.some(info=>info.recipe.id==='R003')) {
    const page=recipePageEntries(g,app).page;
    editPack(g,app,'recipes:next',false);
    assert.equal(app.recipePage,page+1);
  }
  assert.equal(app.recipePage,recipePageEntries(g,app).pages-1);
  assert.equal(recipePageEntries(g,app).entries.at(-1).recipe.id,'R003');
  editPack(g,app,'recipe:R003');
  const hits=buttons(g,app);
  for(const id of ['make:R003','place:R003','makeWorkbench','placeWorkbench']) {
    assert.equal(hits.has(id),false);
    assert.equal(editPack(g,app,id,false),false);
  }
  assert.equal(editPack(g,app,'place:R030',false),false);
  assert.equal(JSON.stringify(g.pack),before);
});

test('Craft entry resets pagination and viewed recipes are acknowledged on departure', () => {
  const { g, app } = setup();
  editPack(g,app,'recipes:next',false);
  const visible = recipePageEntries(g,app).entries;
  editPack(g,app,'chests',false);
  for (const info of visible) assert.equal(g.newRecipes.has(info.recipe.id),false);
  app.recipePage = 40;
  editPack(g,app,'craft',false);
  assert.equal(app.recipePage,0);
  assert.equal(app.recipeFilter,'all');
  assert.equal(app.chestCraft,true);
});

test('Ready list acknowledges outgoing cards before a successful craft changes the list', () => {
  const { g, app } = setup();
  insert(g.pack,'wood',4);
  app.recipeFilter = 'ready';
  const visible = recipePageEntries(g,app).entries;
  assert.ok(visible.some(info => info.recipe.id === 'R001'));
  assert.equal(fixtureInfo(g,'workbench').ready,true);
  assert.equal(editPack(g,app,'makeWorkbench',false),true);
  for (const info of visible) assert.equal(g.newRecipes.has(info.recipe.id),false);
  assert.equal(fixtureInfo(g,'workbench').ready,false);
});

test('level five exposes five quantity buttons for the selected profession in both recipe layouts',()=>{
  for (const [id,skill] of [['R035','smithing'],['R124','alchemy'],['R129','cooking']]) {
    const {g,app}=setup();
    app.selectedStation=RECIPES.find(r=>r.id===id).station;
    editPack(g,app,'recipe:'+id);
    assert.equal(buttons(g,app).has('batch:1'),false);
    g.professions[skill].xp=40;
    for(const bag of [false,true]) {
      app.recipeBag=bag;
      const hits=buttons(g,app);
      const make=hits.get('make:'+id);
      assert.ok(make);
      let end=make[0];
      for(let n=1;n<=5;n++) {
        const [x,y,w,h]=hits.get('batch:'+n);
        assert.ok(x>=end && x+w<=make[0]+make[2] && y+h<make[1]);
        end=x+w;
        editPack(g,app,'batch:'+n);
        const {current}=recipePageEntries(g,app);
        assert.equal(current.batches,n);
        assert.equal(current.recipe.output.count,n*(id==='R035'?8:1));
      }
    }
  }
});

test('#415 · ready filter rechecks shared stock, free space and range on each page request',()=>{
  const {g,app}=setup();
  g.knownRecipes=new Set(['R001','R002']);
  app.recipeFilter='ready';
  const {x,y}=g.h;
  const slots=[{item:'wood',count:3},...Array(39).fill(null)];
  g.chests=[{id:1,x,y,slots},{id:2,x:x+16,y,slots}];
  g.workbenches=[{x,y}];
  const check=ids=>{
    const entries=recipePageEntries(g,app).entries;
    assert.deepEqual(entries.map(info=>info.recipe.id),ids);
    for(const info of entries)
      assert.deepEqual(info,fixtureInfo(g,info.recipe.output.item,1,info.recipe.id));
  };
  check([]);
  slots[0].count=6;
  check(['R001','R002']);
  g.workbenches[0].x+=80;
  check(['R001']);
  g.h.x+=200;
  check([]);
  g.h.x=x;
  g.pack.cells=g.pack.cells.map(()=>({item:'stone',count:999}));
  check([]);
  g.pack.cells[0]={item:'wood',count:4};
  check(['R001']);
  slots[0]=null;
  check(['R001']);
  g.pack.cells[0].count--;
  check([]);
});

test('#511 · page turns and selection in the read catalog need no supply scan',async()=>{
  const { navigateBook } = await import('../game/recipe-book.js');
  const { g, app } = setup();
  g.newRecipes.clear();
  const target = recipePageEntries(g,{...app,recipePage:1}).entries[0].recipe.id;
  Object.defineProperty(g,'bag',{get(){assert.fail('read inventory while browsing');}});
  navigateBook(g,app,'recipes:next');
  assert.equal(app.recipePage,1);
  navigateBook(g,app,'recipe:'+target);
  assert.equal(app.recipeId,target);
  navigateBook(g,app,'recipes:prev');
  assert.equal(app.recipePage,0);
  assert.equal(app.recipeId,null);
});

test('#513 · a recipe page checks nearby chests once and refreshes on the next request',()=>{
  const {g,app}=setup();
  let reads=0;
  const slots=[{item:'wood',count:6}];
  g.chests=[{id:1,x:g.h.x,y:g.h.y,get slots(){reads++;return slots;}}];
  const first=recipePageEntries(g,app);
  assert.equal(first.entries.length,6);
  assert.equal(reads,1);
  const wood=page=>page.entries.find(e=>e.recipe.id==='R001').costs.find(c=>c.item==='wood').nearby;
  assert.equal(wood(first),6);
  slots[0].count=3;
  assert.equal(wood(recipePageEntries(g,app)),3);
  assert.equal(reads,2);
  g.h.x+=200;
  assert.equal(wood(recipePageEntries(g,app)),0);
  assert.equal(reads,2);
});
