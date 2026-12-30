import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { addStock, stockCount } from '../game/inventory.js';
import { CELL, place, materialAt } from '../game/grid.js';
import { editBlock, blockTarget, bucketTarget } from '../game/terrain.js';
import { decorFits, decorAt, decorDelta, signText, restoreDecor } from '../game/decor.js';
import { putDisplay, takeDisplay } from '../game/display.js';

const specs = [undefined, {seed:42,size:'small',generatorVersion:7}];
function game(spec) {
  const g = createGame(undefined, 'fox', spec);
  g.slimes = [];
  return g;
}
function near(g, x, y) { g.h.x = x - 24; g.h.y = y + 16; }
function wall(g,x,y) {
  assert.ok(place(g.grid,x,y,'stone','back',g.map.baseAt).ok);
}
function furnish(g, item, x = -80, y = 80) {
  if (item==='shelf') wall(g,x,y);
  assert.equal(addStock(g, item, 1), 1);
  near(g, x, y);
  assert.ok(editBlock(g, {x,y,material:item,place:true}), item);
  return decorAt(g, x, y);
}
const paint = (g,x,y,color='teal',texture='brick',layer='front') => {
  near(g,x,y);
  return editBlock(g,{x,y,material:'paint',place:true,layer,finish:{color,texture}});
};
const savedState = g => JSON.stringify({pack:g.pack,decor:g.decor,finishes:[...g.finishes],professions:g.professions});

for (const spec of specs) {
  const label = spec ? 'v7' : 'v1';
  test(label + ': each furnishing spends and refunds one item without granting mining XP', () => {
    for (const item of ['table','shelf','sign','rack','mannequin']) {
      const g = game(spec), before = structuredClone(g.professions);
      const d = furnish(g, item);
      assert.equal(stockCount(g,item), 0);
      assert.equal(g.decor.length, 1);
      assert.equal(materialAt(g.grid,d.x,d.y,'front',g.map.baseAt), null);
      assert.deepEqual(g.professions, before);
      assert.ok(editBlock(g,{x:d.x,y:d.y}));
      assert.equal(stockCount(g,item), 1);
      assert.equal(g.decor.length, 0);
      assert.equal(editBlock(g,{x:d.x,y:d.y}), null);
      assert.deepEqual(g.professions, before);
    }
  });

  test(label + ': paint changes one surface and layer, rejects repeats and invalid choices atomically', () => {
    const g = game(spec), x=-80, y=80;
    for (const [u,layer] of [[x,'front'],[x+CELL,'front'],[x,'back']])
      assert.ok(place(g.grid,u,y,'stone',layer,g.map.baseAt).ok);
    addStock(g,'paint',3);
    const before = structuredClone(g.professions);
    assert.ok(paint(g,x,y));
    assert.deepEqual([...g.finishes.values()], [{x,y,layer:'front',color:'teal',texture:'brick'}]);
    assert.equal(stockCount(g,'paint'), 2);
    assert.equal(g.finishes.has([x+CELL,y,'front'].join(',')), false);
    assert.equal(g.finishes.has([x,y,'back'].join(',')), false);
    const state=savedState(g);
    for (const [color,texture] of [['teal','brick'],['purple','brick'],['red','unknown']]) {
      assert.equal(paint(g,x,y,color,texture), null);
      assert.equal(savedState(g),state);
    }
    assert.equal(paint(g,x+CELL*2,y), null, 'empty air cannot be painted');
    assert.ok(paint(g,x,y,'red','boards'));
    assert.equal(stockCount(g,'paint'), 1);
    assert.equal(g.finishes.get([x,y,'front'].join(',')).color,'red');
    near(g,x,y);
    assert.ok(editBlock(g,{x,y}));
    assert.equal(g.finishes.has([x,y,'front'].join(',')),false);
    const loaded=createGame(JSON.parse(JSON.stringify(snapshot(g))));
    assert.ok(loaded.used);
    assert.equal(loaded.finishes.size,0);
    assert.equal(materialAt(loaded.grid,x,y,'back',loaded.map.baseAt),'stone');
    assert.deepEqual(g.professions,before, 'redecorating or removing a placed wall cannot farm mining XP');
  });

  test(label + ': furniture, sign text, both finishes and displayed instance survive world reload', () => {
    const g = game(spec);
    const sign = furnish(g,'sign',-160,64);
    sign.text=signText('Дом лиса! <script> ♥ 2026');
    const rack = furnish(g,'rack',-128,80);
    const mannequin = furnish(g,'mannequin',-96,80);
    furnish(g,'table',-48,80);
    furnish(g,'shelf',0,80);
    const sword=g.pack.cells.findIndex(c=>c?.item==='sword');
    assert.equal(putDisplay(g,rack,sword),true);
    const axe=g.pack.cells.findIndex(c=>c?.item==='axe');
    assert.equal(putDisplay(g,mannequin,axe),true);
    for (const layer of ['front','back']) assert.ok(place(g.grid,48,80,'stone',layer,g.map.baseAt).ok);
    addStock(g,'paint',2);
    assert.ok(paint(g,48,80));
    assert.ok(paint(g,48,80,'gold','boards','back'));
    const saved = JSON.parse(JSON.stringify(snapshot(g)));
    const loaded = createGame(saved);
    assert.equal(loaded.used,true);
    assert.deepEqual(decorDelta(loaded),decorDelta(g));
    assert.equal(loaded.pack.cells.some(c=>c?.item==='sword'),false);
    assert.equal(loaded.pack.cells.some(c=>c?.item==='axe'),false);
    for (const d of loaded.decor.filter(d=>d.display)) {
      const id=d.display.instanceId;
      assert.equal(takeDisplay(loaded,d),true);
      assert.equal(loaded.pack.cells.filter(c=>c?.instanceId===id).length,1);
      assert.equal(takeDisplay(loaded,d),false);
    }
    const again=createGame(JSON.parse(JSON.stringify(snapshot(loaded))));
    assert.equal(again.pack.cells.filter(c=>c?.instanceId==='starter:sword').length,1);
    assert.equal(again.decor.find(d=>d.item==='sign').text,sign.text);
  });
}

