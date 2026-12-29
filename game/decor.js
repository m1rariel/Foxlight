import { CELL, materialAt } from './grid.js';
import { houseItem } from './house.js';
import { stockCount, stockRoom, addStock, removeStock } from './inventory.js';
import { filled } from './water.js';
import { restorePlumbing } from './plumbing.js';
import { restoreDisplay } from './display.js';
import { copyStack } from './backpack.js';

export const plumbingParts = ['tank','pipe','pump'];
export const furnishings = ['torch','table','shelf','sign','rack','mannequin','bed','teleporter',
  'chair','wardrobe','frame','carpet','curtains','lamp','bench','lantern','campfire','flowerBox','vane'];
export const colors = ['teal','red','gold'];
export const textures = ['brick','boards'];
export const signText = s => typeof s==='string' ? s.replace(/[^а-яёa-z0-9 .,!?-]/gi,'').slice(0,32) : '';
const wide = item => item==='table' || item==='bed';
const tall = item => item==='rack' || item==='mannequin';
const front = (g,x,y) => materialAt(g.grid,x,y,'front',g.map.baseAt);
const key = (x,y,layer) => [x,y,layer].join(',');
const inMap = (g,x,y) => Number.isSafeInteger(x) && Number.isSafeInteger(y) && x%CELL===0 && y%CELL===0 &&
  x>=g.map.west && x+CELL<=g.map.east && y>=g.map.top && y+CELL<=g.map.bottom;

export function decorAt(g,x,y) {
  return g.decor?.find(d => x>=d.x && x<d.x+(wide(d.item)?2:1)*CELL &&
    y>=d.y-(tall(d.item)?CELL:0) && y<d.y+CELL);
}

export function decorSupported(item,x,y,at) {
  if (item==='shelf' || item==='frame') return ['stone','dirt','wall'].includes(at(x,y,'back'));
  if (item==='carpet') {
    const below=at(x,y+CELL,'front');
    return !!below && (!houseItem(below) || below==='floor' || below==='paving');
  }
  if (item==='curtains' || item==='flowerBox')
    return at(x-CELL,y,'front')==='window' || at(x+CELL,y,'front')==='window' ||
      at(x,y-CELL,'front')==='window' || at(x,y+CELL,'front')==='window';
  if (item==='vane') return at(x,y+CELL,'front')==='roof';
  return true;
}

export function decorFits(g,item,x,y,loading=false) {
  if (!furnishings.includes(item) && !plumbingParts.includes(item)) return false;
  for (const u of wide(item)?[x,x+CELL]:[x]) {
    for (const v of tall(item)?[y,y-CELL]:[y]) {
      if (!inMap(g,u,v) || front(g,u,v) || decorAt(g,u,v) || (!loading && filled(g,u,v))) return false;
      const here = s => s.x>=u && s.x<u+CELL && s.y===v+CELL;
      if (g.chests.some(here) || g.stations.some(here) || g.workbenches.some(here)) return false;
    }
  }
  return loading || decorSupported(item,x,y,(u,v,layer)=>materialAt(g.grid,u,v,layer,g.map.baseAt));
}

export function decorTarget(g,x,y,request) {
  const existing = decorAt(g,x,y);
  if (request.place && (furnishings.includes(request.material) || plumbingParts.includes(request.material))) {
    const item = request.material;
    return {x,y,material:item,place:true,decor:true,ok:stockCount(g,item)>0 && decorFits(g,item,x,y)};
  }
  if (!request.place && existing)
    return {x,y,material:existing.item,place:false,decor:true,ok:!existing.display && !existing.amount && stockRoom(g,existing.item)>0};
  return null;
}

export function finishTarget(g,x,y,layer,request) {
  const {color,texture}=request.finish;
  const material=materialAt(g.grid,x,y,layer,g.map.baseAt);
  const old=g.finishes.get(key(x,y,layer));
  const ok=colors.includes(color) && textures.includes(texture) && ['stone','dirt'].includes(material) &&
    stockCount(g,'paint')>0 && (old?.color!==color || old?.texture!==texture);
  return {x,y,layer,material:'paint',place:true,finish:{color,texture},ok};
}

export function editDecor(g,target) {
  const {x,y,material,finish,layer}=target;
  if (target.place) {
    if (!removeStock(g,material,1)) return null;
    if (finish) g.finishes.set(key(x,y,layer),{x,y,layer,...finish});
    else {
      const entry={x,y,item:material};
      restorePlumbing(entry,null);
      g.decor.push(entry);
    }
  } else {
    const d=decorAt(g,x,y);
    if (!d || d.display || d.amount || !addStock(g,d.item,1)) return null;
    if (g.bed===d) g.bed=null;
    g.decor.splice(g.decor.indexOf(d),1);
  }
  return target;
}

export function clearFinish(g,x,y,layer) {
  g.finishes?.delete(key(x,y,layer));
}

export function decorDelta(g) {
  return {
    ...(g.bed && {bed:{x:g.bed.x,y:g.bed.y}}),
    ...(g.decor.length && {decor:g.decor.map(d=>({...d,...(d.display && {display:copyStack(d.display)})}))}),
    ...(g.finishes.size && {finishes:Array.from(g.finishes.values(),f=>({...f}))}),
  };
}

export function restoreDecor(g,save) {
  g.decor=[];
  g.finishes=new Map();
  const seen=new Set(g.pack.cells.map(c=>c?.instanceId).filter(Boolean));
  if (Array.isArray(save?.decor)) for(const d of save.decor) {
    if (!d || !decorFits(g,d.item,d.x,d.y,true)) continue;
    const entry={x:d.x,y:d.y,item:d.item};
    if (d.item==='sign') entry.text=signText(d.text);
    if(d.item==='torch' && Number.isFinite(d.out) && d.out>0 && d.out<=5) entry.out=d.out;
    restorePlumbing(entry,d);
    const stack=restoreDisplay(d.display,d.item,seen);
    if (stack) entry.display=stack;
    g.decor.push(entry);
  }
  g.bed=g.decor.find(d=>d.item==='bed' && d.x===save?.bed?.x && d.y===save?.bed?.y) ?? null;
  if (Array.isArray(save?.finishes)) for(const f of save.finishes) {
    if (!f || !inMap(g,f.x,f.y) || !['front','back'].includes(f.layer) ||
        !colors.includes(f.color) || !textures.includes(f.texture)) continue;
    const {x,y,layer,color,texture}=f;
    if (['dirt','stone'].includes(materialAt(g.grid,x,y,layer,g.map.baseAt)))
      g.finishes.set(key(x,y,layer),{x,y,layer,color,texture});
  }
}
