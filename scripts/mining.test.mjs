import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { blockTarget, editBlock } from '../game/terrain.js';
import { MAX_XP, levelFor } from '../game/professions.js';
import { addStock, removeStock, stockRoom } from '../game/inventory.js';
import { act, at, reload } from './route-actions.mjs';

function scene(cells) {
  const g = createGame();
  Object.assign(g.h, {x: 8, y: 120, tool: 1});
  g.map = {...g.map, baseAt(x,y,layer) {
    return layer === 'back' || cells.some(([u,v]) => u === x && v === y) ? 'stone' : null;
  }};
  return g;
}

test('Pick checks front cells in every direction, including negative columns and the reach limit', () => {
  for (const [dx,dy] of [[16,0],[-16,0],[0,16],[0,-16],[16,16],[-16,-16]]) {
    const wall = {x:dx,y:96+dy}, target = {x:2*dx,y:96+2*dy};
    const g = scene([[wall.x,wall.y],[target.x,target.y]]);
    assert.equal(blockTarget(g,target).ok,false);
    assert.equal(editBlock(g,target),null);
    assert.equal(g.bag[1],0);
    assert.equal(g.professions.mining.xp,0);
    assert.ok(editBlock(g,wall));
    assert.equal(blockTarget(g,target).ok,true);
    assert.ok(editBlock(g,target));
    assert.equal(g.bag[1],2);
  }
  const g = scene([[48,96]]);
  assert.ok(blockTarget(g,{x:48,y:96}).ok);
  g.h.x -= 0.01;
  assert.equal(blockTarget(g,{x:48,y:96}),null);
});

test('Two solid sides seal an exact corner, a single grazing side leaves it open', () => {
  const g = scene([[16,96],[0,112],[16,112]]);
  const target = {x:16,y:112};
  assert.equal(blockTarget(g,target).ok,false);
  assert.ok(editBlock(g,{x:16,y:96}));
  assert.ok(blockTarget(g,target).ok);
});

test('Movement behind a lip during the swing cancels extraction at contact', () => {
  const g = createGame({...snapshot(createGame()),x:258,y:208});
  g.h.tool = 1;
  const block = {x:272,y:208};
  assert.ok(blockTarget(g,block).ok);
  tick(g,STEP,{block});
  assert.ok(g.h.action);
  for (let i=0;i<80;i++) tick(g,STEP,{left:true});
  assert.equal(at(g,272,208),'dirt');
  assert.equal(g.dirt,0);
});

test('A natural stone pays once across placement, reload and removal. Dirt and full storage give no practice', () => {
  let g = createGame({...snapshot(createGame()),x:264,y:208});
  assert.equal(blockTarget(reload(g),{x:264,y:224}).ok,false);
  act(g,264,208);
  act(g,264,224);
  assert.equal(g.professions.mining.xp,0);
  const target = {x:280,y:240};
  act(g,280,224);
  const filler = stockRoom(g, 'wood');
  addStock(g, 'wood', filler);
  assert.equal(editBlock(g,target),null);
  assert.equal(at(g,target.x,target.y),'stone');
  removeStock(g, 'wood', filler);
  assert.equal(g.professions.mining.xp,0);
  act(g,280,240);
  act(g,280,240,'stone');
  g = reload(g);
  act(g,280,240);
  assert.equal(g.professions.mining.xp,5);
  for (let i=0;i<19;i++) act(g,264,g.h.y);
  assert.equal(g.professions.mining.xp,MAX_XP);
  assert.equal(levelFor(reload(g).professions.mining.xp),10);
});