test('placement checks every cell of wide and tall decor, map bounds, grid alignment, water and existing fixtures', () => {
  const g=game();
  assert.equal(decorFits(g,'table',-80,80),true);
  for (const [item,x,y] of [['table',g.map.east-CELL,80],['rack',-80,g.map.top],['sign',-81,80],['sign',-80,81],['sign',Infinity,80],['unknown',-80,80]])
    assert.equal(decorFits(g,item,x,y),false);
  place(g.grid,-64,80,'stone','front',g.map.baseAt);
  assert.equal(decorFits(g,'table',-80,80),false,'second table cell occupied');
  place(g.grid,-80,64,'stone','front',g.map.baseAt);
  assert.equal(decorFits(g,'rack',-80,80),false,'upper rack cell occupied');
  const wet=game(); wet.water={cells:new Map([['-64,80',[-64,80]]])};
  assert.equal(decorFits(wet,'table',-80,80),false);
  for (const field of ['chests','stations','workbenches']) {
    const h=game(); wall(h,-80,80); h[field].push({x:-72,y:96});
    assert.equal(decorFits(h,'shelf',-80,80),false,field);
  }
  const table=furnish(game(),'table');
  const h=game(); wall(h,-64,80); h.decor=[table];
  assert.equal(decorFits(h,'shelf',-64,80),false);
  assert.equal(decorAt(h,-49,95),table);
  assert.equal(decorAt(h,-48,80),undefined);
  assert.equal(decorAt(h,-80,96),undefined);
});

test('#613 · both halves of a raised table are removable without intercepting the block above', () => {
  for (const x of [-76,-52]) {
    const g=game();
    furnish(g,'table');
    near(g,x,80);
    assert.equal(blockTarget(g,{x,y:73})?.ok,false);
    assert.deepEqual(bucketTarget(g,x,74),{x:Math.floor(x/CELL)*CELL,y:64});
    addStock(g,'stone',1);
    assert.ok(editBlock(g,{x,y:74,place:true,material:'stone'}));
    assert.equal(editBlock(g,{x,y:74}).material,'stone');
    assert.equal(g.decor.length,1);
    assert.equal(editBlock(g,{x,y:74}).material,'table');
    assert.equal(stockCount(g,'table'),1);
    assert.equal(g.decor.length,0);
  }
});

test('unavailable, distant, obstructed and overlapping placements preserve resources and XP', () => {
  const g=game(); near(g,-80,80);
  const before=savedState(g);
  assert.equal(editBlock(g,{x:-80,y:80,place:true,material:'table'}),null);
  assert.equal(savedState(g),before);
  addStock(g,'table',2);
  assert.equal(editBlock(g,{x:1000,y:80,place:true,material:'table'}),null);
  assert.equal(stockCount(g,'table'),2);
  place(g.grid,-96,64,'stone','front',g.map.baseAt);
  place(g.grid,-96,80,'stone','front',g.map.baseAt);
  assert.equal(blockTarget(g,{x:-80,y:80,place:true,material:'table'}).ok,false);
  assert.equal(stockCount(g,'table'),2);
  const h=game(); furnish(h,'table'); wall(h,-64,80); addStock(h,'shelf',1); near(h,-64,80);
  assert.equal(editBlock(h,{x:-64,y:80,place:true,material:'shelf'}),null);
  assert.equal(stockCount(h,'shelf'),1);
});

