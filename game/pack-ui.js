import { lootWindow } from './loot-window.js';
import { regalia, pairEffects, regaliaPairActive } from './regalia.js';
import { regaliaBySource, regaliaParts } from './regalia-table.js';
import { huntGear, jewelEffect } from './hunt-gear.js';
import { activeTreasurePairs, treasureById, treasureItems, treasurePairs } from './treasure-table.js';
import { anglerItems } from './angler-table.js';
import { strikeHP } from './combat-scale.js';
import { remainingSeconds } from './countdown.js';
import { activeEffect, consumable, descriptionOfEffect } from './consumables.js';
import { ancientItem } from './ancient-items.js';
import { toolHint } from './series-tools.js';
import { series } from './series.js';
import { isRelic, relicDescription } from './relics.js';
import { drawProperties } from './property-panel.js';
import { isFang, fangDescription } from './fang.js';
import { floor } from './art.js';
import { hammerIcon, packItem } from './item-art.js';
export { packItem } from './item-art.js';
import { MAX_SLOTS } from './backpack.js';
import { inventoryView, stackName, packSection, itemName } from './inventory.js';
import { kindForSeed, kindFor } from './seeds.js';
import { RARITIES, rarityFor } from './rarity.js';
import { text, width } from './type.js';
import { durability } from './bow.js';
import { gearPanel } from './gear-ui.js';
import { isGearInstance, upgradeDescription } from './gear-limits.js';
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

import { canInstall } from './placement.js';
export { isPlacementMaterial } from './placement.js';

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
    const edge=hover ? rim : '453447';
    b.r(x + 1, y, w - 2, 1, edge);
    b.r(x + 1, y + h - 1, w - 2, 1, edge);
    b.r(x, y + 1, 1, h - 2, edge);
    b.r(x + w - 1, y + 1, 1, h - 2, edge);
    b.shade(x + 1, y + 1, w - 2, h - 2, hover ? '573747' : '221b2c', 0.4);
    return;
  }
  b.r(x + 1, y, w - 2, h, rim);
  b.r(x, y + 1, w, h - 2, rim);
  b.r(x + 1, y + 1, w - 2, h - 2, active ? '654039' : filled ? '342637' : '221b2c');
  b.r(x + 2, y + h - 2, w - 4, 1, '211829');
}

function wallet(b, x, y, coins) {
  const pad = width(coins) > 91 ? 2 : 0;
  const left = x - pad, w = 96 + 2 * pad;
  b.r(left + 1, y, w - 2, 26, '624654');
  b.r(left, y + 1, w, 24, '624654');
  b.r(left + 1, y + 1, w - 2, 24, '221a2c');
  b.stamp(x + 20, y + 4, [
    '..####..',
    '.#hhhh#.',
    '#hgGggb#',
    '#hgGggb#',
    '#hggggb#',
    '.#bbbb#.',
    '..####..',
  ], { '#': '422939', h: amber, g: 'd99641', G: 'ffed9c', b: '9b5938' });
  text(b, 'Кошелёк', x + 34, y + 3, tan);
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
  text(b, stack.count, x + w - 3, y + h - 10, stack.count === 1 && !hover ? tan : cream, 1);
  if (stack.favorite) favoriteMark(b, x + 2, y + 3);
}

