import { recipePreview, recipeKnown, recipeVisible, RECIPES, STATIONS } from './craft.js';
import { itemName } from './inventory.js';
import { stationNames } from './workshop.js';

const pageSize = 6;
const sorted = [...RECIPES].sort((a,b) => STATIONS.indexOf(a.station) - STATIONS.indexOf(b.station));

export function resetBook(app) {
  Object.assign(app, { batch:null, recipeFilter:'all', recipePage:0, selectedStation:null, recipeId:null,
    recipeQuery:'', recipeTyping:false, recipeBag:false, stationMenu:false, recipeTrail:[] });
}

// The middle dot separates the item and its material in display names.
// Keep input editable, normalizing spacing only for matching.
const searchable = value => value.toLowerCase().replace(/[ ·]+/g,' ').trim();
const searchLabels = new Map();
function matches(recipe, query) {
  let label=searchLabels.get(recipe);
  if (label===undefined) {
    label=searchable(itemName(recipe.output.item))+'\n'+searchable(recipe.title ?? '');
    // Tool requirements use adjectives, while catalog names group by material.
    const [tool,metal]=label.split('\n')[0].split(' ');
    const stem={медь:'медн',бронза:'бронзов',железо:'железн',сталь:'стальн',глубинный:'глубинн'}[metal];
    if(stem && ['топор','кирка','лопата','молот'].includes(tool))
      label+='\n'+stem+(tool.endsWith('а')?'ая':'ый')+' '+tool;
    searchLabels.set(recipe,label);
  }
  return label.includes(query);
}

function catalog(g, app, preview) {
  const filter = app.recipeFilter ?? 'all';
  const query = app.recipeQuery ? searchable(app.recipeQuery) : '';
  const ready = filter === 'ready' && (preview ?? recipePreview(g)).ready;
  const known = [], hidden = [];
  for (const recipe of sorted) {
    if (app.selectedStation && app.selectedStation !== recipe.station) continue;
    if (filter !== 'ready' && !recipeVisible({recipe},filter)) continue;
    if (!recipeKnown(g,recipe.id)) {
      if (!query && filter !== 'ready') hidden.push(recipe);
      continue;
    }
    if (query && !matches(recipe, query)) continue;
    if (ready && !ready(recipe)) continue;
    known.push(recipe);
  }
  return known.concat(hidden);
}

export function recipePage(g, app, preview) {
  const recipes = catalog(g,app,preview);
  const pages = Math.max(1, Math.ceil(recipes.length / pageSize));
  const requested = Number.isSafeInteger(app.recipePage) ? app.recipePage : 0;
  const page = Math.max(0, Math.min(requested, pages - 1));
  return {page,pages,recipes:recipes.slice(page * pageSize, (page + 1) * pageSize)};
}

export function recipePageEntries(g, app) {
  const preview = recipePreview(g);
  const {page,pages,recipes} = recipePage(g,app,preview);
  const entries = recipes
    .map(recipe => preview.details(recipe,app.batch?.id===recipe.id ? app.batch.count : 1)
      ?? preview.details(recipe));
  let current = entries.find(info => info.recipe.id === app.recipeId);
  // Spending supplies in a linked recipe can remove its parent from the ready list.
  // Keep the parent in the detail pane only, without selecting a different craft.
  if (!current && app.recipeId && app.recipeFilter === 'ready') {
    const parent = catalog(g,{...app,recipeFilter:'all'}).find(r=>r.id===app.recipeId);
    if (parent && recipeKnown(g,parent.id)) {
      const info = preview.details(parent);
      if (!info.ready) current = info;
    }
  }
  return { entries, current:current ?? entries[0], page, pages };
}

export function markRecipesRead(g, app) {
  if (!app.chestOpen || !app.chestCraft || !g.newRecipes?.size) return;
  const {entries,current} = recipePageEntries(g,app);
  for (const info of app.recipeBag || app.stationMenu ? [current] : [...entries,current]) {
    if (info?.known) g.newRecipes.delete(info.recipe.id);
  }
}

export function linkedRecipe(g, info, item) {
  if (!info?.known) return;
  if (info.costs.some(cost => cost.item === item) ||
      (info.recipe.station && stationNames[item] === info.recipe.station))
    return RECIPES.find(r=>r.output.item===item && recipeKnown(g,r.id));
}

