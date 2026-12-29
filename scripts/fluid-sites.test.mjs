import test from 'node:test';
import assert from 'node:assert/strict';
import { GENERATOR_VERSION, generateMap } from '../game/generator.js';
import { CELL, createGrid, materialAt, place } from '../game/grid.js';
import { loadWater, flow } from '../game/water.js';
import { fluidSites } from '../game/fluid-sites.js';

const geologyVersion=GENERATOR_VERSION>=8?8:7;
const biomes={lava:'depths',honey:'jungle',poison:'mushroom',dew:'sky'};
function world(seed,size) {
  const mapSpec={seed,size,generatorVersion:8};
  const map=generateMap({...mapSpec,generatorVersion:geologyVersion});
  assert.ok(map);
  const g={mapSpec,map,grid:createGrid(),stations:[],workbenches:[],chests:[],decor:[]};
  // Build the existing natural lake independently of the new-world hook.
  loadWater(g,{water:[]});
  const oldSpec=g.mapSpec;g.mapSpec={...mapSpec,generatorVersion:7};loadWater(g);g.mapSpec=oldSpec;
  return g;
}

test('four biome-appropriate sites exist, remain supported and survive flow on fifteen maps',()=>{
  const reports=[];
  for(const size of ['small','medium','large'])for(const seed of [0,1,42,137,999999]) {
    const g=world(seed,size),beforeGrid=JSON.stringify(g.grid),existing=[...g.water.cells.entries()];
    const sample=[[256,208],[-800,448],[2000,-320],[256,1800]];
    const geology=sample.map(([x,y])=>g.map.baseAt(x,y,'front'));
    const sites=fluidSites(g);
    assert.deepEqual([...g.water.cells.entries()],existing,'generation does not edit the lake');
    assert.equal(sites.length,12,`${size}/${seed}: ${JSON.stringify(sites)}`);
    assert.deepEqual(fluidSites(g),sites,'repeatable generation');
    assert.equal(new Set(sites.map(([x,y])=>`${x},${y}`)).size,12);
    for(const type of Object.keys(biomes))assert.equal(sites.filter(point=>point[2]===type).length,3);
    const originalWater=new Map(existing);
    for(const [x,y,type] of sites) {
      assert.equal(Math.abs(x%CELL),0);
      assert.equal(Math.abs(y%CELL),0);
      assert.equal(g.map.biomeAt(x,y),biomes[type]);
      assert.equal(materialAt(g.grid,x,y,'front',g.map.baseAt),null);
      assert.ok(materialAt(g.grid,x,y+CELL,'front',g.map.baseAt));
      for(const dx of [-CELL,0,CELL])for(const dy of [0,-CELL,-2*CELL])
        assert.equal(materialAt(g.grid,x+dx,y+dy,'front',g.map.baseAt),null,'player-sized open approach');
      assert.ok(Math.abs(x-256)>6*CELL || Math.abs(y-208)>5*CELL,'clear of starting area');
      assert.ok(!originalWater.has(`${x},${y}`));
      if(type==='dew')assert.ok(y<0);
      if(type==='lava')assert.ok(g.map.tunnels(x/CELL,y/CELL),'real generated cave network');
      g.water.cells.set(`${x},${y}`,[x,y,type]);
    }
    g.water.settled=false;
    for(let i=0;i<100;i++)flow(g,.1);
    for(const point of sites)assert.deepEqual(g.water.cells.get(`${point[0]},${point[1]}`),point,'fluid remains on its original shelf');
    for(const [key,value] of existing)assert.deepEqual(g.water.cells.get(key),value,'original lake remains in place');
    assert.equal(JSON.stringify(g.grid),beforeGrid);
    assert.deepEqual(sample.map(([x,y])=>g.map.baseAt(x,y,'front')),geology);
    assert.ok(g.water.settled);
    reports.push({size,seed,sites});
  }
  console.log(`Fluid sites: ${reports.length} maps, v${geologyVersion} baseAt, 100 flow steps each; small/42:`,JSON.stringify(reports.find(r=>r.size==='small'&&r.seed===42).sites));
});

test('old-world versions do not gain new liquid sites',()=>{
  const g=world(42,'small');
  for(const version of [1,2,3,4,5,6,7]) {
    g.mapSpec.generatorVersion=version;
    assert.deepEqual(fluidSites(g),[]);
  }
});

test('stations, furniture, entrances and existing water reserve the chosen site without altering geology',()=>{
  for(const kind of ['stations','workbenches','chests','decor','entrances','portals','water']) {
    const g=world(42,'small'),original=fluidSites(g);
    const [x,y,type]=original.find(point=>point[2]==='honey');
    if(kind==='water')g.water.cells.set(`${x},${y}`,[x,y]);
    else g[kind]=[{x,y,item:'table'}];
    const beforeGrid=JSON.stringify(g.grid),sites=fluidSites(g);
    assert.equal(sites.length,12,kind);
    assert.ok(!sites.some(point=>point[0]===x&&point[1]===y),kind);
    assert.ok(sites.some(point=>point[2]===type));
    assert.equal(JSON.stringify(g.grid),beforeGrid);
  }
});

test('front edits cannot be overwritten or used as missing support for a natural source',()=>{
  const g=world(137,'small'),original=fluidSites(g),[x,y]=original[0];
  assert.ok(place(g.grid,x,y,'stone','front',g.map.baseAt).ok);
  const before=JSON.stringify(g.grid),sites=fluidSites(g);
  assert.ok(!sites.some(point=>point[0]===x&&point[1]===y));
  assert.equal(JSON.stringify(g.grid),before);
});
