import { BEACON_ITEMS, itemCount } from './catalog.js';
import { fixtureInfo, RECIPES, recipeKnown } from './craft.js';
import { CELL, materialAt } from './grid.js';
import { itemName } from './inventory.js';
import { points } from './level.js';
import { ORES } from './ore-veins.js';
import { recipeHint } from './recipe-discovery.js';
import { growthFor, hybrids } from './seeds.js';
import { BEACON, beds, ground } from './valley.js';
import { stationNames } from './workshop.js';

export const paths=['workshop','metal','garden','fishing','weapon','magic','biome','home'];
export const guideModes = {novice:'Новичок', standard:'Кратко', off:'Выкл.'};
const recipes = new Map(RECIPES.map(recipe=>[recipe.id,recipe]));
const contexts = ['tree','pick','station','full','death','pack','equip','ore','smelt','bench','skills'];
const milestones = ['plant', ...BEACON_ITEMS, 'beacon', 'cast'];
const records = [...contexts, ...milestones];
const metal = new Set(ORES.map(item=>item.slice(0,-3)).concat('bronze','steel','deepAlloy'));
const isMode = mode => typeof mode==='string' && Object.hasOwn(guideModes,mode);

export function createGuide(saved, fallbackMode='novice') {
  const mode=isMode(saved?.mode) ? saved.mode : isMode(fallbackMode) ? fallbackMode : 'novice';
  return {
    mode, enabledBefore:mode!=='off' || saved?.enabledBefore===true, collapsed:saved?.collapsed===true,
    seen:new Set(records.filter(id=>Array.isArray(saved?.seen) && saved.seen.includes(id))),
    path:paths.includes(saved?.path) ? saved.path : null,
    tracked:recipes.has(saved?.tracked) ? saved.tracked : null,
    axe:['R060','R064','R068','R072'].includes(saved?.axe) ? saved.axe : 'R060',
    pick:['R059','R063','R067','R071'].includes(saved?.pick) ? saved.pick : 'R059',
    station:recipes.has(saved?.station) ? saved.station : null,
    hints:[], idle:0, quiet:0, signal:0, marker:null, lastGoal:null,
  };
}

// Never save a live target, a transient tip, or a timer tied to the previous session.
export function saveGuide(g) {
  const {mode,collapsed,seen,tracked,axe,pick,station}=g.guide;
  return {mode,path:g.guide.path,enabledBefore:g.guide.enabledBefore,collapsed,seen:[...seen],tracked,axe,pick,station};
}

export function setGuideMode(g,mode) {
  if (!isMode(mode)) return;
  Object.assign(g.guide,{mode,enabledBefore:true,collapsed:false,hints:[],marker:null,idle:0,signal:0});
}

const treeRecipes={green:'R060',maple:'R064',mushroom:'R068',jungle:'R072'};
const pickRecipes={'медная':'R059','бронзовая':'R063','железная':'R067','стальная':'R071'};
export function guideEvent(g,id,data) {
  const book=g.guide;
  if (!book || !records.includes(id)) return;
  const first=!book.seen.has(id);
  book.seen.add(id);
  if (id==='tree') book.axe=treeRecipes[data?.entity?.style] ?? 'R060';
  if (id==='pick') book.pick=pickRecipes[String(data).split(' ')[1]] ?? 'R059';
  if (id==='station') book.station=recipes.has(data) ? data : null;
  if (book.mode==='off' || !contexts.includes(id)) return;
  const refusal=['tree','pick','station','full'].includes(id);
  if (!first && !refusal) return;
  if (book.mode==='standard' && !refusal && id!=='death' && id!=='skills') return;
  const current=book.hints.find(hint=>hint.id===id);
  if (current) {
    if (refusal) current.more=true;
    return;
  }
  const hint={id,remaining:refusal?10:6,more:!first};
  if (refusal || id==='death') book.hints.unshift(hint);
  else book.hints.push(hint);
}

function garden(g) {
  const plot=g.plots?.find(p=>p.kind==='crop' && p.age>=growthFor('crop'));
  if (plot) return {id:'crop',plot};
  const planted=g.crops.findIndex((age,i)=>age>=growthFor('crop') && g.cropKinds[i]==='crop');
  if (planted>=0) return {id:'crop',index:planted};
  const growing=g.crops.findIndex((age,i)=>age>=0 && g.cropKinds[i]==='crop');
  if (growing>=0) return {id:'grow',index:growing};
  const active=g.plots?.find(p=>p.kind==='crop');
  if (active) return {id:'grow',plot:active};
  const index=g.crops.lastIndexOf(-1);
  if (index>=0) return {id:'plant',index};
  return {id:'clear',index:g.crops.findIndex((age,i)=>age>=growthFor(g.cropKinds[i]))};
}

