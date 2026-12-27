import test from 'node:test';
import assert from 'node:assert/strict';
import {generateMap,SIZES} from '../game/generator.js';
import {createGrid,place} from '../game/grid.js';
import {encounterSites,swampBounds,swampHabitat} from '../game/encounter-sites.js';
import {rates} from '../game/encounter-rates.js';

const make=(size='small',seed=302082)=> {
  const mapSpec={generatorVersion:7,size,seed},map=generateMap(mapSpec);
  return {map,mapSpec,grid:createGrid(),h:{x:2700,y:map.ground(2700),vx:1}};
};
const view=g=>({x:g.h.x-256,y:0,width:512,height:288});
for(const size of Object.keys(SIZES))test(`v7 ${size}: bounded sites, empty biomes, camera and swamp`,()=>{
  const g=make(size),bounds=swampBounds(g);
  assert.equal(bounds.right-bounds.left,24*16);
  assert.equal(swampHabitat(g,bounds.left-65),null);
  assert.equal(swampHabitat(g,bounds.left+10*16),'mud');
  const ids=new Set();let count=0;
  for(const x of [bounds.left-800,bounds.left-576,bounds.right+576,bounds.right+800,2700,-5000,-4300]) {
    g.h.x=x;g.h.y=g.map.ground(x);
    for(let n=0;n<6;n++) {
      const sites=encounterSites(g,view(g));assert.ok(sites.length<=64);
      for(const s of sites) {
        count++;assert.ok(!['crystal','depths','sky'].includes(s.zone));
        assert.equal(s.zone,g.map.biomeAt(s.x,s.y-1));
        assert.ok(Math.hypot(s.x-x,s.y-g.h.y)>=18*16);
        assert.ok(Math.hypot(s.x-x,s.y-g.h.y)<=60*16);
        assert.ok(s.x<view(g).x-48||s.x>view(g).x+512+48);
        for(const id of s.ids){assert.ok(Object.hasOwn(rates[s.zone].weights,id));if(s.zone==='jungle')ids.add(id);}
      }
    }
  }
  assert.ok(count>0);
  assert.deepEqual([...ids].sort(),Object.keys(rates.jungle.weights).sort());
});

test('closed wall rejects sites on its far side and edits are rechecked',()=>{
  const g=make();
  g.h.x=3600;g.h.y=g.map.ground(3600);
  const before=encounterSites(g,view(g));assert.ok(before.some(s=>s.x>g.h.x));
  const wallX=Math.ceil((g.h.x+80)/16)*16;
  for(let y=g.map.top;y<g.map.ground(wallX)+64;y+=16)place(g.grid,wallX,y,'stone','front',g.map.baseAt);
  const after=encounterSites(g,view(g));assert.ok(after.every(s=>s.x<wallX));
});

test('protected objects and fully visible search range produce no sites',()=>{
  const g=make();
  const sites=encounterSites(g,view(g));assert.ok(sites.length);
  g.stations=sites.map(({x,y})=>({x,y}));
  // The result is capped at 64. Cover any remaining sites beyond that sample too.
  for(const s of encounterSites(g,view(g))) {
    assert.ok(sites.every(p=>Math.hypot(s.x-p.x,s.y-p.y)>=6*16));
    g.stations.push({x:s.x,y:s.y});
  }
  assert.equal(encounterSites(g,view(g)).length,0);
  assert.equal(encounterSites(g,{x:g.h.x-2000,y:-2000,width:4000,height:4000}).length,0);
});