function filterButtons(b, g, app, button, filter, selected, x, y) {
  let left = x + 14;
  for (const [id, label, width] of filters) {
    const active = filter === id;
    const color = button(b, app, `filter:${id}`, left, y, width, 16, active ? 'thin' : 'plain');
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
  const properties=isFang(selected) && selected.properties.length;
  if (properties) {
    const ink=button(b,app,'property:open',x+375,y,52,16,'thin');
    text(b,'Свойства',x+401,y+4,ink,.5);
  }
  if (g.scarfGift) {
    const left=properties?429:376, size=properties?33:86;
    const ink=button(b,app,'property:scarf',x+left,y,size,16,'thin');
    text(b,properties?'Шарф':'Косметика',x+left+size/2,y+4,ink,.5);
  }
  return stash === amber ? 'Быстрая раскладка' : null;
}

function stackRarity(stack) {
  const fishery=anglerItems[stack.item];
  if(fishery)return RARITIES[stack.item===fishery.item?4:stack.item===fishery.dish?1:2];
  const chest=treasureItems[stack.item];
  if(chest)return RARITIES[stack.item===chest.part?2:chest.field?3:4];
  const piece=regalia[stack.item];
  if(piece)return RARITIES[regaliaBySource[piece.source].mini?2:4];
  if(Object.hasOwn(regaliaParts,stack.item))return RARITIES[2];
  return rarityFor(stack.rarity ?? (Object.hasOwn(huntGear,stack.item) ? 2 : 0)) ?? RARITIES[0];
}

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

function description(stack, maxWidth = Infinity, prefix = '') {
  const upgrade = isGearInstance(stack) ? ' · '+upgradeDescription(stack) : '';
  const ancient = ancientItem(stack.item);
  const name = stackName(stack);
  const rarity = stackRarity(stack).name;
  const count = stack.count > 1 ? ` · ${stack.count} шт.` : '';
  const base = ancient ? name+' · '+rarity
    : series[stack.item] ? name
    : stack.item==='bow' ? 'Лук · прочность '+durability(stack)+'/100'
    : name+count+' · '+rarity;
  const detail = stack.item==='sword' ? 'Урон '+strikeHP : ancient?.effect ?? series[stack.item]?.effect;
  const compact = base+upgrade;
  const full = detail ? base+' · '+detail+upgrade : compact;
  if (width(prefix+full) <= maxWidth) return prefix+full;
  if (width(prefix+compact) <= maxWidth) return prefix+compact;
  if (width(compact) <= maxWidth || !upgrade) return compact;
  return base+' '+upgradeDescription(stack);
}

function fitHint(label, maxWidth) {
  if (width(label) <= maxWidth) return label;
  let end = label.length - 1;
  while (width(label.slice(0, end).trimEnd()+'...') > maxWidth) end--;
  return label.slice(0, end).trimEnd()+'...';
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
    if (hover) hovered = stack ?? 'Пустая ячейка';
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

function heldStack(b, g, app, footer) {
  const selection = app.packSelection;
  if (!selection || !Number.isInteger(selection.count) || selection.count < 1 || app.px < 0 || app.py < 0) return;
  const source = selection.chestId === undefined ? inventoryView(g).cells[selection.slot]
    : g.chests.find(chest => chest.id === selection.chestId)?.slots[selection.slot];
  if (!source || source.item !== selection.item) return;
  const x = Math.max(0, Math.min(b.w - 44, app.px + 12));
  let y = Math.max(0, Math.min(b.h - 26, app.py + 10));
  if (footer && x+42>footer.left && x<footer.right && y+26>footer.top && y<footer.bottom+2) {
    const above=footer.top-26, below=footer.bottom+2;
    y = below+26<=b.h && below-y<y-above ? below : above;
  }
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
  if(app.loot)return lootWindow(b,g,app,storagePanel,button,transferCell);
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
  const sort = button(b, app, 'sort', x + 211, y + 11, 74, 26, 'thin');
  text(b, 'Сортировать', x + 248, y + 20, sort, 0.5);
  const craft = button(b, app, 'craft', x + 288, y + 11, 28, 26, 'thin');
  hammerIcon(b, x + 294, y + 16, craft);
  let toolbarHint = craft === amber ? 'Мастерская · Изготовление' : null;
  b.r(x + 13, y + 39, 450, 1, '684553');
  if (capacity < MAX_SLOTS) {
    const expand = button(b, app, 'expand', x + 319, y + 11, 75, 26, 'thin');
    text(b, '+30 мест', x + 356, y + 20, expand, 0.5);
    if (expand === amber) toolbarHint = 'Расширить рюкзак · +30 мест';
  }
  const close = button(b, app, 'pack', x + 398, y + 11, 65, 26, 'thin');
  text(b, 'Закрыть', x + 431, y + 20, close, 0.5);

  const filter = app.packFilter ?? 'all';
  const selected = app.packSelection?.chestId === undefined ? pack.cells[app.packSelection?.slot] : null;
  const upgradeable = isGearInstance(selected);
  const hoverStash = filterButtons(b, g, app, button, filter, selected, x, y + 42);
  const hoverCell = packGrid(b, pack, app, button, filter, x + 14, y + 61);
  const gearX = x + 286, descriptionX = x + 18;
  const hoverGear = gearPanel(b, g, app, button, gearX, y + 61);
  const beltY = y + 84 + gridHeight;
  b.r(x + 12, beltY - 2, 452, 28, '221a2c');
  // Reserve both description rows and the belt for every item type.
  const drawHeld = () => heldStack(b,g,app,{left:x+12,right:x+464,top:beltY-22,bottom:beltY+24});
  const quickLabel = () => text(b, 'Быстрый доступ', x + 22, beltY + 8, amber);
  function beltAction(id, label, left=14, size=124) {
    const ink = button(b, app, id, x + left, beltY, size, 24);
    text(b, label, x + left + size / 2, beltY + 8, ink, .5);
  }
  // The right column is reserved for equipment and its vital meters.
  const descriptionWidth = gearX - descriptionX - 3;
  const primary = message => text(b, message, descriptionX, beltY - 22, cream);
  const secondary = message => text(b, message, descriptionX, beltY - 12, mint);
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
    if (hover) hoverQuick = isRelic(stack) ? description(stack) : stack ?? 'Свободный слот';
  }

  if (upgradeable) {
    beltAction('property:gear:upgrade','Улучшить',14,51);
    beltAction('property:gear:sockets','Камень',67,39);
    beltAction('property:gear:enchantments','Чары',108,30);
  }
  if (canInstall(selected?.item)) {
    beltAction('install','Установить');
    primary(fitHint(description(selected,descriptionWidth,'Выбрано  ·  '),descriptionWidth));
    secondary('1–9, 0 · назначить на пояс');
    drawHeld();
    return;
  }
  const target = toolbarHint || hoverStash || hoverQuick || hoverCell || hoverGear;
  const inspected=target??selected, piece=regalia[inspected?.item];
  const find=selected??target, chest=treasureItems[find?.item];
  const fishery=anglerItems[find?.item];
  const seed=kindForSeed(find?.item), harvest=kindFor(find?.item);
  if((seed || harvest?.parents) && !app.stashMenu && !app.packHint) {
    const kind=seed ?? harvest;
    primary(itemName(find.item)+' · '+(seed?kind.growth+' с':kind.recipe+' · '+itemName(kind.potion)));
    if(seed) {
      const hint={
        mint:'Рядом с урожаем даст заряницу',
        dawnBloom:'С мятой · лунник, с урожаем · солнцецвет',
        moonBell:'С солнцецветом даст звездоцвет',
        sunBloom:'С лунником даст звездоцвет',
        starBloom:'После сбора семя вернётся',
      };
      secondary(fitHint(hint[kind.id],descriptionWidth));
      text(b,'На пояс · E на грядке',x+18,beltY+8,amber);
    } else {
      secondary('Селекция · '+kind.parents.map(itemName).join(' × '));
      quickLabel();
    }
    drawHeld();
    return;
  }
  if(find?.item==='hoe' && !app.stashMenu && !app.packHint) {
    primary('Мотыга · J на земле перед собой');
    secondary('E · посадить   S + J · убрать грядку');
    quickLabel();
    drawHeld();
    return;
  }
  if(fishery && find.item!==fishery.dish && !app.stashMenu && !app.packHint) {
    const {gear,food}=fishery;
    if(find.item===fishery.item){
      primary(gear.name+' · Рыбалка');
      secondary(fitHint(gear.effect,descriptionWidth));
      text(b,stackRarity(find).name,x+22,beltY+8,amber);
    }else{
      const fish=find.item===fishery.fish;
      primary(fish?fishery.species+' · '+food.recipe:fishery.material+' · '+fishery.recipe);
      secondary(fish?'Кухня · '+food.name:'Собери · '+gear.name);
      quickLabel();
    }
    drawHeld();
    return;
  }
  if(chest && !app.stashMenu && !app.packHint) {
    if(find.item===chest.part) {
      primary(chest.material+' · '+chest.recipe);
      secondary('Собери · '+chest.gear.name);
      quickLabel();
    }else{
      const active=Object.values(g.gear).includes(find.item) && activeTreasurePairs(g.gear).has(chest.zone);
      const partner=chest.field?'зал этого биома':treasureById[chest.zone].gear.name;
      const label=active?jewelEffect(treasurePairs[chest.zone]):'пара · '+partner;
      primary(fitHint(chest.gear.name+' · '+label,descriptionWidth));
      secondary(chest.gear.effect);
      text(b,active?'Бонус пары':stackRarity(find).name,x+22,beltY+8,active?mint:amber);
    }
    drawHeld();
    return;
  }
  if(piece && !upgradeable && !app.stashMenu && !app.packHint) {
    const row=regaliaBySource[piece.source], active=regaliaPairActive(g,piece.source);
    const other=regalia[piece.item===row.weapon?row.armor:row.weapon];
    const line=active?piece.name+' · '+pairEffects[piece.source]:piece.name+' + '+other.name;
    primary(line);
    secondary(piece.effect);
    const status=active?'Бонус пары':!row.mini && !g.bossRematchWins?.has(row.zone)?'Нужен реванш':stackRarity(inspected).name;
    text(b,status,x+22,beltY+8,active?mint:amber);
    drawHeld();
    return;
  }
  if(Object.hasOwn(regaliaParts,inspected?.item) && !upgradeable && !app.packHint) {
    const row=regaliaBySource[inspected.item.slice(0,-5)];
    primary(row.material+' · Деталь комплекта');
    secondary('Для изделия · '+regalia[row.extra].name);
    quickLabel();
    drawHeld();
    return;
  }
  const relic=isRelic(target)?target:!target && isRelic(selected)?selected:null;
  if (relic) {
    if (!upgradeable) quickLabel();
    text(b,'Реликвия · '+description(relic),x+18,beltY-22,cream);
    text(b,relicDescription(relic),x+18,beltY-12,mint);
    drawHeld();
    return;
  }
  const blade=isFang(target)?target:typeof hoverGear==='string' && hoverGear.includes('Зубастый клинок')?g.h.fang:null;
  if (blade) {
    if (!upgradeable) quickLabel();
    // The header can show the long power text while the two footer rows
    // remain left of the vital meters.
    const reference=isFang(selected)?selected:g.h.fang;
    const compare=reference && reference.instanceId!==blade.instanceId;
    const [rarity,bonuses,power]=fangDescription(blade);
    const powerText=power || 'Зубастый клинок · +25% по раненым';
    // At 8–9 px all four rows need the full header, up to the filters at y+42.
    const tall=compare && b.fontHeight>7;
    const first=y+(tall?3:7), pitch=tall?10:8;
    b.r(x+10,y+(tall?2:5),456,tall?40:34,'241e36');
    if (compare) {
      const [refRarity,refBonuses,refPower]=fangDescription(reference);
      const label=isFang(selected)?'Выбрано':'Надето';
      const refColor=rarityColors[stackRarity(reference).color] ?? mint;
      rarityMark(b,reference,x+15,first+3);
      text(b,label+' · '+refRarity+' · '+upgradeDescription(reference),x+25,first,refColor);
      text(b,refBonuses,x+25,first+pitch,refColor);
      text(b,refPower || 'Зубастый клинок · +25% по раненым',x+25,first+2*pitch,cream);
    }
    text(b,powerText,x+25,compare?first+3*pitch:y+18,cream,0,1,tall?0:1);
    const role=g.equippedFangId===blade.instanceId?'Надето':'Клинок';
    const details=rarity+' · '+upgradeDescription(blade);
    const summary=role+' · '+details;
    const color=rarityColors[stackRarity(blade).color] ?? mint;
    rarityMark(b,blade,x+15,beltY-19);
    text(b,width(summary)<=descriptionWidth-7?summary:details,x+25,beltY-22,color);
    secondary(bonuses);
    drawHeld();
    return;
  }
  if (isFang(selected)) {
    const [rarity,bonuses]=fangDescription(selected);
    const details=rarity+' · '+upgradeDescription(selected);
    const summary='Зубастый клинок · '+details;
    primary(width(summary)<=descriptionWidth?summary:details);
    secondary(bonuses);
    drawHeld();
    return;
  }
  const serving = consumable(selected?.item);
  if (serving && app.packSelection.replace) {
    const old = activeEffect(g.h,serving.group);
    if (old?.item===app.packSelection.replace) {
      primary('Заменить? Пропадёт '+remainingSeconds(old.time)+' с · '+consumable(old.item).label);
      secondary(descriptionOfEffect(serving));
      beltAction('confirmConsume','Заменить',14,67);
      beltAction('cancelConsume','Отмена',83,55);
      drawHeld();
      return;
    }
  }
  const charm = selected?.item === 'catCharm';
  const repair = selected?.item === 'bow' && durability(selected) < 100;
  if (repair) beltAction('repairBow','Починить');
  else if (serving || charm) {
    beltAction('consume',charm ? 'Применить' : serving.group==='meal' ? 'Съесть' : 'Выпить');
  } else if (!upgradeable) quickLabel();

  const effect = repair ? description(selected,descriptionWidth) : serving ? descriptionOfEffect(serving)
    : charm ? 'Кошачий оберег · +1 жизнь Коту, до 9' : '';
  const hovered = typeof target === 'object' ? target : null;
  const hoverDescription = hovered ? description(hovered,descriptionWidth) : target;
  const selectedDescription = selected && description(selected,descriptionWidth,'Выбрано  ·  ');
  const message = app.packHint || effect || selectedDescription || hoverDescription;
  const details = (!selected && hoverCell && canInstall(hoverCell.item) && 'ПКМ · Установить    ЛКМ + цифра · на пояс')
    || toolHint((selected ?? hovered)?.item,g.mapSpec?.generatorVersion)
    || ((selected || app.packHint) && hoverDescription)
    || (repair && 'Верстак · 1 доска + 1 волокно') || ancientItem((selected ?? hovered)?.item)?.effect
    || huntGear[(selected ?? hovered)?.item]?.effect;
  if (message) primary(fitHint(message,descriptionWidth));
  if (details) secondary(fitHint(details,descriptionWidth));
  drawHeld();
}
