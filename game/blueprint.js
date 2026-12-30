import { CELL, chunkOf, materialAt, place } from './grid.js';
import { houseItem, doorAt } from './house.js';
import { buildingMaterials, wakeMaterial } from './materials.js';
import { decorSupported, colors, textures, furnishings, plumbingParts, signText, decorAt } from './decor.js';
import { stationNames } from './workshop.js';
import { filled } from './water.js';
import { spaceFree } from './chest-placement.js';
import { treasureSpace } from './treasure-space.js';
import { woodSpecies } from './backpack.js';
import { CHEST_SIZE } from './chests.js';
import { restorePlumbing } from './plumbing.js';
import { stockPlan } from './stock.js';
import { syncInventory } from './inventory.js';

const walls = ['stone','dirt'];
const blocks = [...walls,...buildingMaterials];
const objects = [...furnishings,...plumbingParts,'chest',...Object.keys(stationNames)];
const fixture = item => item==='chest' || Object.hasOwn(stationNames,item);
const tile = n => Math.floor(n/CELL);
const point = (app,x,y) => ({x:tile(x+app.cam),y:tile(y-app.viewTop)});
const inside = (plan,x,y) => x>=0 && x<plan.width && y>=0 && y<plan.height;

// Coordinates count cells from the top left. Doors and tall furniture anchor at the foot.
export function footprint({x,y,item}) {
  if (item==='table' || item==='bed') return [[x,y],[x+1,y]];
  if (item==='rack' || item==='mannequin' || houseItem(item)==='door') return [[x,y],[x,y-1]];
  return [[x,y]];
}

function validPart(layer,item) {
  if (typeof item!=='string') return false;
  if (layer==='object') return objects.includes(item);
  if (layer==='back') return item==='wall' || walls.includes(item);
  return layer==='front' && (blocks.includes(item) || houseItem(item) && !item.endsWith('Top'));
}

// Whitelist structural data on capture and load. Never retain chest slots,
// display stacks, stored liquids or a bed's respawn binding.
function clean(plan) {
  const {width,height,parts} = plan ?? {};
  const dimension = n => Number.isInteger(n) && n>0 && n<=256;
  if (!dimension(width) || !dimension(height) || !Array.isArray(parts) ||
      !parts.length || parts.length>2*width*height) return null;
  const result = {width,height,parts:[]}, occupied = new Set();
  for (const p of parts) {
    const {x,y,layer,item} = p ?? {};
    if (!Number.isInteger(x) || !Number.isInteger(y) || !validPart(layer,item)) return null;
    for (const [u,v] of footprint(p)) {
      const key = [u,v,layer==='back'].join(',');
      if (!inside(plan,u,v) || occupied.has(key)) return null;
      occupied.add(key);
    }
    const part = {x,y,layer,item};
    if (item==='sign') part.text=signText(p.text);
    if (woodSpecies(p)) part.species=p.species;
    if (walls.includes(item) && colors.includes(p.color) && textures.includes(p.texture))
      Object.assign(part,{color:p.color,texture:p.texture});
    result.parts.push(part);
  }
  return result;
}

export function restoreBlueprint(g,save) {
  g.blueprint=clean(save?.blueprint);
  g.purchasedBlueprint=clean(save?.purchasedBlueprint);
  g.acquiredBlueprints=new Map();
  if (Array.isArray(save?.acquiredBlueprints)) {
    for (const entry of save.acquiredBlueprints) {
      if (Array.isArray(entry)) unlockBlueprint(g,entry[0],entry[1]);
    }
  }
}

export function unlockBlueprint(g,id,plan) {
  if (typeof id!=='string' || !/^[a-z][a-z0-9-]{0,63}$/.test(id) || g.acquiredBlueprints.has(id)) return false;
  const validated=clean(plan);
  if (!validated) return false;
  g.acquiredBlueprints.set(id,validated);
  return true;
}

export function acquiredPlanIds(g) {
  // null is the one unnamed purchased project supported by older saves.
  return [...(g.purchasedBlueprint?[null]:[]),...g.acquiredBlueprints.keys()];
}

export function blueprintDelta(g) {
  const blueprint=clean(g.blueprint), purchasedBlueprint=clean(g.purchasedBlueprint);
  const acquiredBlueprints=[...g.acquiredBlueprints].map(([id,plan])=>[id,clean(plan)]).filter(([,plan])=>plan);
  return {...(blueprint && {blueprint}),...(purchasedBlueprint && {purchasedBlueprint}),
    ...(acquiredBlueprints.length && {acquiredBlueprints})};
}

export function selection(a,b) {
  return {x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),
    width:Math.abs(a.x-b.x)+1,height:Math.abs(a.y-b.y)+1};
}

