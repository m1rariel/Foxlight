import { CELL, materialAt } from './grid.js';
import { spaceFree } from './chest-placement.js';
import { filled } from './water.js';
import { growthFor, kindFor, kindForSeed, cross } from './seeds.js';
import { quickItem, removeStock, canAddStock, addStock, itemName } from './inventory.js';
import { noteHarvest, practiceRate } from './professions.js';

const center=x=>Math.floor(x/CELL)*CELL+CELL/2;
const soil=(g,x,y)=>materialAt(g.grid,x,y,'front',g.map.baseAt)==='dirt';
const empty=()=>({kind:null,age:-1,key:null});

export function loadPlots(g,raw) {
  g.plots=[];
  if(!Array.isArray(raw))return;
  const keys=new Set(), used=new Set(g.professions.harvested);
  for(const p of raw) {
    if(!p || !Number.isSafeInteger(p.x) || !Number.isSafeInteger(p.y) ||
      p.x!==center(p.x) || p.y%CELL || p.x<g.map.west || p.x>=g.map.east ||
      p.y<g.map.top+CELL || p.y>=g.map.bottom || keys.has(p.x+','+p.y) ||
      !soil(g,p.x,p.y) || materialAt(g.grid,p.x,p.y-1,'front',g.map.baseAt))continue;
    const {x,y,kind,age,key}=p;
    keys.add(x+','+y);
    const valid=kindFor(kind) && Number.isFinite(age) && age>=0 && age<=growthFor(kind) &&
      typeof key==='string' && key.length<=64 && /^crop-plot-\d+$/.test(key) && !used.has(key);
    if(valid)used.add(key);
    g.plots.push({x,y,...(valid?{kind,age,key}:empty())});
  }
}

export function hoeTarget(g,face,remove) {
  const x=center(g.h.x+face*(CELL+6)),y=g.h.y;
  return {type:'till',slot:3,x,y,remove};
}

export function till(g,target) {
  const {x,y,remove}=target;
  if(quickItem(g,g.quickSlot)!=='hoe' || !g.h.grounded || g.h.y!==y ||
     Math.abs(x-g.h.x)>CELL*2 || y%CELL || !soil(g,x,y))return 'Встань на ровную землю';
  const plot=g.plots.find(p=>p.x===x && p.y===y);
  if(remove) {
    if(!plot || plot.kind)return 'Убрать можно только пустую грядку';
    g.plots.splice(g.plots.indexOf(plot),1);
    return 'Грядка убрана';
  }
  if(plot)return 'E · посадить или собрать';
  if(filled(g,x,y-CELL) || !spaceFree(g,x,y))return 'Освободи землю перед собой';
  g.plots.push({x,y,...empty()});
  g.sounds.push('plant');
  return 'Грядка готова · E посадить';
}

function seedKind(g) {
  return kindForSeed(quickItem(g,g.quickSlot))?.id ?? 'crop';
}

// Harvesting consumes the selected plant, so the same pair cannot pay twice.
// Prefer a ripe partner, then the left bed, regardless of creation order.
function partner(g,plot) {
  let waiting;
  for(const side of [-1,1]) {
    const other=g.plots.find(p=>p.y===plot.y && p.x===plot.x+side*CELL);
    if(!other?.kind)continue;
    const hybrid=cross(plot.kind,other.kind);
    if(!hybrid)continue;
    const left=growthFor(other.kind)-other.age;
    if(left<=0)return {hybrid,left:0};
    waiting??={hybrid,left};
  }
  return waiting;
}

export function plotPrompt(g,plot) {
  if(!plot.kind) {
    const kind=seedKind(g);
    return {label:'E · Посадить · '+itemName(kind),kind};
  }
  const left=growthFor(plot.kind)-plot.age;
  const pair=partner(g,plot);
  const seconds=age=>Math.ceil(age/practiceRate(g.professions,'farming'))+' с';
  const name=itemName(plot.kind);
  if(left>0)return {label:name+' · '+seconds(left)+(pair?' · пара '+pair.hybrid.name:'')};
  if(!pair)return {label:'E · Собрать · '+name};
  if(pair.left)return {label:'E · Собрать · '+name+' или ждать '+seconds(pair.left)+' · '+pair.hybrid.name};
  return {label:'E · Собрать · '+name+' + '+pair.hybrid.seedName};
}

export function tend(g,target,nextKey) {
  const plot=target.entity;
  if(!g.plots.includes(plot) || Math.abs(plot.x-g.h.x)>30 || Math.abs(plot.y-g.h.y)>12 ||
     target.cropKey!==plot.key)return;
  if(!plot.kind) {
    const kind=target.kind;
    if(!kind || kind!==seedKind(g))return;
    if(kind!=='crop' && !removeStock(g,kindFor(kind).seed,1))return;
    let key=nextKey(g,'plot');
    // A wrapped or restored sequence may still point at a growing plant.
    if(g.plots.some(p=>p.key===key)) {
      const live=new Set(g.plots.map(p=>p.key));
      while(live.has(key))key=nextKey(g,'plot');
    }
    Object.assign(plot,{kind,age:0,key});
    g.sounds.push('plant');
    return 'Посажено · '+itemName(kind);
  }
  if(plot.age<growthFor(plot.kind))return plotPrompt(g,plot).label;
  const kind=kindFor(plot.kind);
  const harvest=plot.kind==='crop'?{crop:1,apple:1}:{[kind.produce]:1,[kind.seed]:1};
  const pair=partner(g,plot);
  if(pair?.left===0)harvest[pair.hybrid.seed]=1;
  if(!canAddStock(g,harvest))return 'В рюкзаке нет места';
  for(const [item,count] of Object.entries(harvest))addStock(g,item,count);
  noteHarvest(g.professions,plot.key);
  Object.assign(plot,empty());
  g.sounds.push('loot');
  if(pair?.left===0)return itemName(kind.id)+' + '+pair.hybrid.seedName;
  return Object.keys(harvest).map(itemName).join(' + ');
}

export function growPlots(g,dt) {
  if(!g.plots?.length)return;
  const step=dt*practiceRate(g.professions,'farming');
  for(const p of g.plots)if(p.kind)p.age=Math.min(growthFor(p.kind),p.age+step);
}
