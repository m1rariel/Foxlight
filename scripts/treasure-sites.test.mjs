import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, promptFor, snapshot } from '../game/world.js';
import { landscapeAt } from '../game/biomes.js';
import { CHEST_SIZE } from '../game/chests.js';
import { CELL, mine, place } from '../game/grid.js';
import { solid, blocked, vertical } from '../game/terrain.js';
import { filled } from '../game/water.js';
import { BEACON } from '../game/valley.js';
import { yardSites } from '../game/yard-discovery.js';
import { treasureSites } from '../game/treasure-sites.js';

const regions=['valley','jungle','mushroom','desert','frost','crystal','depths','sky'];
const world=(generatorVersion,size='small',seed=42)=>createGame(null,'fox',{generatorVersion,size,seed});
const origin=n=>Math.floor(n/CELL)*CELL;

test('#573 · legacy valley and pre-v8 maps keep their original sites',()=>{
  for(const g of [createGame(),world(1),world(3),world(7)])assert.deepEqual(treasureSites(g),[]);
});

test('#573 · a v8 save without entrances or signs still has eight natural shelves',()=>{
  const save=snapshot(world(8));
  for(const key of ['greenPortal','gates','miniSites','treasureSites','treasureLoot'])delete save[key];
  const g=createGame(save);
  assert.ok(g.used);
  assert.deepEqual(g.treasureSites.map(s=>s.id),regions);
  assert.equal(g.greenPortal,undefined);
  assert.deepEqual(g.miniSites,[]);
});

for(const version of [8,9])for(const size of ['small','medium','large']) {
  test(`#573 · v${version} ${size} places one dry and accessible treasure per biome`,()=>{
    const positions=new Set();
    for(const seed of [0,42,999999]) {
      const g=world(version,size,seed);
      const before=snapshot(g);
      const list=g.treasureSites;
      assert.deepEqual(list.map(s=>s.id),regions,`seed ${seed}`);
      assert.deepEqual(treasureSites(g),list);
      assert.deepEqual(snapshot(g),before);
      positions.add(JSON.stringify(list));
      const reserved=[g.greenPortal,...g.gates,...g.miniSites,...g.workshopSites,...yardSites(g),
        ...Object.values(g.recipeSites),...g.residents.flatMap(r=>[r.camp,r.home]),
        g.scribe?.desk,...(g.scribe?.tiles??[])].filter(Boolean);
      for(const site of list) {
        const {id,x,y}=site;
        const label=`seed ${seed}, ${id} at ${x},${y}`;
        assert.equal(landscapeAt(g,x,y-1),id,label);
        assert.ok(x>g.map.west && x<g.map.east && y>g.map.top && y<g.map.bottom,label);
        assert.equal(blocked(g,x,y,15,48),false,label);
        assert.equal(vertical(g,{x,y},y),y,label);
        for(const u of [x-10,x,x+10])assert.ok(solid(g,u,y),label);
        for(const u of [x-14,x,x+14])for(const dy of [1,17,33])assert.equal(filled(g,u,y-dy),false,label);
        if(id==='valley')assert.ok(x>=440 && Math.abs(x-BEACON)>=62,label);
        for(const p of reserved)assert.ok(Math.hypot(p.x-x,p.y-y)>=56,label);
        for(const p of g.nodes)assert.ok(Math.abs(y-p.y)>30 || Math.abs(x-p.x)>39,label);
        Object.assign(g.h,{x,y,grounded:true});
        assert.equal(promptFor(g)?.type,'treasure',label);
        reserved.push(site);
      }
    }
    assert.equal(positions.size,3);
  });
}

test('#573 · migration routes around existing fixtures, edits and fluids without moving them',()=>{
  const g=world(9);
  const old=g.treasureSites;
  const [chest,bench,station,sign,lever,pool,floor,wall]=old;
  const fixture=p=>({x:origin(p.x)+CELL/2,y:p.y});
  g.chests.push({id:1,...fixture(chest),slots:Array(CHEST_SIZE).fill(null)});
  g.workbenches.push(fixture(bench));
  g.stations.push({item:'furnace',...fixture(station)});
  g.decor.push({item:'sign',x:origin(sign.x),y:sign.y-CELL,text:'Дом'});
  g.circuit.nodes.push({kind:'lever',x:origin(lever.x),y:lever.y-CELL,on:false});
  const point=[origin(pool.x),pool.y-CELL,'lava'];
  g.water.cells.set(point[0]+','+point[1],point);
  assert.ok(mine(g.grid,floor.x,floor.y,'front',g.map.baseAt).ok);
  assert.ok(place(g.grid,wall.x,wall.y-CELL,'wall','back',g.map.baseAt).ok);
  const save=snapshot(g);
  // An existing list stays authoritative even after the player changes terrain.
  const saved=createGame(save);
  assert.ok(saved.used);
  assert.deepEqual(saved.treasureSites,old);
  delete save.treasureSites;
  const migrated=createGame(save);
  assert.ok(migrated.used);
  const list=migrated.treasureSites;
  assert.deepEqual(list.map(s=>s.id),regions);
  for(const site of list)assert.ok(!old.some(p=>p.x===site.x && p.y===site.y),site.id);
  const after=snapshot(migrated);
  for(const key of ['chests','workbenches','stations','decor','circuit','water','grid'])assert.deepEqual(after[key],save[key],key);
  assert.deepEqual(createGame(after).treasureSites,list);
});
