import { activeEffect, consumable, descriptionOfEffect } from './consumables.js';
import { series } from './series.js';
import { ancientItem } from './ancient-items.js';
import { drawProperties } from './property-panel.js';
import { isFang, fangDescription } from './fang.js';
import { floor } from './art.js';
import { hammerIcon, packItem } from './item-art.js';
export { packItem } from './item-art.js';
import { MAX_SLOTS } from './backpack.js';
import { isRelic, relicDescription } from './relics.js';
import { inventoryView, stackName, packSection } from './inventory.js';
import { RARITIES, rarityFor } from './rarity.js';
import { text } from './type.js';
import { durability } from './bow.js';
import { gearPanel } from './gear-ui.js';
import { chestWindow, stashWindow } from './chest-ui.js';

const cream = 'fff1c8', amber = 'ffcb62', tan = 'd3aa90', mint = 'a4e6cc', rose = 'ff9fb7';
const columns = 10, columnPitch = 27, rowPitch = 25, cellWidth = 25, cellHeight = 22;
const filters = [
  ['all', 'Все', 47],
  ['materials', 'Материалы', 88],
  ['equipment', 'Экипировка', 99],
];
const rarityColors = {
  white: 'ffffff',
  green: '78df89',
  blue: '70b8ff',
  purple: 'c788ff',
  orange: 'ffad59',
  red: 'ff6575',
};
const rainbow = ['ff6575', 'ffad59', 'ffdb8d', '78df89', '70b8ff', 'c788ff'];

export const isPlacementMaterial = (item) => item === 'dirt' || item === 'stone';

export function packIcon(b, x, y) {
  b.stamp(x, y, [
    '.....####.....',
    '....#h..h#....',
    '..##########..',
    '.#hhhhhhhhhh#.',
    '.#hbbbhbbbbh#.',
    '##bbbbhbbbbb##',
    '#shhhhGhhhhs##',
    '#sbdbdGdbdbs##',
    '#sbbbbhbbbbs##',
    '#sbdddddddbs##',
    '.#dddddddddd#.',
    '..##########..',
  ], { '#': '271a2e', h: 'f4b878', b: 'bd734b', d: '884937', s: '9e6d54', G: 'ffecab' });
}

export function packCell(b, x, y, w, h, { active, hover, filled, translucent = false }) {
  const rim = active ? 'ffdb8d' : hover ? 'c28e66' : '624654';
  if (translucent && !filled && !active) {
    b.r(x + 1, y, w - 2, 1, rim);
    b.r(x + 1, y + h - 1, w - 2, 1, rim);
    b.r(x, y + 1, 1, h - 2, rim);
    b.r(x + w - 1, y + 1, 1, h - 2, rim);
    b.shade(x + 1, y + 1, w - 2, h - 2, '221b2c', 0.25);
    return;
  }
  b.r(x + 1, y, w - 2, h, rim);
  b.r(x, y + 1, w, h - 2, rim);
  b.r(x + 1, y + 1, w - 2, h - 2, active ? '654039' : filled ? '342637' : '221b2c');
  b.r(x + 2, y + h - 2, w - 4, 1, '211829');
}

function wallet(b, x, y, coins) {
  b.r(x + 1, y, 94, 26, '624654');
  b.r(x, y + 1, 96, 24, '624654');
  b.r(x + 1, y + 1, 94, 24, '221a2c');
  b.stamp(x + 20, y + 4, [
    '..####..',
    '.#hhhh#.',
    '#hgGggb#',
    '#hgGggb#',
    '#hggggb#',
    '.#bbbb#.',
    '..####..',
  ], { '#': '422939', h: amber, g: 'd99641', G: 'ffed9c', b: '9b5938' });
  text(b, 'Кошелёк', x + 34, y + 5, tan);
  text(b, coins, x + 48, y + 14, amber, 0.5);
}

function favoriteMark(b, x, y) {
  b.stamp(x, y, [
    '#####',
    '#hhh#',
    '#####',
    '#####',
    '##.##',
    '#...#',
  ], { '#': rose, h: 'ffdaf0' });
}

function transferCell(b, x, y, w, h, stack, hover, active = false) {
  packCell(b, x, y, w, h, { active, hover, filled: !!stack, translucent: true });
  if (!stack) return;
  packItem(b, x + floor(w / 2) + 1, y + 9, stack.item);
  text(b, stack.count, x + w - 4, y + 18, cream, 1);
  if (stack.favorite) favoriteMark(b, x + 2, y + 3);
}

