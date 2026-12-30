import { series } from './series.js';
import { award } from './progression.js';
import { durability } from './bow.js';
import { rarityFor } from './rarity.js';
import { stationNames, workshopRecipes } from './workshop.js';
import { nearbyChests } from './chests.js';
import { insert, materials, stockCount, withdraw } from './stock.js';
import { syncInventory } from './inventory.js';
import { CELL } from './grid.js';
import { ITEMS } from './catalog.js';
import { batchLimit, noteAlchemy, noteCooking, noteSmithing } from './professions.js';

export const STATIONS = Object.freeze(Object.values(stationNames));

export function recipeKnown(g, id) {
  return id === 'R001' || id === 'R002' || g.knownRecipes?.has(id) === true;
}

export const RECIPES = Object.freeze([
  { id:'R001', inputs:[{item:'wood',count:4}], output:{item:'workbench',count:1} },
  { id:'R002', station:'верстак', inputs:[{item:'wood',count:6}], output:{item:'chest',count:1} },
  { id:'R003', station:'верстак', inputs:[{item:'stone',count:8},{item:'wood',count:2}], output:{item:'furnace',count:1} },
  { id:'R030', station:'верстак', inputs:[{item:'wood',count:1}], output:{item:'plank',count:2} },
  { id:'R035', station:'наковальня', inputs:[{item:'iron',count:1}], output:{item:'nail',count:8} },
  { id:'R150', station:'верстак', inputs:[{item:'plank',count:3},{item:'nail',count:2}], output:{item:'fence',count:3} },
  { id:'R153', station:'верстак', inputs:[{item:'stone',count:3}], output:{item:'paving',count:4} },
  { id:'R157', station:'верстак', inputs:[{item:'stone',count:4},{item:'wood',count:2}], output:{item:'campfire',count:1} },
  { id:'R004', station:'верстак', inputs:[{item:'iron',count:4},{item:'stone',count:2}], output:{item:'anvil',count:1} },
  ...workshopRecipes,
]);

export function workbenchInRange(g, w) {
  return Math.hypot(w.x - g.h.x, w.y - g.h.y) <= 3 * CELL;
}

export function nearWorkbench(g) {
  return g.workbenches.some(w => workbenchInRange(g, w));
}

const slotOf = (item) => (Object.hasOwn(ITEMS, item) ? ITEMS[item].slot : undefined);
const validAmount = (n) => Number.isSafeInteger(n) && n > 0;
const amountAt = (source, slot) => {
  const n = source[slot];
  return Number.isFinite(n) && n > 0 ? n : 0;
};

function craftable(part) {
  if (part.flags?.noCraft) return false;
  if (part.rarity === undefined) return true;
  const rarity = rarityFor(part.rarity);
  return !!rarity && !rarity.flags.noCraft;
}

function validRecipe(recipe, product) {
  return (
    recipe !== null &&
    typeof recipe === 'object' &&
    typeof recipe.id === 'string' &&
    recipe.id !== '' &&
    (recipe.station === undefined || STATIONS.includes(recipe.station)) &&
    Array.isArray(recipe.inputs) &&
    recipe.inputs.length > 0 &&
    recipe.inputs.every((input) => input !== null && typeof input === 'object' &&
      (product ? materials.includes(input.item) : slotOf(input.item) !== undefined) && validAmount(input.count)) &&
    recipe.output !== null &&
    typeof recipe.output === 'object' &&
    craftable(recipe.output) &&
    (product ? recipe.output.item === product : slotOf(recipe.output.item) !== undefined) &&
    validAmount(recipe.output.count) &&
    (recipe.returns === undefined || (Array.isArray(recipe.returns) && recipe.returns.every(part =>
      part !== null && typeof part === 'object' && craftable(part) &&
      (product ? materials.includes(part.item) : slotOf(part.item) !== undefined) && validAmount(part.count))))
  );
}

const MAX_AMOUNT = 999;

