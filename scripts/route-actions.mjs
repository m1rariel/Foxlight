import { hold } from './held-material.mjs';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { CELL, materialAt } from '../game/grid.js';

export const at = (g, x, y) => materialAt(g.grid, x, y, 'front', g.map.baseAt);
export function walkToColumn(g, x) {
  // Approach at running speed and coast the last cell after releasing right.
  for (let i = 0; i < 4000 && g.h.x < x - CELL; i++)
    tick(g, STEP, { right: true, jump: g.h.grounded });
  for (let i = 0; i < 130; i++) tick(g, STEP);
  // Contact on the run changes the landing frame and coasting distance.
  for (let i=0; i<4 && Math.abs(g.h.x-x)>2; i++) {
    const input={left:g.h.x>x,right:g.h.x<x};
    for (let j=0;j<4;j++) tick(g,STEP,input);
    for (let j=0;j<4;j++) tick(g,STEP);
  }
  assert.ok(Math.abs(g.h.x - x) <= 2 && g.h.grounded && g.h.hp > 0);
}
export function reload(g) {
  const next = createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.ok(next.used);
  assert.deepEqual([next.h.x, next.h.y, next.grid.chunks], [g.h.x, g.h.y, g.grid.chunks]);
  return next;
}
export function act(g, x, y, material, jump = false) {
  if (material) hold(g,material); else g.h.tool = 1;
  tick(g, STEP, { jump, block: { x, y, place: !!material, material } });
  for (let i = 0; i < (material ? 128 : 194); i++) tick(g, STEP);
  assert.equal(at(g, x, y), material ?? null, JSON.stringify({x,y,hx:g.h.x,hy:g.h.y,hp:g.h.hp,material}));
}
export function climb(g, x) {
  const next = g.h.y - CELL;
  act(g, x, next, g.bag[1] ? 'stone' : 'dirt', true);
  // A slime at the shaft mouth can knock the climber off the tower.
  // Steer back onto the placed block while the hero is still airborne.
  for(let i=0;i<48 && !g.h.grounded && g.h.inv>0;i++)
    tick(g,STEP,{left:g.h.x>x+2,right:g.h.x<x-2});
  assert.ok(g.h.y === next, "Each block must lift the hero one cell");
}

// A one-cell entrance keeps slimes following the pick out of the mine.
export function openShaft(g, x) {
  for (let i=0;i<3;i++) {
    const y = g.h.y;
    act(g,x,y);
    assert.ok(g.h.y > y && g.h.hp > 0 && !g.respawn);
  }
  // Clear a line of sight to the sides before widening the chamber.
  for (const side of [x-CELL,x+CELL])
    if (at(g,side,g.h.y-CELL)) act(g,side,g.h.y-CELL);
}