// History is per open book. Restore the recipe by ID because crafting can reorder the ready list.
export function locateRecipe(g, app, id) {
  const index = catalog(g,app).findIndex(recipe => recipe.id === id);
  app.recipeId = index < 0 ? null : id;
  if (index >= 0) app.recipePage = Math.floor(index / pageSize);
}

export function searchBook(g,app,query) {
  const input = query.includes('·') ? query.replace(/[ ·]+/g,' ') : query;
  const next = input.replace(/[^а-яёa-z0-9 -]/gi,'').slice(0,22);
  if (next === app.recipeQuery) return;
  markRecipesRead(g,app);
  app.batch = null;
  Object.assign(app,{ recipeQuery:next, recipePage:0, recipeId:null, recipeTrail:[], recipeBag:false, packHint:'' });
}

export function navigateBook(g, app, id) {
  if (id !== 'recipes:bag') app.batch = null;
  app.recipeTyping = id === 'recipes:search';
  app.packHint = '';
  if (id === 'recipes:stations') {
    if (!app.stationMenu) markRecipesRead(g,app);
    app.recipeBag = false;
    app.stationMenu = !app.stationMenu;
    return;
  }
  if (id.startsWith('station:')) {
    const index = Number(id.slice(8));
    if (!app.stationMenu || !Number.isInteger(index) || index<0 || index>STATIONS.length) return;
    app.selectedStation = STATIONS[index-1] ?? null;
    app.recipeFilter = app.recipeFilter === 'ready' ? 'ready' : 'all';
    app.recipePage = 0;
    app.recipeTrail = [];
    app.recipeId = null;
    app.stationMenu = false;
    return;
  }
  if (app.stationMenu && /^(recipe:|recipes:(next|prev))/.test(id)) return;
  app.stationMenu = false;
  if (id === 'recipes:search') return;
  if (id === 'recipes:clear') return searchBook(g,app,'');
  if (id === 'recipes:bag') {
    markRecipesRead(g,app);
    app.recipeBag = !app.recipeBag;
    return;
  }
  if (id === 'recipes:back') {
    const previous = app.recipeTrail?.pop();
    if (!previous) return;
    markRecipesRead(g,app);
    Object.assign(app,previous);
    locateRecipe(g,app,previous.recipeId);
    if (app.recipeFilter === 'ready') app.recipeId = previous.recipeId;
    return;
  }
  if (id === 'recipes:reveal') {
    const {current}=recipePageEntries(g,app);
    if (!current || app.recipeFilter !== 'ready' || current.ready) return;
    markRecipesRead(g,app);
    app.recipeFilter='all';
    app.recipeBag=false;
    locateRecipe(g,app,current.recipe.id);
    return;
  }
  if (id.startsWith('link:')) {
    const {current,page} = recipePageEntries(g,app);
    const target = linkedRecipe(g,current,id.slice(5));
    if (!target) return;
    markRecipesRead(g,app);
    (app.recipeTrail ??= []).push({ recipeId:current.recipe.id, recipePage:page,
      recipeFilter:app.recipeFilter, selectedStation:app.selectedStation,
      recipeQuery:app.recipeQuery, recipeBag:app.recipeBag });
    Object.assign(app,{ recipeFilter:'all', selectedStation:null, recipeQuery:'', recipeBag:false });
    locateRecipe(g,app,target.id);
    return;
  }
  if (id.startsWith('recipe:')) {
    const target = id.slice(7);
    if (!app.recipeBag && recipePage(g,app).recipes.some(recipe=>recipe.id === target)) {
      app.recipeId = target;
      app.recipeTrail = [];
    }
    return;
  }
  if (id === 'recipes:prev' || id === 'recipes:next') {
    const {page,pages} = recipePage(g,app);
    const next = page + (id === 'recipes:prev' ? -1 : 1);
    if (app.recipeBag || next < 0 || next >= pages) return;
    markRecipesRead(g,app);
    app.recipePage = next;
  } else if (['recipes:all','recipes:hand','recipes:bench','recipes:ready'].includes(id)) {
    if (app.selectedStation && ['recipes:hand','recipes:bench'].includes(id)) return;
    markRecipesRead(g,app);
    app.recipePage = 0;
    app.recipeFilter = id.slice(8);
    app.recipeBag = false;
  } else return;
  app.recipeId = null;
  app.recipeTrail = [];
}
