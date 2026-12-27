import { workshopRecipes, workshopNames, workshopPlans } from './workshop.js';
const sources = {
  stone: ['R003'], iron: ['R004', 'R035'], wood: ['R030'], plank:['R168','R169','R170'],
  lavaBucket:['R172'], poisonBucket:['R173'],
};
const hints = {
  R172:'Набери лаву в ведро', R173:'Набери ядовитую жижу в ведро',
  R120:'Изучи линзу у горящего маяка',
  R168:'Найди материал · Доска', R169:'Найди материал · Доска', R170:'Найди материал · Доска',
  R003: 'Добудь камень',
  R004: 'Выплавь железный слиток',
  R010:'Исследуй алтарь в пещерах', R011:'Осмотри кузницу в глубинах',
  R021:'Изучи образец сплава в глубинах', R124:'Отнеси ягоду травнику у дома',
  R129:'Собери урожай и найди фермера',
  R030: 'Сруби дерево',
  R035: 'Выплавь железный слиток',
  R038:'Осмотри полотна красильщика',
  R154:'Исправь указатель у старика',
  R150: 'Плотник у дома ждёт верстак',
  R153: 'Обыщи руины в пустыне',
  R163: 'Изучи алтарь в пещерах',
  R157: 'Изучи огонь зажжённого маяка',
};
for (const id of workshopPlans) hints[id] = 'Чертёж · Домик в старой мастерской';
for (const {id,inputs} of workshopRecipes) {
  if (hints[id]) continue;
  const item = inputs[0].item;
  (sources[item] ??= []).push(id);
  hints[id] = 'Найди материал · ' + (workshopNames[item] ?? {stone:'Камень',wood:'Дерево',plank:'Доска'}[item]);
}
export const recipeHint = id => hints[id];

export function learnRecipe(g, id, notify = true) {
  if (!Object.hasOwn(hints, id) || g.knownRecipes.has(id)) return false;
  g.knownRecipes.add(id);
  if (notify) {
    g.newRecipes.add(id);
    g.recipeNotice = 2.5;
  }
  return true;
}

export function discoverMaterial(g, item, notify = true) {
  if (!g.knownRecipes || !Object.hasOwn(sources, item)) return;
  for (const id of sources[item]) learnRecipe(g, id, notify);
}

export function restoreRecipes(g, save) {
  g.knownRecipes = new Set();
  g.newRecipes = new Set();
  if (Array.isArray(save?.knownRecipes))
    for (const id of save.knownRecipes) if (typeof id === 'string') learnRecipe(g, id, false);
  if (Array.isArray(save?.newRecipes))
    for (const id of save.newRecipes) if (g.knownRecipes.has(id)) g.newRecipes.add(id);
  if (g.knownRecipes.has('R010')) learnRecipe(g,'R163',false);
  // Pre-discovery worlds may have already moved every ingredient into storage.
  for (const cell of g.pack.cells) if (cell) discoverMaterial(g, cell.item, false);
  for (const chest of g.chests)
    for (const cell of chest.slots) if (cell) discoverMaterial(g, cell.item, false);
}

export function recipeDelta(g) {
  return {
    ...(g.knownRecipes.size && {knownRecipes:[...g.knownRecipes]}),
    ...(g.newRecipes.size && {newRecipes:[...g.newRecipes]}),
  };
}