// Plan against independent copies of distinct bags. Repeated ingredients use
// the already reduced draft; repeated references never count the same bag twice.
function craftPlan(sources, recipe, product) {
  if (!validRecipe(recipe, product) || !Array.isArray(sources) || sources.length === 0 || !sources.every(Array.isArray)) return null;
  const unique = [...new Set(sources)];
  const slots = Object.values(ITEMS).map(item => item.slot);
  if (unique.some(source => slots.some(slot => source[slot] !== undefined &&
    (!Number.isInteger(source[slot]) || source[slot] < 0 || source[slot] > MAX_AMOUNT)))) return null;
  const drafts = unique.map(source => [...source]);
  for (const input of recipe.inputs) {
    const slot = slotOf(input.item);
    let left = input.count;
    for (const draft of drafts) {
      const take = Math.min(left, amountAt(draft, slot));
      if (take > 0) draft[slot] -= take;
      left -= take;
      if (left === 0) break;
    }
    if (left !== 0) return null;
  }
  if (product) return {unique, drafts, slots};
  for (const output of [recipe.output, ...(recipe.returns ?? [])]) {
    const outSlot = slotOf(output.item);
    const result = amountAt(drafts[0], outSlot) + output.count;
    if (!Number.isSafeInteger(result) || result > MAX_AMOUNT) return null;
    drafts[0][outSlot] = result;
  }
  return { unique, drafts, slots };
}

// Pure availability check includes room for the result after consumption.
export function canCraft(sources, recipe) {
  return craftPlan(sources, recipe) !== null;
}

// Atomically commit the successful plan, respecting the v1 limit per slot.
export function applyCraft(sources, recipe) {
  const plan = craftPlan(sources, recipe);
  if (!plan) return false;
  for (let i = 0; i < plan.unique.length; i++) {
    for (const slot of plan.slots) {
      if (plan.drafts[i][slot] !== plan.unique[i][slot]) plan.unique[i][slot] = plan.drafts[i][slot];
    }
  }
  return true;
}

// Plan every ingredient and the entire output on copies. A repeated chest or
// slots reference represents one stock, including while collecting costs.
const practice = new Map([
  ...RECIPES.filter(r=>r.station===stationNames.anvil).map(r=>[r.id,['smithing',noteSmithing]]),
  ...RECIPES.filter(r=>r.id>='R124' && r.id<='R128').map(r=>[r.id,['alchemy',noteAlchemy]]),
  ...RECIPES.filter(r=>r.station===stationNames.kitchen).map(r=>[r.id,['cooking',noteCooking]]),
]);

const bowRepair={id:'repairBow',station:'верстак',inputs:[{item:'plank',count:1},{item:'fiber',count:1}],output:{item:'bow',count:1}};
function chestSources(g) {
  return [...new Set(nearbyChests(g).map(chest => chest.slots))]
    .filter(cells => cells !== g.pack.cells);
}

function stationAvailable(g, recipe) {
  return !recipe.station || (recipe.station === 'верстак' ? nearWorkbench(g) :
    (g.stations ?? []).some(station => stationNames[station.item] === recipe.station && workbenchInRange(g,station)));
}

// Scope the counts to one catalog query. Only a full plan can confirm
// that the output and returned containers fit after consuming the inputs.
export function recipePreview(g) {
  let stock;
  function supplies() {
    if (!stock) {
      const chests = chestSources(g), nearby = new Map();
      for (const cells of chests) for (const cell of cells) if (cell)
        nearby.set(cell.item, (nearby.get(cell.item) ?? 0) + cell.count);
      stock = {chests, nearby};
    }
    return stock;
  }
  function details(recipe,batches=1) {
    return fixturePlan(g,recipe.output.item,batches,{recipeId:recipe.id,stock:supplies()})?.info;
  }
  function ready(recipe) {
    if (!stationAvailable(g, recipe)) return false;
    const {nearby} = supplies();
    if (recipe.inputs.some(({item,count}) =>
      (nearby.get(item) ?? 0) + stockCount(g,item) < count)) return false;
    return details(recipe).ready;
  }
  return {details,ready};
}

