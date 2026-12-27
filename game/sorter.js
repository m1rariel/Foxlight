import { MAX_STACK, woodSpecies } from './backpack.js';
import { CHEST_SIZE, validChestStack } from './chests.js';
import { itemName, itemSection } from './inventory.js';

const chest = (g,id) => g.chests.find(c => c.id === id);
const usable = c => Array.isArray(c?.slots) && c.slots.length === CHEST_SIZE;
const matches = (n,item) => rule => rule.sourceId === n.sourceId && rule.item === item;

export function init(g,n,raw = {}) {
  n.sourceId = chest(g,raw.sourceId)?.id ?? null;
  const rules = [];
  for (const rule of Array.isArray(raw.rules) ? raw.rules : []) {
    if (typeof rule?.item!=='string' || itemSection(rule.item)!=='materials') continue;
    const {sourceId,item,targetId} = rule;
    if (sourceId === targetId || !chest(g,sourceId) || !chest(g,targetId)) continue;
    if (!rules.some(r => r.sourceId === sourceId && r.item === item))
      rules.push({sourceId,item,targetId});
  }
  n.rules = rules;
  n.item = choices(g,n).includes(raw.item) ? raw.item : null;
}

// Keep configured types selectable even after their last stack has left.
function choices(g,n) {
  const source = chest(g,n.sourceId);
  if (!usable(source)) return [];
  const items = new Set();
  for (const cell of source.slots)
    if (validChestStack(cell) && !cell.favorite) items.add(cell.item);
  for (const rule of n.rules)
    if (rule.sourceId === n.sourceId) items.add(rule.item);
  return [...items];
}

function selected(g,n,items = choices(g,n)) {
  return items.includes(n.item) ? n.item : items[0];
}

export function actions(g,n) {
  return [
    {id:'source',label:'Откуда'},
    {id:'item',label:'Предмет'},
    {id:'target',label:'Куда'},
  ];
}

function title(c) {
  const id = String(c.id);
  if (id.length > 10) return id;
  return c.name ? id + ' ' + c.name.slice(0,16-id.length) : 'Сундук ' + id;
}

export function hint(g,n) {
  const source = chest(g,n.sourceId);
  if (!source) return g.chests.length ? 'Выбери сундук кнопкой Откуда' : 'Сначала поставь сундуки';
  if (g.chests.length < 2) return title(source) + ' · Нужен второй сундук';
  const item = selected(g,n);
  if (!item) return title(source) + ' · Положи предмет без отметки избранного';
  const target = chest(g,n.rules.find(matches(n,item))?.targetId);
  const end = target ? title(target) : 'без правила';
  const start = title(source) + ' · ';
  return start + itemName(item).slice(0,65-start.length-end.length-3) + ' > ' + end;
}

export function configure(g,n,id) {
  if (id === 'source') {
    if (!g.chests.length) return hint(g,n);
    const index = g.chests.findIndex(c => c.id === n.sourceId);
    n.sourceId = g.chests[(index+1) % g.chests.length]?.id ?? null;
    n.item = choices(g,n)[0] ?? null;
  } else if (id === 'item') {
    const items = choices(g,n);
    if (items.length) n.item = items[(items.indexOf(selected(g,n,items))+1) % items.length];
  } else if (id === 'target') {
    const item = selected(g,n);
    if (!item) return hint(g,n);
    n.item = item;
    const rule = n.rules.find(matches(n,item));
    const targets = g.chests.filter(c => c.id !== n.sourceId);
    const next = targets[targets.findIndex(c => c.id === rule?.targetId)+1];
    if (!next) n.rules = n.rules.filter(r => r !== rule);
    else if (rule) n.rules = n.rules.map(r => r === rule ? {...r,targetId:next.id} : r);
    else n.rules = [...n.rules,{sourceId:n.sourceId,item,targetId:next.id}];
  }
  return hint(g,n);
}

function transfer(slots,index,target) {
  const stack = slots[index];
  if (stack.item !== 'bow' && !stack.instanceId) {
    for (const cell of target) {
      if (cell?.item !== stack.item || cell.favorite || cell.instanceId ||
          !validChestStack(cell) || woodSpecies(cell) !== woodSpecies(stack)) continue;
      const amount = Math.min(MAX_STACK-cell.count,stack.count);
      cell.count += amount;
      stack.count -= amount;
      if (!stack.count) {
        slots[index] = null;
        return;
      }
    }
  }
  const empty = target.indexOf(null);
  if (empty < 0) return;
  target[empty] = stack;
  slots[index] = null;
}

export function update(g,n,on,dt) {
  // Manual controls also propagate with dt=0. The saved level suppresses replay.
  if (!on || n.on) return;
  const source = chest(g,n.sourceId);
  if (!usable(source)) return;
  for (const [index,stack] of source.slots.entries()) {
    if (!validChestStack(stack) || stack.favorite) continue;
    const rule = n.rules.find(matches(n,stack.item));
    if (!rule) continue;
    const target = chest(g,rule.targetId);
    if (usable(target) && target.slots !== source.slots)
      transfer(source.slots,index,target.slots);
  }
}
