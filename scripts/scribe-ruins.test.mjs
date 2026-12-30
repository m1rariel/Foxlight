import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, promptFor, tick, STEP } from '../game/world.js';
import { GENERATOR_VERSION, SIZES } from '../game/generator.js';
import { CELL, place } from '../game/grid.js';
import { blocked, solid } from '../game/terrain.js';
import { stockCount } from '../game/inventory.js';
import { MAX_STACK } from '../game/backpack.js';
import { restoreScribe, scribeDelta, scribePrompt, useScribe, paintScribe } from '../game/scribe-ruins.js';

function game(species='fox',seed=42,size='small') {
  return createGame(undefined,species,{size,seed,generatorVersion:GENERATOR_VERSION});
}
function reload(g) {
  const save = JSON.parse(JSON.stringify(snapshot(g)));
  const next = createGame(save);
  assert.ok(next.used);
  assert.deepEqual(next.scribe,g.scribe);
  return next;
}
function approach(g,p) {
  Object.assign(g.h,p);
  return scribePrompt(g);
}
function act(g,p) {
  const prompt = approach(g,p);
  assert.equal(prompt?.type,'scribe');
  assert.equal(prompt.slot,3);
  return useScribe(g,prompt.entity);
}
const loot = g => ['lens','plank','nail'].map(item=>stockCount(g,item));

test('first ruins have reachable desk and three slabs clear of old interactions', () => {
  for (const size of Object.keys(SIZES)) for (const seed of [0,42,147,999999]) {
    const g = game('raccoon',seed,size);
    const {desk,tiles,side} = g.scribe, cache = g.recipeSites.cache;
    assert.equal(tiles.length,3);
    assert.equal(approach(g,cache),null);
    assert.equal(promptFor(g)?.type,'blueprint');
    g.knownRecipes.add('R153');
    g.knowsSpark = true;
    assert.equal(promptFor(g)?.type,'grimoire');
    for (const [i,p] of [desk,...tiles].entries()) {
      assert.equal(p.x,desk.x+i*side*CELL);
      assert.ok(Math.abs(p.x-cache.x)<6*CELL);
      assert.ok(solid(g,p.x,p.y) && !blocked(g,p.x,p.y));
      if (i===0 || i===3) {
        assert.ok(approach(g,p));
        assert.equal(promptFor(g)?.entity,i===0?'read':'tile');
        for (const o of [g.greenPortal,...g.gates,...g.miniSites,...g.workshopSites].filter(Boolean))
          assert.ok(Math.abs(o.x-p.x)>22 || Math.abs(o.y-p.y)>18);
      } else assert.equal(approach(g,p),null);
    }
  }
});

test('E reaches both rewards with a green portal, flanking portals or no portal', () => {
  for (const [generatorVersion,seed] of [[9,42],[9,19],[7,42]]) {
    let g = createGame(undefined,'fox',{size:'small',seed,generatorVersion});
    if (seed===19) {
      // Load the crowded layout possible before #554, with gates on both sides.
      const save = snapshot(g);
      const x = 4488;
      Object.assign(save.gates.find(p=>p.room===128), {x,y:g.map.ground(x)});
      g = createGame(save);
      assert.ok(g.used);
      assert.equal(g.gates.find(p=>p.room===128).x,x);
    }
    const {desk,tiles} = g.scribe;
    if (seed===19) assert.ok(desk.x < g.recipeSites.cache.x && tiles[2].x > g.recipeSites.cache.x);
    else assert.equal(g.scribe.side,generatorVersion===9 ? -1 : 1);
    for (const entity of ['read','dismantle','tile']) {
      Object.assign(g.h,entity==='tile'?tiles[2]:desk);
      assert.equal(promptFor(g)?.entity,entity);
      tick(g,STEP,{press:true,use:true});
      for (let i=0;i<120 && (g.h.action || g.h.queue);i++) tick(g,STEP);
      assert.ok(!g.expedition);
    }
    assert.deepEqual(loot(reload(g)),[1,2,1]);
  }
});