function filterButtons(b, g, app, button, filter, x, y) {
  let left = x + 14;
  for (const [id, label, width] of filters) {
    const color = button(b, app, `filter:${id}`, left, y, width, 16, 'thin');
    const active = filter === id;
    text(b, label, left + width / 2, y + 4, active ? amber : color, 0.5);
    if (active) b.r(left + 5, y + 14, width - 10, 1, amber);
    left += width + 3;
  }
  const stash = button(b, app, 'stashMenu', x + 260, y, 43, 16, 'thin');
  b.stamp(x + 272, y + 2, [
    '........hh.....',
    '........hhh....',
    '.....hhhhhhh...',
    '........hhh....',
    '.########h.....',
    '#bbbbbbbbbb#...',
    '#hhhhhhhhhh#...',
    '#bbbbGGbbbb#...',
    '#bbbbGGbbbb#...',
    '#bbbbbbbbbb#...',
    '.##########....',
  ], { '#': '271a2e', b: 'a45634', h: stash, G: 'ffecab' });
  const chests = button(b, app, 'chests', x + 306, y, 66, 16, 'thin');
  text(b, 'Сундуки >', x + 339, y + 4, chests, 0.5);
  if (g.scarfGift) {
    const ink=button(b,app,'property:scarf',x+376,y,86,16,'thin');
    text(b,'Косметика',x+419,y+4,ink,.5);
  } else text(b, 'Экипировка', x + 420, y + 4, amber, 0.5);
  return stash === amber ? 'Быстрая раскладка' : null;
}

const stackRarity = stack => rarityFor(stack.rarity ?? 0) ?? RARITIES[0];

function rarityMark(b, stack, x, y, vertical = false) {
  const { color } = stackRarity(stack);
  if (color === 'rainbow') {
    for (const [i, stripe] of rainbow.entries()) {
      if (vertical) b.r(x, y + i, 2, 1, stripe);
      else b.r(x + i, y, 1, 2, stripe);
    }
  } else {
    b.r(x, y, vertical ? 2 : 6, vertical ? 6 : 2, rarityColors[color]);
  }
}

function description(stack) {
  if(ancientItem(stack.item))return stackName(stack)+' · '+stackRarity(stack).name;
  if(series[stack.item])return stackName(stack)+' · '+series[stack.item].effect;
  if(stack.item==='bow')return 'Лук · прочность '+durability(stack)+'/100';
  const count = stack.count > 1 ? ` · ${stack.count} шт.` : '';
  return `${stackName(stack)}${count} · ${stackRarity(stack).name}`;
}

function packGrid(b, pack, app, button, filter, x, y) {
  let hovered;
  for (const [slot, source] of pack.cells.entries()) {
    const cx = x + (slot % columns) * columnPitch;
    const cy = y + floor(slot / columns) * rowPitch;
    if (source && filter !== 'all' && packSection(source.item) !== filter) {
      b.shade(cx, cy, cellWidth, cellHeight, '181222', 0.68);
      b.r(cx + 1, cy + cellHeight - 1, cellWidth - 2, 1, '4c3548');
      continue;
    }
    const hover = button(b, app, `cell:${slot}`, cx, cy, cellWidth, cellHeight, 'plain') === amber;
    const active = app.packSelection?.chestId === undefined && app.packSelection?.slot === slot;
    const stack = remainingStack(source, active ? app.packSelection : null);
    packCell(b, cx, cy, cellWidth, cellHeight, { active, hover, filled: !!stack, translucent: true });
    if (hover) hovered = isFang(stack) || isRelic(stack) ? stack : stack ? description(stack) : 'Пустая ячейка';
    if (!stack) continue;
    packItem(b, cx + 11, cy + (stack.count > 1 ? 8 : 11), stack.item);
    if (stack.count > 1) text(b, stack.count, cx + 23, cy + 13, cream, 1);
    if (stack.favorite) favoriteMark(b, cx + 18, cy + 2);
    if (pack.quick.some(ref => ref?.slot === slot)) b.star(cx + 4, cy + 4, 2, mint);
    // Three digits leave room for the full six-pixel stripe on the left.
    if (stack.count >= 100) rarityMark(b, stack, cx + 2, cy + 14, true);
    else rarityMark(b, stack, cx + 3, cy + 18);
  }
  return hovered;
}

// The held quantity remains in storage until input commits a transfer.
function remainingStack(stack, selection) {
  if (!stack || selection?.item !== stack.item || !Number.isInteger(selection.count) || selection.count < 1) return stack;
  const count = Math.max(0, stack.count - selection.count);
  return count ? { ...stack, count } : null;
}

