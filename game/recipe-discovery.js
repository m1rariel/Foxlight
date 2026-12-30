import { regaliaRows } from './regalia-table.js';
import { treasureRows } from './treasure-table.js';
import { anglerRows } from './angler-table.js';
import { workshopRecipes, workshopNames } from './workshop.js';
const sources = {
  stone: ['R003'], iron: ['R004', 'R035'], wood: ['R030'], plank:['R168','R169','R170','R174'],
  lavaBucket:['R172'], poisonBucket:['R173'],
};
const hints = {
  R172:'Набери лаву в ведро', R173:'Набери ядовитую жижу в ведро',
  R120:'Изучи линзу у горящего маяка',
  R110:'Изучи линзу у воды', R115:'Изучи линзу у воды',
  R168:'Найди материал · Доска', R169:'Найди материал · Доска', R170:'Найди материал · Доска',
  R174:'Найди материал · Доска',
  R038:'Осмотри полотна красильщика в Грибном лесу',
  R154:'Исправь указатель в Грибном лесу',
  R003: 'Добудь камень',
  R004: 'Выплавь железный слиток',
  R163:'Изучи алтарь в пещерах',
  R010:'Исследуй алтарь в пещерах', R011:'Осмотри кузницу в глубинах',
  R021:'Изучи образец сплава в глубинах', R124:'Отнеси ягоду травнику в джунглях',
  R129:'Собери урожай и найди фермера в джунглях',
  R125:'Покажи мяту у чаши травника',
  R126:'Травник · 6 монет за рецепт',
  R127:'Осмотри нарост рядом с кристаллом',
  R130:'Покажи яблоко пекарю в пустыне',
  R131:'Покажи гриб грибнику у лесной поляны',
  R132:'Покажи ягоду пекарю в пустыне',
  R133:'Покажи мяту садовнику в джунглях',
  R142:'Плотник · Поставь верстак, чертёж за 4 монеты',
  R143:'Поправь картину в старом доме за мастерской',
  R145:'Поправь картину в старом доме за мастерской',
  R148:'Изучи отблеск в Кристальных пещерах',
  R151:'Подними защёлку на старой ферме за мастерской',
  R155:'Поставь верстак и поправь скамью у плотника в пустыне',
  R156:'Загляни под фонарь за старой мастерской',
  R158:'Собери урожай и найди садовника в джунглях',
  R159:'Поверни петушка в руинах Морозных вершин',
  R030: 'Сруби дерево',
  R035: 'Выплавь железный слиток',
  R150: 'Плотник в пустыне ждёт верстак',
  R153: 'Обыщи руины в пустыне',
  R157: 'Изучи огонь зажжённого маяка',
};
for (const id of ['R136','R137','R138','R139','R152','R171'])
  hints[id] = 'Чертёж · Домик в старой мастерской';
// The same discoveries apply when replaying known recipes from older worlds.
const linked = {
  R168:['R174'],
  R136:['R040','R042','R044','R046','R061','R065','R084','R090','R096','R102'],
  R004:['R048','R050','R052','R054','R069','R073'],
  R011:['R055','R056','R057','R058','R077'],
  R021:['R075','R103','R108'],
  R010:['R112','R117','R122'],
  R038:['R119','R121'],
};
for (const [source,ids] of Object.entries(linked))
  for (const id of ids) hints[id] = hints[source];
// Wind jewellery is discovered through cobalt, not its first ingredient.
sources.cobalt = ['R113','R118'];
for (const id of sources.cobalt) hints[id] = 'Найди материал · ' + workshopNames.cobalt;
// A lucky finished drop also reveals its recipe. This encounter is one-off.
for (const row of regaliaRows) sources[row.extra]=[row.recipe];
for (const row of treasureRows) sources[row.item]=[row.recipe];
for (const row of anglerRows) sources[row.item]=[row.recipe];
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
  for (const child of linked[id] ?? []) learnRecipe(g,child,notify);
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
