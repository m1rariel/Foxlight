import { equipForVein } from './ore-loadout.mjs';
import { createHash } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMap, SIZES } from '../game/generator.js';
import { ORES, oreZone } from '../game/ore-veins.js';
import { CELL, place, mine } from '../game/grid.js';
import { createGame, snapshot } from '../game/world.js';
import { stockCount } from '../game/inventory.js';
import { blockTarget, editBlock } from '../game/terrain.js';
import { act, at, reload } from './route-actions.mjs';

const spec = (seed, size = 'small', generatorVersion = 7) => ({seed,size,generatorVersion});
const get = (m, x, y) => m.baseAt(x, y, 'front');
const neighbors = [[-CELL,0],[CELL,0],[0,-CELL],[0,CELL]];

test('v7: seven connected ore types on twelve maps, repeatable and preserving v6 cavities', () => {
  for (const size of Object.keys(SIZES)) for (const seed of [0,1,42,999999]) {
    const m = generateMap(spec(seed,size)), old = generateMap(spec(seed,size,6));
    const copy = generateMap(JSON.parse(JSON.stringify(spec(seed,size))));
    const counts = Object.fromEntries(ORES.map(id=>[id,0]));
    const approaches = new Set();
    // Exhaustive upper 150 rows across the entire width, including every
    // resource zone. Deep samples below also protect the full cave field.
    for (let x=m.west; x<m.east; x+=CELL) for (let y=0; y<150*CELL; y+=CELL) {
      const id = get(m,x,y);
      assert.equal(id,get(copy,x,y));
      assert.equal(!id,!get(old,x,y));
      assert.ok(id!=='ore' && id!=='rareOre');
      if (!ORES.includes(id)) continue;
      counts[id]++;
      assert.equal(id,oreZone(m.biomeAt,m.ground,x,y));
      assert.ok(neighbors.some(([dx,dy])=>get(m,x+dx,y+dy)===id));
      assert.equal(m.baseAt(x,y,'back'),'stone');
      for (const dx of [-CELL,CELL]) {
        if (!get(m,x+dx,y) && !get(m,x+dx,y-CELL) && get(m,x+dx,y+CELL)) approaches.add(id);
      }
      if (!get(m,x,y-CELL) && !get(m,x,y-2*CELL)) approaches.add(id);
    }
    // Far more than the first ten iron ore for anvil/nails, plus first
    // batches of every listed metal. No exchange or inventory grant.
    for (const id of ORES) {
      assert.ok(counts[id]>=64,`${size}/${seed}/${id}: ${counts[id]}`);
      // Shallow copper/tin/iron can require a mined approach from the surface;
      // the deeper resources must also have naturally exposed cave faces.
      if (!['copperOre','tinOre','ironOre'].includes(id)) assert.ok(approaches.has(id),`${size}/${seed}/${id}: cave-side approach`);
    }
    for (let x=m.west; x<m.east; x+=17*CELL) for (let y=150*CELL;y<m.bottom;y+=29*CELL) {
      assert.equal(get(m,x,y),get(copy,x,y));
      assert.equal(!get(m,x,y),!get(old,x,y));
      assert.ok(!['ore','rareOre'].includes(get(m,x,y)));
    }
    for (let x=m.west;x<m.east;x+=CELL) assert.equal(get(m,x,m.bottom-CELL),'stone');
  }
});