function fixturePlan(g, product, batches, {recipeId,repair=false,stock}) {
  // Product-only callers keep the original route. An explicit ID must match both fields.
  const base = repair ? bowRepair : RECIPES.find(r => r.output.item === product &&
    (recipeId === undefined || r.id === recipeId));
  if (!base || !validRecipe(base, product)) return null;
  const skill = practice.get(base.id);
  const maxBatch = skill ? batchLimit(g.professions,skill[0]) : 1;
  if (!Number.isInteger(batches) || batches < 1 || batches > maxBatch) return null;
  const scale = part => ({...part, count:part.count*batches});
  const recipe = batches === 1 ? base : {...base, inputs:base.inputs.map(scale), output:scale(base.output),
    ...(base.returns && {returns:base.returns.map(scale)})};
  // Explicit crafting may spend favorites and quick-linked stacks. Withdraw
  // clears exhausted links on the draft before a kit reuses the same cell.
  const pack = {...g.pack, cells:g.pack.cells.slice()};
  const sources = (stock?.chests ?? chestSources(g))
    .map(cells => ({cells, draft:null}));
  // R030 consumes one log, pack first, in the same order as withdraw below.
  const species = recipe.id==='R030' ? (pack.cells.find(c=>c?.item==='wood') ??
    sources.flatMap(s=>s.cells).find(c=>c?.item==='wood'))?.species : undefined;
  const changes = [];
  const costs = recipe.inputs.map(({item,count}) => {
    const carried = stockCount(g,item);
    const nearby = stock ? (stock.nearby.get(item) ?? 0) : sources.reduce((sum,{cells}) => sum + cells.reduce((n,stack) =>
      n + (stack?.item === item ? stack.count : 0), 0), 0);
    let remaining = count - withdraw(pack,item,count);
    for (const source of sources) {
      if (!remaining) break;
      const cells = source.draft ?? source.cells;
      for (let slot = 0; remaining && slot < cells.length; slot++) {
        const stack = cells[slot];
        if (stack?.item !== item) continue;
        const used = Math.min(stack.count, remaining);
        source.draft ??= cells.slice();
        source.draft[slot] = used === stack.count ? null : {...stack, count:stack.count-used};
        remaining -= used;
      }
    }
    return {item,count,have:carried+nearby,missing:remaining,nearby};
  });
  for (const {cells,draft} of sources) {
    if (!draft) continue;
    for (let slot = 0; slot < cells.length; slot++) {
      if (cells[slot] !== draft[slot]) changes.push({cells,slot,next:draft[slot]});
    }
  }
  const have = costs.reduce((sum,cost) => sum + cost.have, 0);
  const missing = costs.reduce((sum,cost) => sum + cost.missing, 0);
  const nearby = costs.reduce((sum,cost) => sum + cost.nearby, 0);
  const known = repair || recipeKnown(g,recipe.id);
  const stationReady = stationAvailable(g, recipe);
  const space = !missing && (repair || [recipe.output, ...(recipe.returns ?? [])]
    .every(({item,count}) => insert(pack,item,count,species) === count));
  // Found ore can replace mined ore, but the preceding tool is still required and kept.
  const previous=series[product]?.previousTool;
  const needsTool=previous && !stockCount(g,previous) &&
    !sources.some(({cells})=>cells.some(c=>c?.item===previous));
  const info = {recipe, batches, maxBatch, have, nearby, missing, stationReady, space, known, costs,
    ...(needsTool && {missingTool:(series[previous].kind==='axe'?'Нужен ':'Нужна ')+series[previous].name.toLowerCase()}),
    ready:known && stationReady && space && !needsTool, kits:stockCount(g,product)};
  return {info,pack,changes};
}

export function fixtureInfo(g, product, batches = 1, recipeId) {
  return fixturePlan(g,product,batches,{recipeId})?.info;
}

export function recipeVisible(info, filter = 'all') {
  if (!info) return false;
  if (filter === 'ready') return info.ready;
  if (filter === 'hand') return !info.recipe.station;
  if (filter === 'bench') return info.recipe.station === 'верстак';
  return filter === 'all';
}

export function repairBow(g,slot) {
  const bow=g.pack.cells[slot];
  if(bow?.item!=='bow' || durability(bow)>=100)return false;
  const plan=fixturePlan(g,'bow',1,{repair:true});
  if(!plan?.info.ready)return false;
  plan.pack.cells[slot]={...bow,durability:100};
  delete plan.pack.cells[slot].wearQuarter;
  commitPlan(g,plan);
  return true;
}

function commitPlan(g,plan){
  for (const {cells,slot,next} of plan.changes) cells[slot] = next;
  g.pack = plan.pack;
  syncInventory(g);
}
export function makeFixture(g, product, batches = 1, recipeId) {
  const plan = fixturePlan(g, product, batches, {recipeId});
  if (!plan?.info.ready) return false;
  commitPlan(g,plan);
  award(g,'recipe',plan.info.recipe.id);
  const skill = practice.get(plan.info.recipe.id);
  if (skill) for (let i=0; i<batches; i++) skill[1](g.professions);
  return true;
}

export const makeChest = g => makeFixture(g, 'chest');
