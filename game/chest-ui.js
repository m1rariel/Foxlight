import { workshop } from './recipe-ui.js';
import { floor } from './art.js';
import { drawRemoteActions } from './raccoon-talents.js';
import { CHEST_SIZE, nearbyChests, isPersonalChest, personalChest } from './chests.js';
import { RECIPES } from './craft.js';
import { inventoryView, itemSection, stackName, stockCount } from './inventory.js';
import { text, width } from './type.js';

const cream = 'fff1c8', amber = 'ffcb62', tan = 'd3aa90', mint = 'a4e6cc';
const cellHeight = 28, rowPitch = 30, columnGap = 3;
const stashModes = [
  ['all', 'Все материалы', 'Заполнить стопки и свободные места рядом'],
  ['item', 'По предмету', 'Тот же предмет, затем ближайший пустой сундук'],
  ['category', 'По категории', 'Та же группа, затем ближайший пустой сундук'],
];
const stashActions = { all: 'Разложить · все', item: 'Разложить · предмет', category: 'Разложить · группа' };

export function stashWindow(b, app, panel, button) {
  const w = 476, h = 242;
  const x = floor((b.w - w) / 2), y = floor((b.h - h) / 2);
  panel(b, x, y, w, h);
  text(b, 'Быстрая раскладка', x + 18, y + 15, amber, 0, 2);
  text(b, 'Избранное и быстрый доступ остаются в рюкзаке', x + 18, y + 39, tan);
  for (const [index, [id, label, description]] of stashModes.entries()) {
    const top = y + 60 + index * 47;
    const color = button(b, app, `stash:${id}`, x + 14, top, 448, 40, 'thin');
    const active = (app.stashMode ?? 'all') === id;
    if (active) b.r(x + 18, top + 6, 2, 28, amber);
    text(b, label, x + 27, top + 7, active ? amber : color);
    text(b, description, x + 27, top + 24, cream);
  }
  const cancel = button(b, app, 'stashCancel', x + 350, y + 210, 112, 22, 'thin');
  text(b, 'Отмена', x + 406, y + 217, cancel, 0.5);
}

function stackGrid(b, app, button, paintCell, remainingStack, { cells, columns, cellWidth, action, x, y, offset=0, chestId }) {
  let hovered;
  for (const [index, source] of cells.entries()) {
    const cx = x + index % columns * (cellWidth + columnGap);
    const cy = y + floor(index / columns) * rowPitch;
    if (action === 'deposit' && source && itemSection(source.item) !== 'materials') {
      b.shade(cx, cy, cellWidth, cellHeight, '181222', 0.68);
      b.r(cx + 1, cy + cellHeight - 1, cellWidth - 2, 1, '4c3548');
      continue;
    }
    const id = action === 'deposit' ? `deposit:${source?.item ?? ''}:${offset + index}` : `take:${index}`;
    const hover = button(b, app, id, cx, cy, cellWidth, cellHeight, 'plain') === amber;
    const selection = app.packSelection;
    const active = selection?.slot === offset + index && selection?.chestId === chestId;
    const stack = remainingStack(source, active ? selection : null);
    paintCell(b, cx, cy, cellWidth, cellHeight, stack, hover, active);
    if (hover) hovered = stack;
  }
  if (hovered) text(b, `${stackName(hovered)} · ${hovered.count} шт.`, x, y + 154, cream);
}