function heldStack(b, g, app) {
  const selection = app.packSelection;
  if (!selection || !Number.isInteger(selection.count) || selection.count < 1 || app.px < 0 || app.py < 0) return;
  const source = selection.chestId === undefined ? inventoryView(g).cells[selection.slot]
    : g.chests.find(chest => chest.id === selection.chestId)?.slots[selection.slot];
  if (!source || source.item !== selection.item) return;
  const x = Math.max(0, Math.min(b.w - 44, app.px + 12));
  const y = Math.max(0, Math.min(b.h - 26, app.py + 10));
  packCell(b, x, y, 42, 24, { active: true, filled: true });
  packItem(b, x + 12, y + 11, source.item);
  text(b, Math.min(source.count, selection.count), x + 38, y + 12, cream, 1);
  rarityMark(b, source, x + 3, y + 20);
  if (source.favorite) favoriteMark(b, x + 30, y + 3);
}

function storagePanel(b, x, y, w, h) {
  // Two layers leave about 10% of the world visible behind the panel.
  b.shade(0, 0, b.w, b.h, '150f25', 0.48);
  b.shade(x + 1, y + 1, w - 2, h - 2, '2c2138', 0.81);
  b.r(x + 2, y, w - 4, 1, amber);
  b.r(x + 2, y + 1, w - 4, 1, '8a533c');
  b.r(x + 2, y + h - 1, w - 4, 1, '8a533c');
  for (const edge of [x, x + w - 1]) {
    b.r(edge, y + 2, 1, h - 4, '8a533c');
  }
}