function fixtures(g) {
  return [...g.chests.map(c=>({x:c.x,y:c.y,item:'chest'})),
    ...g.workbenches.map(w=>({x:w.x,y:w.y,item:'workbench'})),...g.stations];
}

export function captureBlueprint(g,rect) {
  const {width,height}=rect, parts=[];
  if (width>256 || height>256) return null;
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    const u=(rect.x+x)*CELL, v=(rect.y+y)*CELL;
    for (const layer of ['back','front']) {
      // Without baseAt only edits are visible. Natural rock and soil stay in the world.
      const item=materialAt(g.grid,u,v,layer);
      if (!item) continue;
      if (houseItem(item)==='door') {
        if (!doorAt(g,u,v) || (item.endsWith('Top') ? y===height-1 : y===0)) return null;
        if (item.endsWith('Top')) continue;
      }
      const finish=g.finishes.get([u,v,layer].join(','));
      const species=g.materials.wood.get([u,v].join(','));
      parts.push({x,y,layer,item,species,color:finish?.color,texture:finish?.texture});
    }
  }
  for (const d of g.decor) {
    const part={x:tile(d.x)-rect.x,y:tile(d.y)-rect.y,item:d.item,layer:'object',text:d.text};
    if (footprint(part).some(([x,y])=>inside(rect,x,y))) parts.push(part);
  }
  for (const f of fixtures(g)) {
    const x=tile(f.x)-rect.x, y=tile(f.y-1)-rect.y;
    if (inside(rect,x,y)) parts.push({x,y,layer:'object',item:f.item});
  }
  return clean({width,height,parts});
}

export function blueprintCost(plan) {
  const costs={};
  for (const p of plan.parts) {
    const item=houseItem(p.item) ?? p.item;
    costs[item]=(costs[item] ?? 0)+1;
    if (p.color) costs.paint=(costs.paint ?? 0)+1;
  }
  return costs;
}

export function previewBlueprint(g,plan,cursor) {
  const left=cursor.x*CELL, top=(cursor.y-plan.height+1)*CELL;
  const {map,h}=g, conflicts=new Set();
  const occupied=new Set(fixtures(g).map(f=>[tile(f.x),tile(f.y-1)].join(',')));
  const supports=new Map(plan.parts.filter(p=>p.layer==='front').map(p=>[[p.x,p.y].join(','),p.item]));
  const backs=new Map(plan.parts.filter(p=>p.layer==='back').map(p=>[[p.x,p.y].join(','),p.item]));
  const at=(x,y,layer)=>(layer==='back'?backs:supports).get([(x-left)/CELL,(y-top)/CELL].join(',')) ??
    materialAt(g.grid,x,y,layer,map.baseAt);
  for (const p of plan.parts) {
    if (p.layer==='object' && !decorSupported(p.item,left+p.x*CELL,top+p.y*CELL,at))
      conflicts.add([p.x,p.y].join(','));
    for (const [u,v] of footprint(p)) {
      const x=left+u*CELL, y=top+v*CELL;
      const back=p.layer==='back';
      let blocked=x<map.west || x+CELL>map.east || y<map.top+2*CELL || y+CELL>map.bottom ||
        materialAt(g.grid,x,y,back?'back':'front',map.baseAt);
      if (!back) {
        blocked ||= filled(g,x,y) || decorAt(g,x,y) || treasureSpace(g,x,y) || occupied.has([tile(x),tile(y)].join(',')) ||
          (h.x+6>x && h.x-6<x+CELL && h.y>y && h.y-32<y+CELL) ||
          (g.spikes?.x===x && y>=g.spikes.y && y<g.spikes.y+2*CELL);
        if (fixture(p.item)) {
          const below=supports.get([u,v+1].join(','));
          const support=!!below && !['ladder','platform','slopeLeft','slopeRight'].includes(below) && !['door','gate'].includes(houseItem(below));
          blocked ||= !spaceFree(g,x+CELL/2,y+CELL,support);
        }
      }
      if (blocked) conflicts.add([u,v].join(','));
    }
  }
  return {left,top,conflicts};
}

