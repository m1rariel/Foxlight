import { buckets } from './buckets.js';
import { consumable } from './consumables.js';
import { RECIPES } from './craft.js';
import { saveFromDefeat } from './fox-magic.js';
import { gearItems } from './gear.js';
import { syncInventory, toolFor } from './inventory.js';
import { withdraw } from './stock.js';
import { workshopCategories, workshopRecipes } from './workshop.js';
import { deathMaterialPercent } from './difficulty.js';

const ingredients = new Set([...RECIPES, ...workshopRecipes].flatMap(recipe =>
  recipe.inputs.map(input => input.item)));
for (const item of ['dirt','ore','rareOre','spark','ice','snow','gravel','obsidian','amberBlock','astralGlass','healingResin']) {
  ingredients.add(item);
}

// Ready supplies and reusable vessels stay protected even when a recipe uses them.
const protectedItems=new Set(['apple','arrow','poisonArrow','catCharm','torch',...buckets]);

function craftingMaterial(stack) {
  const item=stack.item;
  return !stack.instanceId && !Object.hasOwn(gearItems,item) && !consumable(item) &&
    !protectedItems.has(item) && (ingredients.has(item) || workshopCategories[item]==='ores');
}

function takeMaterials(pack) {
  const totals=new Map();
  for (const stack of pack.cells) {
    if (stack && craftingMaterial(stack)) totals.set(stack.item,(totals.get(stack.item)??0)+stack.count);
  }
  for (const [item,count] of totals) {
    let left=Math.floor(count*deathMaterialPercent/100);
    for (const [slot,stack] of pack.cells.entries()) {
      if (!left) break;
      if (stack?.item===item && craftingMaterial(stack)) left-=withdraw(pack,item,left,slot);
    }
  }
}

export function resolveDeath(g) {
  if (g.h.hp>0 || g.respawn>0 || g.fallen) return null;
  g.used=true;
  g.defeatRevision=(g.defeatRevision??0)+1;
  if (saveFromDefeat(g)) return 'fox';
  if (g.h.species==='cat' && g.lives>0) {
    g.h.hp=1;
    g.lives--;
    return 'cat';
  }

  // Divide first so the multiplication stays within the safe integer range.
  const coins=Math.floor(g.coins/100)*g.rules.coins+Math.floor((g.coins%100)*g.rules.coins/100);
  g.coins-=coins;
  if (!g.coins && g.rules.coins===100) delete g.coinFifths;
  if (g.rules.items===1) takeMaterials(g.pack);
  if (g.rules.items===2) {
    g.pack.cells.fill(null);
    g.pack.quick.fill(null);
    g.gear={};
    if (g.rules.permanent) {
      for (const chest of g.chests) chest.slots.fill(null);
      for (const furnishing of g.decor) delete furnishing.display;
      if (g.greenPortal) g.greenPortal.claimed=false;
      // Pending chest contents are personal to this permanently fallen hero.
      if (g.treasureLoot) g.treasureLoot={};
    }
  }
  syncInventory(g);
  g.fallen=g.rules.permanent;
  g.respawn=g.fallen?0:1.25;
  return g.fallen?'fallen':'respawn';
}

export function deathSave(g) {
  return g.fallen ? {fallen:true} : {};
}

export function holdsTool(g,id) {
  const tool=toolFor(id);
  // Pickaxes, hammers and shovels share an action slot, but not a purpose.
  const kind=gearItems[id]?.kind ?? id;
  return g.pack.cells.some(cell=>cell && Object.hasOwn(gearItems,cell.item) && toolFor(cell.item)===tool &&
    (tool!==1 || (gearItems[cell.item].kind ?? cell.item)===kind));
}
