import { CELL } from './grid.js';

export function overlapsTreasure(p,x,y) {
  return x<p.x+13 && x+CELL>p.x-13 && y<p.y && y+CELL>p.y-21;
}

// Only unopened finds reserve ground. After looting the player can freely
// mine or build here. A placed storage chest never becomes a source of loot.
export function treasureSpace(g,x,y) {
  return g.treasureSites?.some(p=>!g.treasureLoot?.[p.id] && overlapsTreasure(p,x,y))??false;
}