test('displayed furniture cannot be removed; full backpack refuses taking item and furnishing atomically', () => {
  const g=game(), d=furnish(g,'rack');
  const slot=g.pack.cells.findIndex(c=>c?.item==='sword');
  assert.equal(putDisplay(g,d,slot),true);
  assert.equal(editBlock(g,{x:d.x,y:d.y}),null);
  assert.equal(g.decor.length,1);
  g.pack.cells=g.pack.cells.map(c=>c??{item:'stone',count:999});
  const before=savedState(g);
  assert.equal(takeDisplay(g,d),false);
  assert.equal(editBlock(g,{x:d.x,y:d.y}),null);
  assert.equal(savedState(g),before);
  g.pack.cells[0]=null;
  assert.equal(takeDisplay(g,d),true);
  assert.equal(editBlock(g,{x:d.x,y:d.y}),null,'no room to refund the rack');
  g.pack.cells[1]=null;
  assert.ok(editBlock(g,{x:d.x,y:d.y}));
  assert.equal(stockCount(g,'rack'),1);
});

test('restore filters invalid decor, unsafe sign text, incompatible and duplicate displayed instances', () => {
  const g=game();
  const sword={item:'sword',count:1,instanceId:'starter:sword'};
  const external={item:'axe',count:1,instanceId:'external:1'};
  restoreDecor(g,{decor:[
    null,{x:-160,y:64,item:'unknown'}, {x:-159,y:64,item:'sign'},
    {x:-160,y:64,item:'sign',text:'<b>Дом</b> ♥\n'+ 'а'.repeat(100)},
    {x:-160,y:64,item:'shelf'},
    {x:-128,y:80,item:'rack',display:sword},
    {x:-96,y:80,item:'rack',display:external},
    {x:-64,y:80,item:'mannequin',display:external},
    {x:-32,y:80,item:'shelf',display:{...external,instanceId:'external:2'}},
  ],finishes:[{x:-80,y:80,layer:'front',color:'teal',texture:'brick'}]});
  assert.equal(g.decor.length,5);
  assert.equal(g.decor[0].text.length,32);
  assert.equal(/[<>♥\n]/.test(g.decor[0].text),false);
  assert.equal(g.decor.filter(d=>d.display).length,1);
  assert.equal(g.decor.find(d=>d.x===-96).display.instanceId,'external:1');
  assert.equal(g.finishes.size,0,'air finish rejected');
  assert.equal(takeDisplay(g,g.decor.find(d=>d.x===-96)),true);
  assert.equal(g.pack.cells.filter(c=>c?.instanceId==='external:1').length,1);
});

test('painting without paint, painting a structural fixture and placing furniture in the back layer leave state intact', () => {
  const g=game(), x=-80, y=80;
  assert.ok(place(g.grid,x,y,'stone','front',g.map.baseAt).ok);
  const before=savedState(g);
  assert.equal(paint(g,x,y),null);
  assert.equal(savedState(g),before);
  addStock(g,'paint',2);
  place(g.grid,x+CELL,y,'window','front',g.map.baseAt);
  const funded=savedState(g);
  assert.equal(paint(g,x+CELL,y),null);
  assert.equal(savedState(g),funded);
  near(g,-48,80);
  wall(g,-48,80);
  addStock(g,'shelf',1);
  const stocked=savedState(g);
  assert.equal(editBlock(g,{x:-48,y:80,place:true,material:'shelf',layer:'back'}),null);
  assert.equal(savedState(g),stocked);
});

test('decorDelta returns independent copies of finishes and displayed instance metadata', () => {
  const g=game(), d=furnish(g,'mannequin');
  const slot=g.pack.cells.findIndex(c=>c?.item==='sword');
  g.pack.cells[slot]={...g.pack.cells[slot],properties:[{id:'damage',value:10}],flags:{identified:true}};
  assert.equal(putDisplay(g,d,slot),true);
  const x=-48,y=80;
  place(g.grid,x,y,'stone','front',g.map.baseAt);
  addStock(g,'paint',1);
  assert.ok(paint(g,x,y));
  const delta=decorDelta(g);
  delta.decor[0].x+=CELL;
  delta.decor[0].display.properties[0].value=999;
  delta.decor[0].display.flags.identified=false;
  delta.finishes[0].color='red';
  assert.equal(d.x,-80);
  assert.equal(d.display.properties[0].value,10);
  assert.equal(d.display.flags.identified,true);
  assert.equal(g.finishes.get([x,y,'front'].join(',')).color,'teal');
});