// Stage only touched chunks. place replaces cell deltas, leaving shared cells intact.
function build(g,state) {
  const plan=clean(state.plan);
  if (!plan || state.plan!==openBlueprint(g,state.purchased,state.id).plan) return 'Проект изменился';
  if (!Number.isSafeInteger(state.anchor.x) || !Number.isSafeInteger(state.anchor.y)) return 'Выберите место';
  const {left,top,conflicts}=previewBlueprint(g,plan,state.anchor);
  if (conflicts.size) return 'Есть помехи';
  const inputs=Object.entries(blueprintCost(plan)).map(([item,count])=>({item,count}));
  const pack=stockPlan(g,inputs,[]);
  if (!pack) return 'Не хватает материалов';

  const grid={chunks:{...g.grid.chunks}};
  const chests=[], workbenches=[], stations=[], decor=[], finishes=[], fronts=[];
  let id=g.chests.reduce((max,c)=>Math.max(max,c.id),0);
  // Wood is priced by quantity. Preserve the species actually spent, in withdrawal order.
  const wood=[];
  for (const [slot,c] of g.pack.cells.entries()) {
    if (c?.item!=='wood') continue;
    const spent=c.count-(pack.cells[slot]?.count ?? 0);
    for (let i=0;i<spent;i++) wood.push(woodSpecies(c));
  }
  let usedWood=0;
  for (const p of plan.parts) {
    const x=left+p.x*CELL, y=top+p.y*CELL, {item,layer}=p;
    if (fixture(item)) {
      const pos={x:x+CELL/2,y:y+CELL};
      if (item==='chest') {
        if (!Number.isSafeInteger(++id)) return 'Нет номера сундука';
        chests.push({...pos,id,slots:Array(CHEST_SIZE).fill(null)});
      } else if (item==='workbench') workbenches.push(pos);
      else stations.push({...pos,item});
    } else if (layer==='object') {
      const entry={x,y,item};
      if (item==='sign') entry.text=p.text;
      restorePlumbing(entry,null);
      decor.push(entry);
    } else {
      const key=chunkOf(x);
      if (grid.chunks[key]===g.grid.chunks[key]) grid.chunks[key]={...g.grid.chunks[key]};
      if (!place(grid,x,y,item,layer,g.map.baseAt).ok) return 'Есть помехи';
      if (houseItem(item)==='door' &&
          !place(grid,x,y-CELL,item.replace('Bottom','Top'),layer,g.map.baseAt).ok) return 'Есть помехи';
      if (layer==='front') fronts.push({x,y,species:item==='wood'?wood[usedWood++]:undefined});
      if (p.color) finishes.push({x,y,layer,color:p.color,texture:p.texture});
    }
  }

  g.used=true;
  g.grid=grid;
  g.pack=pack;
  syncInventory(g);
  for (const f of finishes) g.finishes.set([f.x,f.y,f.layer].join(','),f);
  for (const {x,y,species} of fronts) {
    if (species) g.materials.wood.set([x,y].join(','),species);
    wakeMaterial(g,x,y);
  }
  if (fronts.length && g.water) g.water.settled=false;
  for (const c of chests) g.chests.push(c);
  for (const w of workbenches) g.workbenches.push(w);
  for (const s of stations) g.stations.push(s);
  for (const d of decor) g.decor.push(d);
  return null;
}

export function openBlueprint(g,purchased=!g.blueprint,id=acquiredPlanIds(g)[0]) {
  const plan=purchased ? (id===null?g.purchasedBlueprint:g.acquiredBlueprints.get(id)) : g.blueprint;
  return plan ? {stage:'preview',plan,purchased,id:purchased?id:null} : {stage:'select'};
}

export function clickBlueprint(g,app,x,y,secondary,hitId) {
  const state=app.blueprint;
  if (secondary || hitId==='blueprint-close') return true;
  if (hitId==='blueprint-new') app.blueprint={stage:'select'};
  else if (hitId==='blueprint-save' && state.stage==='draft') {
    g.blueprint=state.plan;
    app.blueprint=openBlueprint(g);
  } else if (hitId==='blueprint-previous' && g.blueprint) app.blueprint=openBlueprint(g,false);
  else if (hitId==='blueprint-purchased') app.blueprint=openBlueprint(g,true);
  else if (hitId==='blueprint-next' && state.purchased) {
    const ids=acquiredPlanIds(g);
    const next=ids[(ids.indexOf(state.id)+1)%ids.length];
    app.blueprint=openBlueprint(g,true,next);
  } else if (state.stage==='preview') {
    if (hitId==='blueprint-build' && state.anchor) {
      state.error=build(g,state);
      if (!state.error) return true;
    } else if (hitId==='blueprint-move') app.blueprint=openBlueprint(g,state.purchased,state.id);
    else if (!hitId) app.blueprint={...state,anchor:point(app,x,y),error:null};
  } else if (!hitId && state.stage==='select') {
    const cell=point(app,x,y);
    if (!state.first) app.blueprint={stage:'select',first:cell};
    else {
      const rect=selection(state.first,cell);
      const plan=captureBlueprint(g,rect);
      app.blueprint=plan ? {stage:'draft',rect,plan} : {stage:'select',error:true};
    }
  }
  return false;
}

export const blueprintCursor = app => point(app,app.px,app.py);
