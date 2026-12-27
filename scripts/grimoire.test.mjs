import test from 'node:test';
import assert from 'node:assert/strict';
import { iceProgress, learnIce, learnAdvanced, drawGrimoire } from '../game/grimoire.js';
import { createBackpack } from '../game/backpack.js';
import { insert, stockCount, withdraw } from '../game/stock.js';
import { createProfessions } from '../game/professions.js';
import { CELL } from '../game/grid.js';

function readyGame() {
  const g={h:{x:0,y:0},knowsSpark:true,grimoire:true,knowsIce:false,sparkHits:10,
    professions:createProfessions(),knownRecipes:new Set(['R010']),newRecipes:new Set(),
    pack:createBackpack(),stations:[{item:'enchanting',x:0,y:0}]};
  g.professions.magic.xp=10;
  insert(g.pack,'crystal',4);
  insert(g.pack,'ice',2);
  return g;
}

test('Every independent prerequisite blocks learning without spending materials',()=>{
  const changes=[g=>g.knowsSpark=false,g=>g.grimoire=false,g=>g.sparkHits=9,
    g=>g.professions.magic.xp=9,g=>g.knownRecipes.clear(),g=>g.stations=[],
    g=>withdraw(g.pack,'crystal',3),g=>withdraw(g.pack,'ice',2)];
  for (const change of changes) {
    const g=readyGame(); change(g);
    const before=structuredClone(g);
    assert.equal(iceProgress(g).ready,false);
    assert.equal(learnIce(g),false);
    assert.deepEqual(g,before);
    assert.ok(iceProgress(g).hint.length);
  }
});

test('Learning atomically consumes exactly two crystals and one ice, only once',()=>{
  const g=readyGame();
  assert.equal(learnIce(g),true);
  assert.equal(g.knowsIce,true);
  assert.equal(stockCount(g,'crystal'),2);
  assert.equal(stockCount(g,'ice'),1);
  assert.equal(learnIce(g),false);
  assert.equal(stockCount(g,'crystal'),2);
  assert.equal(stockCount(g,'ice'),1);
  withdraw(g.pack,'crystal',2); withdraw(g.pack,'ice',1);
  g.stations=[];
  assert.equal(iceProgress(g).learned,true);
  assert.match(iceProgress(g).hint,/Изучено/);
});

test('Progress updates after spending and restoration, without repeating completed altar',()=>{
  const g=readyGame();
  withdraw(g.pack,'crystal',3);
  assert.match(iceProgress(g).hint,/кристаллы/);
  insert(g.pack,'crystal',1);
  assert.equal(iceProgress(g).ready,true);
  const restored=structuredClone(g);
  restored.stations[0].x=3*CELL+0.001;
  assert.equal(iceProgress(restored).prepared,true);
  assert.equal(learnIce(restored),false);
  assert.match(iceProgress(restored).hint,/Подойди/);
  restored.stations[0].x=3*CELL;
  assert.equal(learnIce(restored),true);
});

test('Progress directs a player with no table to its unlocked recipe and reserves',()=>{
  const g=readyGame(); g.stations=[];
  assert.match(iceProgress(g).hint,/4 доски, 2 золота, 2 кристалла/);
  assert.match(iceProgress(g).hint,/ещё 2 кристалла/);
  g.knownRecipes.clear();
  assert.match(iceProgress(g).hint,/Исследуй алтарь/);
});

test('Panel exposes close and learning controls within the game viewport',()=>{
  const g=readyGame(), app={hits:[],px:0,py:0};
  const b={w:512,h:288,p(){},r(){},shade(){}};
  const before=structuredClone(g);
  drawGrimoire(b,g,app);
  assert.deepEqual(app.hits.map(h=>h.id),['learn-ice','book-close']);
  assert.ok(app.hits.every(h=>h.x>=0 && h.y>=0 && h.x+h.w<=512 && h.y+h.h<=288));
  assert.deepEqual(g,before);
});

test('Advanced knowledge requires ice, book, table, and its own material costs',()=>{
  for (const [id,flag] of [['summon','knowsSummon'],['barrier','knowsBarrier'],['heal','knowsHeal'],['wind','knowsWind'],['earth','knowsEarth']]) {
    const g=readyGame();
    insert(g.pack,'fiber',2);
    insert(g.pack,'stone',4);
    assert.equal(learnAdvanced(g,id),false);
    g.knowsIce=true;
    g.grimoire=false;
    assert.equal(learnAdvanced(g,id),false);
    g.grimoire=true; g.stations[0].x=3*CELL+1;
    assert.equal(learnAdvanced(g,id),false);
    g.stations[0].x=0;
    if (id==='summon' || id==='wind') {
      withdraw(g.pack,'fiber',1);
      const before=structuredClone(g);
      assert.equal(learnAdvanced(g,id),false);
      assert.deepEqual(g,before);
      insert(g.pack,'fiber',1);
    }
    assert.equal(learnAdvanced(g,id),true);
    assert.equal(g[flag],true);
    assert.equal(stockCount(g,'crystal'),2);
    assert.equal(stockCount(g,'fiber'),id==='summon' || id==='wind' ? 0 : 2);
    assert.equal(stockCount(g,'stone'),id==='earth' ? 0 : 4);
    assert.equal(learnAdvanced(g,id),false);
    assert.equal(stockCount(g,'crystal'),2);
    assert.equal(learnAdvanced(g,'unknown'),false);
  }
});

test('Advanced panel presents all spells and close controls inside viewport',()=>{
  const g=readyGame(); g.knowsIce=true;
  const app={hits:[],px:0,py:0};
  const pixels=[];
  drawGrimoire({w:512,h:288,p(x,y){pixels.push([x,y]);},r(){},shade(){}},g,app);
  assert.deepEqual(app.hits.map(h=>h.id),['learn-summon','learn-barrier','learn-heal','learn-wind','learn-earth','book-close']);
  assert.ok(app.hits.every(h=>h.x>=0 && h.y>=0 && h.x+h.w<=512 && h.y+h.h<=288));
  assert.ok(pixels.every(([x,y])=>x>=16 && x<496 && y>=12 && y<276));
  for (const [index,hit] of app.hits.entries())
    for (const other of app.hits.slice(index+1))
      assert.ok(hit.x+hit.w<=other.x || other.x+other.w<=hit.x || hit.y+hit.h<=other.y || other.y+other.h<=hit.y);
});

test('Earth rejects missing stone atomically and refreshes inventory discovery on success',()=>{
  const g=readyGame(); g.knowsIce=true;
  insert(g.pack,'stone',3);
  const before=structuredClone(g);
  assert.equal(learnAdvanced(g,'earth'),false);
  assert.deepEqual(g,before);
  insert(g.pack,'stone',2);
  assert.equal(learnAdvanced(g,'earth'),true);
  assert.equal(stockCount(g,'stone'),1);
  assert.equal(stockCount(g,'crystal'),2);
  assert.equal(g.knowsEarth,true);
  assert.ok(g.knownRecipes.has('R003'));
});