// Re-evaluate supplies after spending or storing them. Discovery history is
// separate from what can actually be offered to the beacon right now.
export function guideGoal(g) {
  const book=g.guide;
  if (g.lit) return !g.knowsSpark ? 'learn' : book.seen.has('cast') || g.sparkHits>0 ? 'next' : 'cast';
  if (!itemCount(g.bag,'crop')) return garden(g).id;
  if (!itemCount(g.bag,'stone')) return 'stone';
  if (!itemCount(g.bag,'wood')) return 'wood';
  if (!itemCount(g.bag,'spark')) return !book.seen.has('pack') && book.mode==='novice' ? 'pack' : 'spark';
  return 'beacon';
}

export function tickGuide(g,dt) {
  const book=g.guide;
  if (!book) return;
  if (book.marker && (book.marker.remaining-=dt)<=0) book.marker=null;
  if (book.mode==='off') return;
  if (!book.seen.has('plant') && (g.crops.some((age,i)=>age>=0 && g.cropKinds[i]==='crop') ||
      g.plots?.some(p=>p.kind==='crop'))) book.seen.add('plant');
  for (const id of BEACON_ITEMS) if (g.lit || itemCount(g.bag,id)>0) book.seen.add(id);
  if (g.lit) book.seen.add('beacon');
  if (g.sparkHits>0) book.seen.add('cast');
  if (!book.seen.has('skills') && points(g)>0) guideEvent(g,'skills');
  if (!book.seen.has('bench') && (g.workbenches.length || g.workbenchKits)) guideEvent(g,'bench');
  if (!book.seen.has('ore') && g.pack.cells.some(cell=>cell && ORES.includes(cell.item))) guideEvent(g,'ore');
  if (!book.seen.has('smelt') && g.pack.cells.some(cell=>cell && metal.has(cell.item))) guideEvent(g,'smelt');
  const goal=guideGoal(g);
  if (book.lastGoal!==goal) {
    if (book.lastGoal && !book.seen.has('cast') && !g.lit && !book.collapsed) {
      book.signal=1.8;
      if (!book.quiet && !g.sounds.length) g.sounds.push('click');
    }
    book.lastGoal=goal;
    book.idle=0;
  }
  if (g.h.hurt>0 || g.h.guarding || g.miniBoss || g.expedition ||
      g.slimes.some(m=>m.hp>0 && !m.respawn && Math.abs(m.x-g.h.x)<68 && Math.abs(m.y-g.h.y)<54 &&
        (m.warning || m.hurt>0 || m.attacking || g.h.action?.tool===0))) book.quiet=2.5;
  else book.quiet=Math.max(0,book.quiet-dt);
  if (book.quiet || book.collapsed || g.respawn>0) return;
  book.signal=Math.max(0,book.signal-dt);
  if (book.hints.length) {
    if ((book.hints[0].remaining-=dt)<=0) book.hints.shift();
  } else if (book.mode==='novice') book.idle=Math.min(60,book.idle+dt);
}

export function guideRecipe(g,id) {
  const recipe=recipes.get(id);
  if (!recipe) return null;
  const item=recipe.output.item;
  // Never show the cost, station or craft button for undiscovered recipes.
  if (!recipeKnown(g,id)) return {id,item,known:false,hint:recipeHint(id)};
  const info=fixtureInfo(g,item,1,id);
  const station=recipe.station;
  const hint=!info.stationReady ? 'Подойди к станции · '+station :
    info.missingTool || (info.missing ? 'Собери материалы' : !info.space ? 'Освободи место в рюкзаке' : 'Можно изготовить');
  return {id,item,known:true,station,hint,costs:info.costs,ready:info.ready};
}

export function trackGuideRecipe(g,id) {
  if (id!==null && !recipes.has(id)) return false;
  const book=g.guide;
  Object.assign(book,{tracked:id,collapsed:false,hints:[],idle:0});
  return true;
}

function closest(g,objects,valid) {
  let best, distance=Infinity;
  for (const object of objects) {
    if (!valid(object)) continue;
    const d=Math.hypot(object.x-g.h.x,object.y-g.h.y);
    if (d<distance) {best=object;distance=d;}
  }
  return best;
}