export function chestWindow(b, g, app, panel, button, paintCell, remainingStack = stack => stack) {
  const w = 496, h = 272;
  const x = floor((b.w - w) / 2), y = floor((b.h - h) / 2);
  const chests = app.remoteChest ? [personalChest(g)].filter(c => c && c.id === app.chestId) : nearbyChests(g);
  const selected = chests.find(chest => chest.id === app.chestId) ?? chests[0];
  const crafting = app.chestCraft;
  panel(b, x, y, w, h);

  if (app.chestNameDraft != null) {
    text(b, 'Название сундука', x + w / 2, y + 40, amber, 0.5, 2);
    b.r(x + 64, y + 99, 368, 34, '221a2c');
    text(b, Array.from(String(app.chestNameDraft)).slice(0, 16).join('') || 'Введите название', x + w / 2, y + 112, cream, 0.5);
    text(b, 'До 16 символов', x + w / 2, y + 157, tan, 0.5);
    const save = button(b, app, 'saveName', x + 110, y + 194, 132, 26);
    text(b, 'Сохранить', x + 176, y + 203, save, 0.5);
    const cancel = button(b, app, 'cancelName', x + 254, y + 194, 132, 26);
    text(b, 'Отмена', x + 320, y + 203, cancel, 0.5);
    return;
  }

  const actionHint = selected && !crafting && app.packHint;
  text(b, actionHint ? Array.from(app.packHint).slice(0, 29).join('') : crafting ? 'Мастерская' : app.remoteChest ? 'Карманное измерение' : 'Сундуки', x + 12, y + 15, actionHint ? cream : amber, 0, actionHint ? 1 : 2);
  const available = stockCount(g, 'chest') || stockCount(g, 'workbench') ||
    RECIPES.some(r => ['chest', 'workbench'].includes(r.output.item));
  if (!app.remoteChest && !crafting && selected && !actionHint && g.h.species === 'raccoon') {
    const personal=isPersonalChest(g,selected);
    const color = personal ? mint : button(b,app,'assignChest',x+102,y+10,82,23,'thin');
    text(b,personal ? 'Личный · R' : 'Назначить R',x+143,y+18,color,0.5);
  }
  if (!app.remoteChest && !crafting && available) {
    const craft = button(b, app, 'chestCraft', x + 188, y + 10, 114, 23, 'thin');
    text(b, 'Изготовление', x + 245, y + 18, craft, 0.5);
  }
  const returnToChests = crafting && !app.directCraft;
  const back = button(b, app, returnToChests ? 'chestCraft' : 'chests', x + 312, y + 10, 82, 23, 'thin');
  text(b, returnToChests ? '< Сундуки' : '< Рюкзак', x + 353, y + 18, back, 0.5);
  const close = button(b, app, 'pack', x + 400, y + 10, 84, 23, 'thin');
  text(b, 'Закрыть', x + 442, y + 18, close, 0.5);

  if (crafting) return workshop(b, g, app, button, paintCell, remainingStack, x, y);
  if (selected) {
    if (app.remoteChest) {
      text(b, 'Личный сундук ' + selected.id, x + 263, y + 44, amber);
      drawRemoteActions(b,g,app,button,x,y);
    } else {
      const stash = button(b, app, 'stash', x + 105, y + 39, 138, 18, 'thin');
      const mode = stashModes.find(([id]) => id === (app.stashMode ?? 'all')) ?? stashModes[0];
      text(b, stashActions[mode[0]], x + 174, y + 44, stash, 0.5);
      const menu = button(b, app, 'stashMenu', x + 246, y + 39, 21, 18, 'thin');
      b.poly(menu, x + 252, y + 46, x + 261, y + 46, x + 256, y + 51);
      // A narrow tab also needs room for the active marker.
      if (chests.length > 3 || chests.some(c=>width('Сундук '+c.id)>57)) {
        const current = chests.indexOf(selected);
        for (const step of chests.length>1 ? [-1, 1] : []) {
          const target = chests[(current + step + chests.length) % chests.length];
          const tx = x + (step < 0 ? 270 : 448);
          const color = button(b, app, 'chest:' + target.id, tx, y + 39, 36, 18, 'thin');
          text(b, step < 0 ? '<' : '>', tx + 18, y + 44, color, 0.5);
        }
        text(b, 'Сундук ' + selected.id, x + 377, y + 44, amber, 0.5);
      } else for (const [index, chest] of chests.entries()) {
        const tx = x + 270 + index * 74;
        const tab = button(b, app, `chest:${chest.id}`, tx, y + 39, 66, 18, 'plain');
        const active = selected === chest;
        if (active) b.r(tx + 2, y + 42, 2, 12, amber);
        text(b, `Сундук ${chest.id}`, tx + 33, y + 44, active ? amber : tab, 0.5);
      }
    }

    const {cells} = inventoryView(g);
    const offset = cells.length>30 && app.packPage ? 30 : 0;
    if (cells.length>30) {
      const page = button(b,app,'packPage',x+12,y+39,86,18,'thin');
      text(b,offset ? '<  31-60' : '1-30  >',x+55,y+44,page,0.5);
    }
    const materials = cells.slice(offset,offset+30);
    const slots = Array.from({ length: CHEST_SIZE }, (_, index) => selected.slots[index]);
    text(b, 'Из рюкзака  >', x + 12, y + 64, amber);
    text(b, `${cells.filter(Boolean).length} / ${cells.length}`, x + 237, y + 64, tan, 1);
    text(b, '<  ' + (selected.name || 'Из сундука'), x + 263, y + 64, mint);
    text(b, `${slots.filter(Boolean).length} / ${CHEST_SIZE}`, x + 484, y + 64, tan, 1);
    b.r(x + 249, y + 64, 1, 162, '684553');
    stackGrid(b, app, button, paintCell, remainingStack, {
      cells: materials, offset, columns: 6, cellWidth: 35, action: 'deposit', x: x + 12, y: y + 77,
    });
    stackGrid(b, app, button, paintCell, remainingStack, {
      cells: slots, chestId: selected.id, columns: 8, cellWidth: 25, action: 'take', x: x + 263, y: y + 77,
    });
  } else {
    text(b, 'Сундуков рядом нет', x + w / 2, y + 113, cream, 0.5);
  }

  b.r(x + 12, y + 240, 472, 1, '684553');
  if (selected && !crafting) {
    const actions = [
      ['lootAll', 'Взять всё', 66],
      ['depositAll', 'Всё сюда', 65],
      ['restock', 'Пополнить', 67],
      ['sortChest', 'Сортировать', 78],
      ['renameChest', 'Название', 65],
      ['moveChest', 'Переставить', 116],
    ];
    let bx = x + 12;
    for (const [id, label, bw] of actions) {
      if (app.remoteChest && (id === 'renameChest' || id === 'moveChest')) continue;
      const enabled = id !== 'moveChest' || !selected.slots.some(Boolean);
      const transfer = id === 'lootAll' || id === 'depositAll' || id === 'restock';
      const color = enabled ? button(b, app, id, bx, y + 246, bw, 20, transfer ? 'thin' : 'plain') : tan;
      if (id === 'sortChest') b.r(bx - 2, y + 249, 1, 14, '684553');
      text(b, label, bx + bw / 2, y + 253, color, 0.5);
      bx += bw + 3;
    }
  } else if (app.packHint) text(b, app.packHint, x + 12, y + 252, cream);
}
