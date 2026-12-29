import { makeFixture, recipeKnown, RECIPES, workbenchInRange } from './craft.js';
import { CELL } from './grid.js';
import { stationNames, workshopNames } from './workshop.js';

const recipes = RECIPES.filter(r => r.station === stationNames.furnace);
const available = g => recipes.filter(r => recipeKnown(g, r.id));
const selected = (g,n) => recipes.find(r => r.id === n.recipe && recipeKnown(g,r.id));
const name = r => workshopNames[r.output.item];

function furnace(g,n) {
  // Stations are anchored at the bottom centre, nodes at the top left.
  return g.stations.find(s => s.item === 'furnace' &&
    s.x === n.x + CELL/2 && s.y === n.y + CELL);
}

export function init(g,n,raw = {}) {
  if (!furnace(g,n)) return 'Установи устройство на клетке печи';
  const recipe = raw.recipe === undefined ? available(g)[0] : selected(g,raw);
  n.recipe = recipe?.id ?? null;
}

export function update(g,n,on,dt) {
  // Manual switches also propagate at dt=0. The saved input prevents replay.
  if (!on || n.on) return;
  const r = selected(g,n);
  const station = furnace(g,n);
  if (r && station && workbenchInRange(g,station)) makeFixture(g,r.output.item);
}

export function actions(g,n) {
  const choices = available(g);
  if (!choices.length) return [];
  if (!selected(g,n)) return [{id:'next',label:'Выбрать рецепт'}];
  if (choices.length === 1) return [];
  return [{id:'prev',label:'Предыдущий'}, {id:'next',label:'Следующий'}];
}

export function configure(g,n,id) {
  const choices = available(g);
  if (!choices.length) return 'Нет открытых рецептов печи';
  if (id !== 'next' && id !== 'prev') return hint(g,n);
  const index = choices.findIndex(r => r.id === n.recipe);
  const step = id === 'next' ? 1 : -1;
  const r = choices[index < 0 ? 0 : (index + step + choices.length) % choices.length];
  n.recipe = r.id;
  return hint(g,n);
}

export function hint(g,n) {
  const station = furnace(g,n);
  if (!station) return 'В этой клетке нет печи';
  const r = selected(g,n);
  if (!r) return available(g).length ? 'Выбери рецепт печи' : 'Нет открытых рецептов печи';
  const instruction = !workbenchInRange(g,station) ? 'Подойди к печи' :
    n.on ? 'Выключи и включи сигнал' : 'Включи сигнал';
  return `${name(r)} ×${r.output.count} · ${instruction}`;
}