test('inscription survives reload and dismantling, both rewards persist once', () => {
  let g = game();
  const {desk,tiles} = g.scribe, tile = tiles[2];
  assert.equal(approach(g,tile),null);
  assert.deepEqual(scribeDelta(g),{});
  assert.equal(act(g,desk),'Песок забился даже под третью плиту');
  g = reload(g);
  const dismantle = approach(g,desk).entity;
  act(g,desk);
  useScribe(g,dismantle);
  assert.deepEqual(loot(g),[0,2,1]);
  g = reload(g);
  assert.equal(approach(g,desk),null);
  act(g,tile);
  g = reload(g);
  assert.equal(approach(g,tile),null);
  assert.equal(approach(g,desk),null);
  assert.deepEqual(loot(g),[1,2,1]);
  assert.ok(!g.knownRecipes.has('R153') && !g.grimoire);
});

test('raccoon can take the lens first without consuming the inscription or desk', () => {
  let g = game('raccoon',147);
  const {desk,tiles} = g.scribe;
  act(g,tiles[2]);
  g = reload(g);
  assert.equal(approach(g,tiles[2]),null);
  assert.deepEqual(loot(g),[1,0,0]);
  assert.match(act(g,desk),/Песок/);
  act(g,desk);
  assert.deepEqual(loot(reload(g)),[1,2,1]);
});

test('full pack and one shared free cell leave both rewards intact for retry', () => {
  let g = game();
  const {desk,tiles} = g.scribe;
  g.pack.cells = g.pack.cells.map(c=>c ?? {item:'stone',count:MAX_STACK});
  act(g,desk);
  assert.match(act(g,tiles[2]),/нет места/);
  g.pack.cells[g.pack.cells.length-1] = null;
  assert.match(act(g,desk),/нет места/);
  assert.deepEqual(loot(g),[0,0,0]);
  g = reload(g);
  act(g,tiles[2]);
  assert.match(act(g,desk),/нет места/);
  const free = g.pack.cells.findIndex(c=>c?.item==='stone');
  g.pack.cells[free] = {item:'plank',count:MAX_STACK-2};
  g.pack.cells[free+1] = null;
  act(g,desk);
  assert.deepEqual(loot(reload(g)),[1,MAX_STACK,1]);
});

test('absent ruins, stale actions and blocked access give nothing', () => {
  const valley = createGame();
  restoreScribe(valley);
  assert.equal(scribePrompt(valley),null);
  assert.deepEqual(scribeDelta(valley),{});
  const g = game('raccoon'), p = g.scribe.tiles[2];
  const {entity} = approach(g,p);
  g.h.x += 40;
  useScribe(g,entity);
  Object.assign(g.h,p);
  place(g.grid,p.x,p.y-CELL,'stone','front',g.map.baseAt);
  assert.equal(scribePrompt(g),null);
  useScribe(g,entity);
  assert.deepEqual(loot(g),[0,0,0]);
  assert.deepEqual(scribeDelta(g),{});
});

test('world stamps follow camera, visibility, missing desk and displaced slab', () => {
  const g = game(), {desk,tiles,side} = g.scribe;
  function stamps(cam=desk.x-128) {
    const draws = [];
    paintScribe({w:256,h:160,offsetY:80-desk.y,stamp(x,y,art){
      draws.push([x,y,art.length]);
    }},g,cam);
    return draws;
  }
  assert.deepEqual(stamps(0),[]);
  const before = stamps();
  assert.equal(before.length,4);
  g.h.species = 'raccoon';
  assert.equal(stamps().length,5);
  g.h.species = 'fox';
  act(g,desk);
  assert.equal(stamps().length,5);
  act(g,desk);
  assert.deepEqual(stamps().slice(0,3),before.slice(1));
  act(g,tiles[2]);
  const [x,y,h] = before.at(-1);
  assert.deepEqual(stamps().at(-1),[x+6*side,y-3,h]);
});
