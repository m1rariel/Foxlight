import { woodSpecies } from './backpack.js';
import { CELL, chunkOf, materialAt, mine, place } from './grid.js';
import { filled, fluidLimit, loadWater } from './water.js';
import { decorAt } from './decor.js';

import { buildingMaterials } from './placement.js';
import { treasureSpace } from './treasure-space.js';
export { buildingMaterials };
const loose = item => item==='sand' || item==='gravel';
const frozen = item => item==='ice' || item==='snow';
const at = (g,x,y) => materialAt(g.grid,x,y,'front',g.map.baseAt);
const key = (x,y) => x+','+y;
const align = v => Math.floor(v/CELL)*CELL;

// Only changed cells and their direct dependents need to wake on an edit.
export function wakeMaterial(g,x,y) {
  if (!g.materials) return;
  wakeCell(g,x,y,at(g,x,y));
}

function wakeCell(g,x,y,item) {
  const {active,burning}=g.materials;
  const id=key(x,y);
  if (buildingMaterials.includes(item)) active.set(id,{x,y});
  else active.delete(id);
  if (item!=='wood') {burning.delete(id);g.materials.wood.delete(id);}
  if (loose(at(g,x,y-CELL))) active.set(key(x,y-CELL),{x,y:y-CELL});
}

// Marks use pixel origins, while the saved grid uses cell coordinates.
export function readablePlacedWood(saved,grid) {
  if (saved===undefined) return true;
  if (!saved || typeof saved!=='object' || Array.isArray(saved)) return false;
  for (const [id,species] of Object.entries(saved)) {
    if (!woodSpecies({item:'wood',species})) return false;
    const [x,y]=id.split(',').map(Number);
    if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) ||
        x%CELL || y%CELL || key(x,y)!==id ||
        grid?.chunks?.[chunkOf(x)]?.[key(x/CELL,y/CELL)]?.front!=='wood') return false;
  }
  return true;
}

export function loadMaterials(g,saved) {
  g.materials={wood:new Map(),active:new Map(),burning:new Map(),elapsed:0};
  for (const chunk of Object.values(g.grid.chunks)) {
    for (const [id,delta] of Object.entries(chunk)) {
      if (delta.front===undefined) continue;
      const comma=id.indexOf(',');
      const x=Number(id.slice(0,comma))*CELL, y=Number(id.slice(comma+1))*CELL;
      if (delta.front==='wood' && saved) {
        const k=key(x,y);
        const species=woodSpecies({item:'wood',species:saved[k]});
        if (species) g.materials.wood.set(k,species);
      }
      wakeCell(g,x,y,delta.front);
    }
  }
}

export function icyFloor(g) {
  return at(g,g.h.x,g.h.y+.01)==='ice';
}

function occupied(g,x,y) {
  const here = s=>s.x>=x && s.x<x+CELL && s.y===y+CELL;
  return g.chests.some(here) || g.stations.some(here) || g.workbenches.some(here) ||
    decorAt(g,x,y) || treasureSpace(g,x,y) || filled(g,x,y);
}

function nearFire(g,x,y,range) {
  for (const fire of g.fires) {
    const dx=Math.abs(align(fire)-x);
    if (dx<=range && dx+Math.abs(g.map.ground(fire)-CELL-y)<=range) return true;
  }
  return false;
}

export function tickMaterials(g,dt) {
  const m=g.materials;
  if (!m.active.size) return;
  m.elapsed+=dt;
  if (m.elapsed+1e-9<.1) return;
  m.elapsed=Math.max(0,m.elapsed-.1);
  const cells=[...m.active.values()].sort((a,b)=>b.y-a.y || a.x-b.x);
  for (const cell of cells) {
    const {x,y}=cell, id=key(x,y), item=at(g,x,y);
    if (item==='wood') {
      if (nearFire(g,x,y,CELL)) m.burning.set(id,cell);
      m.active.delete(id);
      continue;
    }
    if (frozen(item)) {
      if (!nearFire(g,x,y,2*CELL)) { m.active.delete(id); continue; }
      if (!g.water) loadWater(g,{water:[]});
      if (g.water.cells.size>=fluidLimit || occupied(g,x,y-CELL)) continue;
      mine(g.grid,x,y,'front',g.map.baseAt);
      g.water.cells.set(id,[x,y]);
      g.water.settled=false;
      wakeMaterial(g,x,y);
      continue;
    }
    const below=y+CELL;
    if (!loose(item) || below>=g.map.bottom || at(g,x,below)) {
      m.active.delete(id);
      continue;
    }
    // A falling block cannot replace a liquid, a fixture or the hero.
    if (occupied(g,x,below) || occupied(g,x,y-CELL) ||
        (g.h.x+6>x && g.h.x-6<x+CELL && g.h.y>below && g.h.y-32<below+CELL)) continue;
    mine(g.grid,x,y,'front',g.map.baseAt);
    place(g.grid,x,below,item,'front',g.map.baseAt);
    wakeMaterial(g,x,y);
    wakeMaterial(g,x,below);
    if (g.water) g.water.settled=false;
  }
}