export function backpackWindow(b, g, app, button) {
  if (app.properties) {
    drawProperties(b,g,app,button,storagePanel);
    return;
  }
  if (app.stashMenu) {
    stashWindow(b, app, storagePanel, button);
    return;
  }
  if (app.chestOpen) {
    chestWindow(b, g, app, storagePanel, button, transferCell, remainingStack);
    heldStack(b, g, app);
    return;
  }
  const pack = inventoryView(g);
  const capacity = pack.cells.length;
  const used = pack.cells.filter(Boolean).length;
  const gridHeight = MAX_SLOTS / columns * rowPitch;
  const w = 476, h = 115 + gridHeight;
  const x = floor((b.w - w) / 2), y = floor((b.h - h) / 2);
  storagePanel(b, x, y, w, h);

  packIcon(b, x + 17, y + 14);
  text(b, 'Рюкзак', x + 39, y + 12, amber, 0, 2);
  text(b, `Места  ${used}/${capacity}`, x + 39, y + 29, cream);
  wallet(b, x + 112, y + 11, g.coins ?? 0);
  const sort = button(b, app, 'sort', x + 211, y + 11, 74, 26);
  text(b, 'Сортировать', x + 248, y + 20, sort, 0.5);
  const craft = button(b, app, 'craft', x + 288, y + 11, 28, 26);
  hammerIcon(b, x + 294, y + 16, craft);
  b.r(x + 13, y + 39, 450, 1, '684553');
  if (capacity < MAX_SLOTS) {
    const expand = button(b, app, 'expand', x + 319, y + 11, 75, 26);
    text(b, 'Расширить', x + 356, y + 16, expand, 0.5);
    text(b, '+30 мест', x + 356, y + 25, mint, 0.5);
  }
  const close = button(b, app, 'pack', x + 398, y + 11, 65, 26);
  text(b, 'Закрыть', x + 431, y + 20, close, 0.5);

  const filter = app.packFilter ?? 'all';
  const hoverStash = filterButtons(b, g, app, button, filter, x, y + 42);
  const hoverCell = packGrid(b, pack, app, button, filter, x + 14, y + 61);
  const hoverGear = gearPanel(b, g, app, button, x + 286, y + 61);
  const selected = app.packSelection?.chestId === undefined ? pack.cells[app.packSelection?.slot] : null;
  const beltY = y + 84 + gridHeight;
  b.r(x + 12, beltY - 2, 452, 28, '221a2c');
  text(b, 'Быстрый доступ', x + 22, beltY + 8, amber);
  let hoverQuick;
  for (const [index, ref] of pack.quick.entries()) {
    const stack = ref && pack.cells[ref.slot];
    const sx = x + 144 + index * 31;
    const hover = button(b, app, `slot${index}`, sx, beltY, 29, 24, 'plain') === amber;
    packCell(b, sx, beltY, 29, 24, { active: index === g.quickSlot, hover, filled: !!stack, translucent: true });
    if (stack) {
      packItem(b, sx + 14, beltY + 12, stack.item);
      rarityMark(b, stack, sx + 3, beltY + 20);
    }
    if (hover) {
      hoverQuick = isFang(stack) || isRelic(stack) ? stack : stack ? description(stack) : 'Свободный слот';
    }
  }

  const target = hoverStash || hoverQuick || hoverCell || hoverGear;
  const relic=isRelic(target)?target:!target && isRelic(selected)?selected:null;
  if (relic) {
    text(b,'Реликвия · '+description(relic),x+18,beltY-22,cream);
    text(b,relicDescription(relic),x+18,beltY-12,mint);
    heldStack(b,g,app);
    return;
  }
  const blade=isFang(target)?target:hoverGear?.includes('Зубастый клинок')?g.h.fang:null;
  if (blade) {
    // While inspecting, use the header for the reference blade. Moving back to
    // the toolbar restores its buttons without hiding any inventory cells.
    const reference=isFang(selected)?selected:g.h.fang;
    const compare=reference && reference.instanceId!==blade.instanceId;
    b.r(x+10,y+8,456,30,'241e36');
    function line(c,label,dy) {
      const [name,bonuses,power]=fangDescription(c);
      const color=rarityColors[stackRarity(c).color] ?? mint;
      rarityMark(b,c,x+15,dy+3);
      text(b,label+' · '+name+' · '+bonuses,x+25,dy,color);
      text(b,power || 'Зубастый клинок · +25% по раненым',x+25,dy+10,cream);
    }
    if(compare) line(reference,isFang(selected)?'Выбрано':'Надето',y+13);
    else text(b,'Зубастый клинок · +25% урона по раненым',x+22,y+18,cream);
    line(blade,g.equippedFangId===blade.instanceId?'Надето':'Клинок',beltY-22);
    heldStack(b,g,app);
    return;
  }
  if (isFang(selected) && selected.properties.length) {
    const ink=button(b,app,'property:open',x+350,beltY-25,111,22);
    text(b,'Свойства',x+405,beltY-18,ink,.5);
    text(b,'Клинок · '+fangDescription(selected)[0],x+18,beltY-22,cream);
    text(b,g.h.species==='raccoon'?'Очумелые лапки или звёздная роса':'Обработка звёздной росой',x+18,beltY-12,mint);
    heldStack(b,g,app);
    return;
  }
  const serving = consumable(selected?.item);
  if (serving && app.packSelection.replace) {
    const old = activeEffect(g.h,serving.group);
    if (old?.item===app.packSelection.replace) {
      text(b,'Заменить? Пропадёт '+Math.ceil(old.time)+' с · '+consumable(old.item).label,x+18,beltY-22,cream);
      text(b,descriptionOfEffect(serving),x+18,beltY-12,mint);
      const yes=button(b,app,'confirmConsume',x+324,beltY-25,70,22);
      const no=button(b,app,'cancelConsume',x+398,beltY-25,63,22);
      text(b,'Заменить',x+359,beltY-18,yes,.5);
      text(b,'Отмена',x+429,beltY-18,no,.5);
      heldStack(b,g,app);
      return;
    }
  }
  const charm = selected?.item === 'catCharm';
  const repair=selected?.item==='bow' && durability(selected)<100;
  if(repair){
    const ink=button(b,app,'repairBow',x+365,beltY-25,96,22);
    text(b,'Починить',x+413,beltY-18,ink,.5);
  }
  if (serving || charm) {
    const ink = button(b, app, 'consume', x + 365, beltY - 25, 96, 22);
    text(b, charm ? 'Применить' : serving.group==='meal' ? 'Съесть' : 'Выпить', x + 413, beltY - 18, ink, 0.5);
  }
  const effect = repair ? 'Лук '+durability(selected)+'/100 · Верстак · 1 доска и 1 волокно' : serving ? descriptionOfEffect(serving)
    : charm ? 'Кошачий оберег · +1 жизнь Коту, до 9' : '';
  const message = app.packHint || effect || (selected ? `Выбрано  ·  ${description(selected)}` : target);
  if (message) text(b, message, x + 18, beltY - 22, cream);
  if (target && (selected || app.packHint)) text(b, target, x + 18, beltY - 12, mint);
  else if (selected && ancientItem(selected.item)) text(b,ancientItem(selected.item).effect,x+18,beltY-12,mint);
  heldStack(b, g, app);
}
