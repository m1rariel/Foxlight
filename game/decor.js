import { CELL, materialAt } from './grid.js';
import { filled } from './water.js';
import { restorePlumbing } from './plumbing.js';
import { stockCount, stockRoom, addStock, removeStock } from './inventory.js';

export const furnishings = ['bed', 'teleporter'];
export const plumbingParts = ['tank','pipe','pump'];
const decorItems = [...furnishings,...plumbingParts];
const cellsWide = item => item === 'bed' ? 2 : 1;

export function decorAt(g,x,y) {
  return g.decor?.find(d => x >= d.x && x < d.x + cellsWide(d.item) * CELL &&
    y >= d.y && y < d.y + CELL);
}

function decorFits(g,item,x,y,loading=false) {
  if (!decorItems.includes(item) || !Number.isSafeInteger(x) || !Number.isSafeInteger(y) ||
      x % CELL || y % CELL || x < g.map.west || x + cellsWide(item) * CELL > g.map.east ||
      y < g.map.top || y + CELL > g.map.bottom) return false;
  for (let left = x; left < x + cellsWide(item) * CELL; left += CELL) {
    const here = s => s.x >= left && s.x < left + CELL && s.y === y + CELL;
    if (materialAt(g.grid,left,y,'front',g.map.baseAt) || decorAt(g,left,y) || (!loading && filled(g,left,y)) ||
        g.chests.some(here) || g.stations.some(here) || g.workbenches.some(here)) return false;
  }
  return true;
}

export function decorTarget(g,x,y,request) {
  const existing = decorAt(g,x,y);
  if (request.place && decorItems.includes(request.material)) {
    const material = request.material;
    return {x,y,material,place:true,decor:true,ok:stockCount(g,material)>0 && decorFits(g,material,x,y)};
  }
  if (!request.place && existing)
    return {x,y,material:existing.item,place:false,decor:true,ok:!existing.amount && stockRoom(g,existing.item)>0};
  return null;
}

export function editDecor(g,target) {
  const {x,y,material} = target;
  if (target.place) {
    if (!removeStock(g,material,1)) return null;
    const entry={x,y,item:material};
    restorePlumbing(entry,null);
    g.decor.push(entry);
  } else {
    const d = decorAt(g,x,y);
    if (!d || d.amount || !addStock(g,d.item,1)) return null;
    if (g.bed === d) g.bed = null;
    g.decor.splice(g.decor.indexOf(d),1);
  }
  return target;
}

export function decorDelta(g) {
  return {
    ...(g.bed && {bed:{x:g.bed.x,y:g.bed.y}}),
    ...(g.decor.length && {decor:g.decor.map(d=>({...d}))}),
  };
}

export function restoreDecor(g,save) {
  g.decor = [];
  if (Array.isArray(save?.decor)) for (const d of save.decor) {
    if (!d || !decorFits(g,d.item,d.x,d.y,true)) continue;
    const entry={x:d.x,y:d.y,item:d.item};
    restorePlumbing(entry,d);
    g.decor.push(entry);
  }
  g.bed = g.decor.find(d=>d.item==='bed' && d.x===save?.bed?.x && d.y===save?.bed?.y) ?? null;
}