test('each natural vein yields exactly one own ore through matching pickaxe input and reload', () => {
  const parameters = spec(42), m = generateMap(parameters), found = new Map();
  // Start nearest the valley; carve two cells for the mining fixture when
  // necessary. This checks tool input, not a walked route from surface spawn.
  for (let radius=0;radius<600 && found.size<ORES.length;radius++) for (const x of [256-radius*CELL,256+radius*CELL]) {
    if(x<m.west || x>=m.east) continue;
    for (let y=26*CELL;y<150*CELL;y+=CELL) {
      const id=get(m,x,y);
      if(!ORES.includes(id) || found.has(id)) continue;
      for(const dx of [-CELL,CELL]) if(get(m,x+dx,y+CELL)) {
        found.set(id,{x,y,hx:x+dx+CELL/2,feet:y+CELL});
        break;
      }
    }
  }
  assert.equal(found.size,ORES.length);
  for(const [id,{x,y,hx,feet}] of found) {
    const base=createGame(undefined,'fox',parameters);
    mine(base.grid,hx, y,'front',base.map.baseAt);
    mine(base.grid,hx, y-CELL,'front',base.map.baseAt);
    const g=createGame({...snapshot(base),x:hx,y:feet});
    equipForVein(g,id);
    assert.deepEqual([g.h.x,g.h.y],[hx,feet]);
    assert.equal(stockCount(g,id),0);
    assert.ok(blockTarget(g,{x,y}).ok);
    assert.equal(editBlock(g,{x,y,place:true,material:id}),null);
    act(g,x,y);
    assert.equal(stockCount(g,id),1);
    assert.equal(at(g,x,y),null);
    assert.equal(editBlock(g,{x,y}),null);
    const next=reload(g);
    assert.equal(stockCount(next,id),1);
    assert.equal(at(next,x,y),null);
    assert.equal(get(next.map,x,y),id);
    assert.equal(next.mapSpec.generatorVersion,7);
    assert.equal(next.professions.mining.xp,5);
  }
});

test('veins behind an intervening solid block cannot be mined', () => {
  const g=createGame(undefined,'fox',spec(42)), m=g.map;
  let fixture;
  for(let x=-600;x<1600 && !fixture;x+=CELL) for(let y=26*CELL;y<80*CELL;y+=CELL) {
    if(!ORES.includes(get(m,x,y))) continue;
    for(const dx of [-CELL,CELL]) if(!get(m,x+dx,y) && !get(m,x+dx*2,y) && !get(m,x+dx*2,y-CELL)) {
      fixture={x,y,dx}; break;
    }
    if(fixture)break;
  }
  assert.ok(fixture);
  const {x,y,dx}=fixture, id=get(m,x,y);
  equipForVein(g,id);
  g.h.x=x+dx*2+CELL/2; g.h.y=y+CELL;
  assert.ok(blockTarget(g,{x,y}).ok);
  assert.ok(place(g.grid,x+dx,y,'stone','front',m.baseAt).ok);
  assert.equal(blockTarget(g,{x,y}).ok,false);
  assert.equal(editBlock(g,{x,y}),null);
  assert.equal(stockCount(g,id),0);
  assert.equal(at(g,x,y),id);
});

// Surface, ore bands and the lowest 80 rows before dropping the legacy vein lookup.
test('#359 · terrain and deposits keep their exact positions in v7–9',()=>{
  const codes=new Map([null,'dirt','stone','ice','sand','snow','gravel','ore','rareOre',...ORES]
    .map((material,i)=>[material,i]));
  for(const [version,expected] of [
    [7,'b2d5e5a1222b83a27b02647f211a2b0f369e734438c384207843519d432823b4'],
    [8,'b06d6b30d4810b6b64e19fa42728250e3178a60ece0e7f42a7df6c4aa59980da'],
    [9,'0260afdaf5f592982d15ec4936cf799ddb421c86b8203d6c8b498ae580f30f3c'],
  ]){
    const map=generateMap(spec(42,'small',version));
    const cells=new Uint8Array((map.east-map.west)/CELL*240);
    let at=0;
    for(let x=map.west;x<map.east;x+=CELL)for(let row=0;row<240;row++){
      const y=row<160 ? row*CELL : map.bottom-(240-row)*CELL;
      const code=codes.get(get(map,x,y));
      assert.notEqual(code,undefined);
      cells[at++]=code;
    }
    assert.equal(createHash('sha256').update(cells).digest('hex'),expected,'v'+version);
  }
});
