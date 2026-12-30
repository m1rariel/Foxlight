import { blockTimePercent, series } from './series.js';
import { quickItem } from './inventory.js';
import { furnishings } from './decor.js';

// A shortcut can temporarily override the equipped main hand.
export function activeTool(g) {
  const tool=g.h.seriesTool;
  if (g.h.offHandTool || !tool || tool.tool!==g.h.tool) return;
  const selected=quickItem(g,g.quickSlot);
  if (!selected || selected===tool.item) return tool;
}

export function preciseTool(g) {
  const kind=activeTool(g)?.kind;
  return kind==='hammer' || kind==='shovel';
}

export function furnitureTarget(target) {
  return target?.ok && target.decor && !target.place && furnishings.includes(target.material);
}

export function workRate(tool,target) {
  if (!tool || !target || target.place) return 1;
  // Two swings per block. Each crafted tier saves 10% of the starter time.
  if (tool.kind==='pickaxe' && target.ok && !target.decor && !target.finish)
    return 100/blockTimePercent(tool.tier);
  const match=tool.kind==='axe' ? target.type==='tree' :
    tool.kind==='shovel' ? target.type==='workshop' && target.entity.item==='sand' :
    tool.kind==='hammer' ? furnitureTarget(target) :
    target.type==='ore';
  return match ? 100/(100-5*tool.tier) : 1;
}

// Tier zero is copper. The starter pickaxe sits below the crafted series.
const oreTier = Object.freeze({
  tinOre:0, ironOre:1, silverOre:2, goldOre:2, cobaltOre:2, titaniumOre:3,
});
const pickNames = ['медная','бронзовая','железная','стальная'];
const unlocks = ['Олово','Железо','Серебро, золото, кобальт','Титан','Все жилы'];

const treeTier = Object.freeze({green:0, maple:1, mushroom:2, jungle:3});
const axeNames = ['медный','бронзовый','железный','стальной'];
const axeUnlocks = ['Зелёные деревья','Клён','Грибные деревья','Джунгли','Все породы'];

export function requiredAxe(g,style) {
  // Earlier maps lack the ore veins needed to craft the metal series.
  if (!(g.mapSpec?.generatorVersion>=7) || !Object.hasOwn(treeTier,style)) return null;
  const tool=activeTool(g);
  const tier=treeTier[style];
  if (tool?.kind==='axe' && tool.tier>=tier) return null;
  return 'Нужен '+axeNames[tier]+' топор';
}

export function toolHint(item,version) {
  const tool=series[item];
  if (version>=7) {
    if (item==='axe') return 'Топор · Обычные и тенистые';
    if (tool?.kind==='axe') return tool.name+' · '+axeUnlocks[tool.tier];
  }
  if (item==='pickaxe') return 'Стартовая кирка · Медь';
  if (tool?.kind==='pickaxe') return tool.name+' · '+unlocks[tool.tier];
}

export function requiredPickaxe(g,material) {
  if (!Object.hasOwn(oreTier,material)) return null;
  const tool=activeTool(g);
  const tier=oreTier[material];
  if (tool?.kind==='pickaxe' && tool.tier>=tier) return null;
  return 'Нужна '+pickNames[tier]+' кирка';
}
