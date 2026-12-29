import { quickItem } from './inventory.js';
import { furnishings } from './decor.js';
import { ORES } from './ore-veins.js';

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
  const match=tool.kind==='axe' ? target.type==='tree' :
    tool.kind==='shovel' ? target.type==='workshop' && target.entity.item==='sand' :
    tool.kind==='hammer' ? furnitureTarget(target) :
    target.type==='ore' || (target.ok && (['stone','ore','rareOre'].includes(target.material) || ORES.includes(target.material)));
  return match ? 100/(100-5*tool.tier) : 1;
}
