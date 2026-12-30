import test from 'node:test';
import assert from 'node:assert/strict';
import {Screen} from '../game/art.js';
import {hud} from '../game/ui.js';
import {createGame,promptFor,snapshot} from '../game/world.js';
import {putDisplay,takeDisplay} from '../game/display.js';
import {place} from '../game/grid.js';

const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));

test('#340 · an unavailable closer tree never masks reachable ore',()=>{
  let g=createGame();
  Object.assign(g.h,{x:419,y:192});
  assert.equal(promptFor(g).type,'tree');
  g.decor.push({x:288,y:192,item:'rack'});
  assert(putDisplay(g,g.decor[0],g.pack.cells.findIndex(c=>c?.item==='axe')));
  g=reload(g);
  assert.equal(promptFor(g).type,'ore');
  assert.equal(promptFor(g,2),null);
  assert(takeDisplay(g,g.decor[0]));
  assert.equal(promptFor(g).type,'tree');
});

test('#340 · equidistant fires preserve placement order and skip obstructed embers',()=>{
  const initial=createGame();
  Object.assign(initial.h,{x:328,y:208});
  initial.decor=[304,336].map(x=>({x,y:192,item:'campfire'}));
  const g=reload(initial);
  assert.equal(g.decor.length,2);
  assert.equal(promptFor(g).entity,g.decor[0]);
  assert(place(g.grid,304,192,'stone','front',g.map.baseAt).ok);
  assert.equal(promptFor(g).entity,g.decor[1]);
  assert(place(g.grid,336,192,'stone','front',g.map.baseAt).ok);
  assert.equal(promptFor(g).x,311); // The permanent fire one pixel farther away.
});

test('#356 · hidden prompts skip the world scan but a legacy Spark reminder still checks the beacon',()=>{
  const g=createGame(),b=new Screen(),nodes=g.nodes;
  let reads=0;
  Object.defineProperty(g,'nodes',{get(){reads++;return nodes;}});
  function paint(mode='play'){
    reads=0;
    hud(b,g,0,{mode,viewTop:0,px:-1,py:-1});
    return reads;
  }
  g.toastTime=0;
  Object.assign(g.h,{x:176,grounded:true});
  assert.ok(paint()>0);
  assert.equal(paint('help'),0);
  assert.equal(paint('quest'),0);
  g.h.grounded=false;
  assert.equal(paint(),0);
  g.h.grounded=true;
  g.h.action={tool:0,t:.15};
  assert.equal(paint(),0);
  g.h.action=null;
  g.toastTime=1;
  g.toast='Внимание';
  assert.equal(paint(),0);
  g.toastTime=0;
  g.lit=true;
  g.knowsSpark=false;
  Object.assign(g.h,{x:823,y:g.map.ground(823),grounded:false});
  assert.equal(promptFor(g)?.type,'learnSpark');
  assert.ok(paint()>0);
});