export function guideTarget(g,id) {
  if (id==='tree' || id==='wood') return closest(g,g.nodes,n=>n.kind==='tree' && !n.respawn &&
    (!n.style || n.style==='shade' || n.style==='woodland'));
  if (id==='stone') return closest(g,g.nodes,n=>n.kind==='ore' && !n.respawn);
  if (id==='spark') return closest(g,g.coinDrops,d=>d.spark) ??
    closest(g,g.slimes,m=>(!m.id || m.id==='slime') && m.hp>0 && !m.respawn);
  if (['plant','grow','crop','clear'].includes(id)) {
    const {index,plot}=garden(g);
    if (plot) return plot;
    const x=beds[index<0 ? 0 : index];
    return {x,y:ground(x)};
  }
  if (id==='beacon' || id==='learn') return {x:BEACON,y:ground(BEACON)};
  if (id==='home' || id==='death') return {x:109,y:ground(109)};
  if (id==='note') return {x:251,y:ground(251)};
  if (id==='pack' || id==='equip' || id==='full') return {button:'pack'};
  if (id==='skills') return {button:'quest'};
  if (id==='biome' && g.map.biomeAt) {
    for (let x=BEACON;x<g.map.east;x+=CELL)
      if (g.map.biomeAt(x,0)==='jungle') return {x,y:g.map.ground(x)};
  }
  if (id==='garden') return closest(g,g.plots??[],()=>true) ?? guideTarget(g,'bench');
  const flower=hybrids.find(h=>h.id===id);
  if (flower) {
    const plots=g.plots??[];
    return closest(g,plots,p=>p.kind===id && p.age>=flower.growth) ??
      closest(g,plots,p=>p.kind===id) ?? closest(g,plots,p=>flower.parents.includes(p.kind)) ??
      guideTarget(g,'garden');
  }
  if (id==='chest') return closest(g,g.chests,()=>true) ?? guideTarget(g,'bench');
  if (id==='plank') return guideTarget(g,'bench');
  if (id==='glass' || id==='vial') return guideTarget(g,'furnace');
  if (Object.hasOwn(stationNames,id))
    return closest(g,g.stations,s=>s.item===id) ?? guideTarget(g,'bench');
  if (['mintSeeds','fiber','sand','berry','crystal','mushroom'].includes(id))
    return closest(g,g.workshopSites,s=>s.item===id && !(s.cooldown>0));
  if (id==='bench') return closest(g,g.workbenches,()=>true) ?? guideTarget(g,'wood');
  if (id==='ore' || id==='copperOre') {
    // Inspect only the local vein field when explicitly requested, including
    // edits. No hidden map coordinates are cached or written into saves.
    if (!(g.mapSpec?.generatorVersion>=7)) return;
    const x0=Math.floor(g.h.x/CELL)*CELL;
    for (let d=0;d<=32;d++) for (const x of d ? [x0-d*CELL,x0+d*CELL] : [x0]) {
      if (x<g.map.west || x>=g.map.east) continue;
      for (let y=Math.floor(g.map.ground(x)/CELL)*CELL+2*CELL;y<40*CELL;y+=CELL)
        if (materialAt(g.grid,x,y,'front',g.map.baseAt)==='copperOre') return {x:x+CELL/2,y:y+CELL};
    }
  }
}

export function recipeTarget(g,info) {
  if (!info?.known) {
    const flower=hybrids.find(h=>h.recipe===info?.id);
    if(flower)return flower.id;
    if(['R003','R243'].includes(info?.id))return 'stone';
    if(['R060','R059','R012','R039'].includes(info?.id))return 'ore';
    return recipes.get(info?.id)?.inputs[0].item;
  }
  const missing=info.costs.find(cost=>cost.missing);
  if (missing) return missing.item==='copper' ? 'ore' : missing.item;
  if (info.station) {
    const item=Object.keys(stationNames).find(item=>stationNames[item]===info.station);
    if (item==='workbench') return 'bench';
    const station=closest(g,g.stations,s=>s.item===item);
    if (station) return station;
  }
  return 'pack';
}

export function showGuideTarget(g,target) {
  const found=typeof target==='string' ? guideTarget(g,target) : target;
  if (!found) return false;
  g.guide.marker={target:found,remaining:6};
  return true;
}

export function guideCost(info) {
  if (!info.known) return info.hint;
  return info.costs.map(({item,have,count})=>itemName(item)+' '+Math.min(have,count)+'/'+count).join(' · ');
}
