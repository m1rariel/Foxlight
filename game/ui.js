import { drawBeaconMenu } from './rare-event-beacon.js';
import { effectLabels } from './consumables.js';
import { talentMenu } from './talent-menu.js';
import { level, points, xp } from './level.js';
import { drawDifficulty, drawDifficultySummary } from './difficulty-ui.js';
import { drawGrimoire } from './grimoire.js';
import { paintVillageTrade } from './village-trade-art.js';
import { paintBlueprint } from './blueprint-art.js';
import { paintCircuit } from './circuit.js';
import { calendar } from './calendar.js';
import { combatRows } from './combat-options.js';
import { drawConditions } from './condition-art.js';
import { W, H, round, abs, floor, cos, sin, max, limit, mix, surface } from './art.js';
import { width, text } from './type.js';
import { BEACON } from './valley.js';
import { drawHero, equipment } from './hero.js';
import { time, promptFor, ready } from './world.js';
import { BEACON_ITEMS, ITEMS, itemCount } from './catalog.js';
import { dashCost, heartHP, maxVitals, staminaLimit, manaLimit } from './vitals.js';
import { practiceRate, PROFESSIONS, LEVEL_THRESHOLDS, MAX_LEVEL, levelFor } from './professions.js';
import { drawFishingChoice, fishingHint, fishingRequirements } from './fishing-art.js';
import { hasSelectedRod } from './fishing.js';
import { characters } from './characters.js';
import { names as biomeNames, landscapeAt } from './biomes.js';
import { SIZES } from './generator.js';
import { QUICK_SLOTS } from './backpack.js';
import { buckets } from './buckets.js';
import { furnishings, plumbingParts, colors, textures } from './decor.js';
import { compatibleDisplay } from './display.js';
import { drawFinish } from './decor-art.js';
import { buildingMaterials } from './materials.js';
import { houseParts } from './house.js';
import { itemName, quickItem, stockCount } from './inventory.js';
import { backpackWindow, isPlacementMaterial, packCell, packIcon, packItem } from './pack-ui.js';

const sizeNames = { small: 'Маленький', medium: 'Средний', large: 'Большой' };
const mapDescription = spec => SIZES[spec.size].join(' x ') + ' · Зерно ' + spec.seed + ' · v' + spec.generatorVersion;

const dark = '21182d',
  plum = '362538',
  amber = 'ffcb62',
  cream = 'fff1c8',
  tan = 'c99b73';
export const includes = (hit, x, y) => x >= hit.x && x < hit.x + hit.w && y >= hit.y && y < hit.y + hit.h;
function cut(b, x, y, w, h, co, d = 2) {
  b.r(x + d, y, w - d * 2, h, co);
  b.r(x, y + d, w, h - 2 * d, co);
  if (d >= 2) b.r(x + 1, y + 1, w - 2, h - 2, co);
}
function panel(b, x, y, w, h, sel = false) {
  cut(b, x, y + 2, w, h, '170f24', 3);
  cut(b, x, y, w, h, dark, 3);
  cut(b, x + 1, y + 1, w - 2, h - 2, sel ? 'ffb135' : '8a533c');
  cut(b, x + 2, y + 2, w - 4, h - 4, sel ? 'fff7a4' : 'd88a4d');
  cut(b, x + 3, y + 3, w - 6, h - 6, sel ? 'b65625' : '4d2a35');
  cut(b, x + 4, y + 4, w - 8, h - 8, sel ? '804022' : plum, 1);
  b.r(x + 4, y + 1, w - 8, 1, sel ? 'fff5b4' : 'ffce7e');
  for (const a of [x + 2, x + w - 3]) {
    b.p(a, y + 2, cream);
    b.p(a, y + h - 3, sel ? 'fff9b8' : 'ebaa55');
  }
}
function pill(b, x, y, w, h) {
  cut(b, x, y, w, h, '231a32');
  cut(b, x + 1, y + 1, w - 2, h - 2, '523143');
  cut(b, x + 1, y + 1, w - 2, h - 3, '39283b');
}
function heart(b, x, y, hp) {
  const map = [
    '..###..###..',
    '.##ww##rr##.',
    '#wllrrrroor#',
    '#wlrrrrrror#',
    '#rrrrrrrrbr#',
    '#rrrrrrrbbb#',
    '.orrrrrbbb#.',
    '..orrrbbb#..',
    '...orbbr#...',
    '....orb#....',
    '.....##.....',
  ];
  const full = { '#': dark, w: 'fff9e3', l: 'ffb39e', o: 'ec4043', r: 'ff484d', b: 'b42442' };
  const empty = { '#': dark, w: '664359', l: '664359', o: '39243b', r: '54334d', b: '3e283f' };
  b.stamp(x, y, map, hp >= heartHP ? full : empty);
  if (hp > 0 && hp < heartHP) {
    const rows = Math.ceil(9 * hp / heartHP);
    b.stamp(x, y + 10 - rows, map.slice(10 - rows, 10), full);
  }
}
function reserve(b, x, y, label, value, capacity, color) {
  text(b, label, x, y, cream);
  const step=capacity>5?5:9;
  for (let i = 0; i < capacity; i++) {
    const cell = x + 75 + i * step;
    b.r(cell, y, step-1, 7, dark);
    b.r(cell + 1, y + 1, step-3, 5, i < value ? color : '64485a');
  }
}
function sun(b, x, y, night) {
  if (night) {
    b.oval(x, y, 7, 7, 'e5e1fa');
    b.oval(x + 3, y - 3, 6, 6, plum);
    b.star(x + 4, y, 2, 'ffd44b');
    return;
  }
  for (let i = 0; i < 8; i++) {
    const dx = cos((i * Math.PI) / 4),
      dy = sin((i * Math.PI) / 4);
    b.line(x + dx * 6, y + dy * 6, x + dx * 8, y + dy * 8, 'ffb832', 2);
  }
  b.oval(x, y, 5, 5, 'ed802c');
  b.oval(x, y - 1, 4, 4, 'ffda51');
  b.oval(x - 1, y - 2, 2, 2, 'fff69d');
}
function counter(b, x, y, id, n) {
  packItem(b, x, y, id);
  text(b, n, x + 9, y - 3, n ? cream : 'bc95a0');
}
function button(b, app, id, x, y, w, h, style = 'box') {
  let hit = { id, x, y, w, h };
  app.hits.push(hit);
  let hover = includes(hit, app.px, app.py);
  if (style === 'box') panel(b, x, y, w, h, hover);
  if (style === 'thin') pill(b, x, y, w, h);
  return hover ? amber : cream;
}
function caption(b, str, x, y, col = cream) {
  let w = width(str) + 15;
  x = round(limit(x, w / 2 + 3, b.w - w / 2 - 3));
  let bx = round(x - w / 2);
  pill(b, bx, y, w, 16);
  text(b, str, x, y + 4, col, 0.5);
}
function tinyButtons(b, app) {
  const edge = b.w - W;
  const m = button(b, app, 'mute', edge + 446, 10, 26, 26);
  b.r(edge + 452, 21, 4, 5, m);
  b.poly(m, edge + 454, 21, edge + 459, 17, edge + 459, 29, edge + 454, 26);
  if (app.mute) {
    b.line(edge + 461, 21, edge + 465, 25, 'ff775a');
    b.line(edge + 461, 25, edge + 465, 21, 'ff775a');
  } else {
    b.r(edge + 461, 21, 1, 5, amber);
    b.r(edge + 463, 20, 1, 7, m);
    b.p(edge + 462, 19, m);
    b.p(edge + 462, 27, m);
  }
  const co = button(b, app, 'pause', edge + 476, 10, 26, 26);
  b.r(edge + 484, 18, 3, 11, co);
  b.r(edge + 491, 18, 3, 11, co);
}
function top(b, g, app) {
  const edge = b.w - W,
    center = floor(b.w / 2),
    x = 11,
    y = 10;
  const active = !!g.h.conditions;
  const healthY = active ? 15 : y;
  panel(b, x, active ? 17 : y, 134, active ? 42 : 47);
  text(b, String(Math.ceil(g.h.hp)), x + 24, healthY + 9, 'ff9283', 1);
  for (let i = 0; i < maxVitals.hp / heartHP; i++)
    heart(b, x + 28 + i * 16, healthY + 7, g.h.hp - i * heartHP);
  reserve(b, x + 8, healthY + 21 + (active ? 0 : 2), 'Мана', g.h.mana, manaLimit(g.h), 'a495ff');
  reserve(b, x + 8, healthY + 31 + (active ? 0 : 3), 'Выносливость', g.h.stamina, staminaLimit(g.h), '8bdd83');
  if (g.h.species==='cat') text(b,'x'+g.lives,x+112,healthY+9,'dfbbff');
  if(g.wolves){
    const {rage,companion,cooldown,remaining}=g.wolves;
    caption(b,'Альфа '+companion.level+' · '+(remaining?'Стая '+Math.ceil(remaining)+' с':cooldown?'R '+Math.ceil(cooldown)+' с':'R · Стая'),edge+439,43,'acd8fc');
    b.r(edge+396,61,86,4,'432a3a');
    b.r(edge+397,62,round(84*rage.value/10),2,'ff965e');
  }
  if (!g.h.shadow && g.h.shadowCooldown>0) caption(b,'Тень '+Math.ceil(g.h.shadowCooldown)+' с',edge+446,43,'b0abc3');
  if (g.h.shadow>0) caption(b,'Тень '+Math.ceil(g.h.shadow)+(g.h.ambush?'  x3':''),edge+446,43,'dfbbff');
  effectLabels(g.h).forEach((label,i)=>text(b,label,x+67+i*148,85,'8bdd83',0.5));
  const a = button(b, app, 'quest', x, y + 51, 134, 18, 'thin');
  for (const [i, id] of BEACON_ITEMS.entries())
    counter(b, x + 9 + i * 32, y + 60, id, itemCount(g.bag, id));
  if (a === amber) text(b, 'Задание', x + 67, y + 74, cream, 0.5, 1, 2);
  button(b, app, 'pack', 151, 59, 34, 26);
  packIcon(b, 161, 66);
  const m = time(g),
    {season,day} = calendar(g.clock),
    hour = floor(m / 60) % 24,
    pad = (n) => String(n).padStart(2, '0');
  panel(b, edge + 366, y, 76, 26);
  sun(b, edge + 380, 23, hour >= 20 || hour < 6);
  text(b, season + ' ' + day, edge + 414, 15, cream, 0.5);
  text(b, pad(hour) + ':' + pad(floor(m % 60)), edge + 414, 25, amber, 0.5);
  tinyButtons(b, app);
  const region = g.map.biomeAt ? biomeNames[landscapeAt(g, g.h.x, g.h.y)] :
    g.mapSpec
      ? sizeNames[g.mapSpec.size] + ' · Зерно ' + g.mapSpec.seed
      : g.h.x < -110
      ? 'Мшистый лес'
      : g.h.x < 520
        ? 'Лисья долина'
        : g.h.x < 958
          ? 'Янтарный перевал'
          : 'Тихие мельницы';
  const w = width(region);
  text(b, region, center, 17, 'fff3cc', 0.5, 1, 2);
  for (let s of [-1, 1]) {
    let u = round(center + s * (w / 2 + 10));
    b.star(u, 20, 3, 'ffdd84');
    b.p(u, 20, 'fffad4');
    b.line(u + 5 * s, 20, u + 18 * s, 20, 'ffca87');
    b.p(u + 21 * s, 20, cream);
  }
  if (g.h.tool === 1) blockMaterials(b, g, app);
  if (active) drawConditions(b, g.h, x, 1, app);
}

function blockMaterials(b, g, app) {
  const selected = app.blockMaterial || 'dirt';
  for (const [i, id] of ['dirt', 'stone'].entries()) {
    const x = 11 + i * 70, y = 91;
    const hit = { id: 'block-' + id, x, y, w: 64, h: 30 };
    app.hits.push(hit);
    const active = selected === id;
    panel(b, x, y, hit.w, hit.h, active || includes(hit, app.px, app.py));
    packItem(b, x + 13, y + (id === 'dirt' ? 15 : 17), id);
    const count = id === 'dirt' ? g.dirt : itemCount(g.bag, 'stone');
    text(b, id === 'dirt' ? 'Земля' : 'Камень', x + 24, y + 6, active ? amber : cream);
    text(b, count || 0, x + 24, y + 17, count ? cream : tan);
  }
  const layer = { id: 'wallLayer', x: 151, y: 124, w: 64, h: 18 };
  app.hits.push(layer);
  const wall = app.blockLayer === 'back';
  panel(b, layer.x, layer.y, layer.w, layer.h, wall || includes(layer, app.px, app.py));
  text(b, wall ? 'Слой: фон' : 'Слой: блок', 183, 129, wall ? amber : cream, 0.5);
  const pipes=[...plumbingParts,...buckets].filter(item=>stockCount(g,item)>0);
  if (pipes.length && !app.decorList) {
    const color=button(b,app,'plumbing-list',11,143,134,17);
    text(b,app.plumbingList?'К блокам':pipes.includes(selected)?itemName(selected)+' >':'Жидкости >',78,148,color,.5);
  }
  const plumbing=app.plumbingList && pipes.length;
  if (plumbing) for (const [i,item] of pipes.entries()) {
    const x=11+(i%3)*106,y=162+floor(i/3)*19;
    const color=button(b,app,'plumbing:'+item,x,y,104,18);
    text(b,itemName(item)+' '+stockCount(g,item),x+52,y+6,color,.5);
  }
  const furniture=furnishings.filter(item=>stockCount(g,item)>0);
  const paint=stockCount(g,'paint');
  if (paint || furniture.length) {
    const color=button(b,app,'decor-list',11,123,134,17);
    text(b,app.decorList?'К блокам':(selected==='paint' || furnishings.includes(selected))?itemName(selected)+' >':'Оформление >',78,128,color,.5);
  }
  if (app.decorList && (paint || furniture.length)) {
    const cols=furniture.length>12 ? 6 : 3;
    for (const [i,item] of furniture.entries()) {
      const x=11+(i%cols)*82,y=145+floor(i/cols)*18;
      const color=button(b,app,'decor:'+item,x,y,80,17);
      const short={flowerBox:'Ящик цветов',lantern:'Фонарь',teleporter:'Телепорт'};
      text(b,(short[item]??itemName(item))+' '+stockCount(g,item),x+40,y+5,color,.5);
    }
    if (paint) {
      const y=145+Math.ceil(furniture.length/cols)*18;
      for (const [i,texture] of textures.entries()) for (const [j,color] of colors.entries()) {
        const x=11+(i*3+j)*32;
        button(b,app,'decor:paint:'+color+':'+texture,x,y,29,22);
        drawFinish(b,x+6,y+3,{color,texture});
      }
      text(b,'Кирпич       Доски',286,y+7,tan,.5);
    }
  }
  let index = 0;
  const options=[['wall','wall'],...Object.entries(houseParts),...buildingMaterials.map(id=>[id,id])]
    .filter(([part,item])=>selected===part || stockCount(g,item)>0);
  const columns=Math.max(3,Math.ceil(options.length/4));
  const pitch=Math.min(86,floor((W-16)/columns));
  for (const [part,item] of options) {
    if (plumbing || app.decorList && (paint || furniture.length)) break;
    const count = stockCount(g,item);
    const x = 11 + (index % columns) * pitch, y = 162 + floor(index / columns) * 19;
    const color = button(b,app,'block-'+part,x,y,pitch-2,18);
    const label = part === 'slopeLeft' ? 'Скос <' : part === 'slopeRight' ? 'Скос >' : itemName(item);
    const short={amberBlock:'Янтарь',astralGlass:'Астр. стек.',healingResin:'Смола'}[part];
    text(b,(short??label)+' '+count,x+floor(pitch/2),y+6,selected === part ? amber : color,0.5);
    index++;
  }
  // Ore is a resource, not a selectable placement material.
  pill(b, 151, 91, 64, 30);
  text(b, 'Руда', 159, 97, cream);
  text(b, g.ore || 0, 159, 108, g.ore ? cream : tan);
  if (!pipes.length && !(app.decorList && (paint || furniture.length)) && (g.rareOre || g.map.biomeAt?.(g.h.x, g.h.y) === 'depths')) {
    pill(b, 11, 140, 134, 18);
    text(b, 'Редкая руда  ' + g.rareOre, 18, 146, amber);
  }
}

function quickBelt(b, g, app, y) {
  const x0 = floor(b.w / 2) - (app.touch ? 103 : 100);
  const pitch = app.touch ? 21 : 24;
  const w = app.touch ? 20 : 22;
  for (let index = 0; index < QUICK_SLOTS; index++) {
    const x = x0 + index * pitch, center = x + floor(w / 2);
    const hit = { id: 'slot' + index, x, y, w, h: 35 };
    app.hits.push(hit);
    const selected = index === g.quickSlot;
    const hover = includes(hit, app.px, app.py);
    const item = quickItem(g, index);
    packCell(b, x, y, w, hit.h, { active: selected, hover, filled: !!item });
    if (item) packItem(b, center, y + 16, item);
    if (item === 'apple' || item === 'mintSeeds' || isPlacementMaterial(item)) {
      const count = g.pack.cells[g.pack.quick[index].slot].count;
      text(b, count, center, y + 25, cream, 0.5);
    }
    if (selected) {
      b.poly('28172b', center - 6, y - 7, center + 6, y - 7, center, y - 1);
      b.poly(amber, center - 4, y - 6, center + 4, y - 6, center, y - 2);
    }
    if (hover) {
      const label = item ? itemName(item) : 'Свободный слот';
      caption(b, label, center, y - 24);
    }
  }
}

function belt(b, g, app) {
  const edge = b.w - W;
  // Keep the bottom row playable when the camera reaches the world floor.
  const bottom = g.h.tool!==1 && g.h.y + app.viewTop > b.h - 62 ? -90 : b.h - H;
  quickBelt(b, g, app, bottom + 243);
  if (app.mode==='play' && !g.expedition && !g.noclip && hasSelectedRod(g))
    drawFishingChoice(b,g,bottom+178,(id,x,y,w,h)=>button(b,app,id,x,y,w,h));
  if (app.touch) {
    const dash = button(b, app, 'dash', edge + 458, bottom + 193, 42, 40);
    b.line(edge + 469, bottom + 208, edge + 483, bottom + 208, '8bdd83', 2);
    b.poly('8bdd83', edge + 480, bottom + 201, edge + 488, bottom + 208, edge + 480, bottom + 215);
    text(b, 'Рывок', edge + 479, bottom + 220, dash, 0.5);
    for (let [id, x] of [
      ['left', 9],
      ['right', 55],
      ['down', 108],
      ['use', edge + 366],
      ['attack', edge + 412],
      ['jump', edge + 458],
    ]) {
      const col = button(b, app, id, x, bottom + 237, 42, 42);
      if (id === 'attack') equipment(b, x + 12, bottom + 267, -0.8, 0, 0.79);
      else if (id === 'use') text(b, 'E', x + 21, bottom + 251, col, 0.5, 2);
      else if (id === 'down') b.poly(col, x + 10, bottom + 253, x + 21, bottom + 263, x + 32, bottom + 253);
      else if (id === 'jump') b.poly(col, x + 10, bottom + 261, x + 21, bottom + 251, x + 32, bottom + 261);
      else text(b, id === 'left' ? '<' : '>', x + 21, bottom + 251, col, 0.5, 2);
    }
    return;
  }
  const help = button(b, app, 'help', edge + 476, bottom + 249, 26, 26);
  text(b, '?', edge + 489, bottom + 259, help, 0.5);
}
function practice(b, g, center, y) {
  const rows = [
    ['woodcutting', 'farming', 'combat'],
    ['athletics', 'mining', 'magic', 'fishing'],
    ['smithing', 'alchemy', 'cooking'],
  ];
  for (const [r, ids] of rows.entries()) {
    const row = y + r * 16;
    const spacing = ids.length === 4 ? 76 : 96;
    const barWidth = ids.length === 4 ? 68 : 78;
    for (const [i, id] of ids.entries()) {
      const x = center + (i - (ids.length - 1) / 2) * spacing;
      const xp = g.professions[id].xp;
      const level = levelFor(xp);
      const start = LEVEL_THRESHOLDS[level - 1];
      const progress = level === MAX_LEVEL ? 1 : (xp - start) / (LEVEL_THRESHOLDS[level] - start);
      text(b, PROFESSIONS[id].name + ' ' + level, x, row, cream, 0.5);
      b.r(x - barWidth/2, row + 9, barWidth, 3, '694450');
      b.r(x - barWidth/2, row + 9, round(barWidth * progress), 3, amber);
    }
  }
}

function book(b, app, g) {
  const extra = app.mode === 'quest' ? 40 : 0;
  const center = floor(b.w / 2),
    x0 = center - W / 2,
    y0 = floor((b.h - H - extra) / 2);
  b.shade(0, 0, b.w, b.h, '150f25', 0.62);
  panel(b, x0 + 99, y0 + 26, 314, 235 + extra);
  if (app.mode === 'quest') {
    text(b, 'Уровень '+level(g)+'  ·  Очки талантов '+points(g), center, y0 + 34, amber, 0.5);
    text(b, level(g)===30 ? 'Максимальный уровень' : 'Опыт '+xp(g)%100+' / 100', center, y0 + 45, cream, 0.5);
  } else text(b, 'Лисий огонь', center, y0 + 40, amber, 0.5, 2);
  if (app.mode==='quest') text(b,'Рыбалка · '+fishingRequirements,center,y0+55,cream,.5);
  b.r(x0 + 116, y0 + 62, 281, 1, '93604d');
  if (app.mode === 'quest') {
    text(
      b,
      g.lit ? 'Маяк горит. Долина в безопасности!' : 'Собери припасы и зажги маяк справа',
      center,
      y0 + 73,
      cream,
      0.5,
    );
    if (!g.lit) text(b, 'Маяк расходует по 1 единице каждого ресурса', center, y0 + 84, tan, 0.5);
    else text(b, g.knowsSpark ? 'Заклинание Искра  ·  K в сторону курсора' : 'Нажми E у маяка, чтобы изучить заклинание', center, y0 + 84, amber, 0.5);
    const instr = {
      crop: practiceRate(g.professions,'farming')>1 ? 'Посади семя у дома. Собери через 7,5 с' : 'Посади семя у дома. Собери через 9 с',
      stone: 'Разбей руду с голубыми кристаллами',
      wood: 'Сруби дерево у тропы',
      spark: 'Источник · Искристый слизень',
    };
    for (const [i, id] of BEACON_ITEMS.entries()) {
      const y = y0 + 105 + i * 24;
      counter(b, x0 + 126, y, id, itemCount(g.bag, id));
      text(b, ITEMS[id].name, x0 + 154, y - 8, amber);
      text(b, instr[id], x0 + 154, y + 3, cream);
    }
    text(b, g.knowsSpark ? 'Расход 1 ед. маны  ·  +1 каждые 5 с' : 'E   Действие рядом с целью', center, y0 + 194, '90e8d2', 0.5);
    practice(b, g, center, y0 + 207);
    const bonuses=[];
    if(levelFor(g.professions.mining.xp)>=5)bonuses.push('Руда +25%');
    if(practiceRate(g.professions,'woodcutting')>1)bonuses.push('Рубка +25%');
    if(practiceRate(g.professions,'farming')>1)bonuses.push('Рост +20%');
    if(practiceRate(g.professions,'athletics')>1)bonuses.push('Бег +10%');
    if(bonuses.length)text(b,bonuses.join(' · '),center,y0+254,amber,.5);
  } else {
    const lines = [
      ['A D  /  < >', 'Идти влево и вправо'],
      ['SPACE  /  W', 'Прыгнуть. Сойти с мостка  S'],
      ['J  /  ЛКМ', 'Применить предмет. Можно удерживать'],
      ['E', 'Собирать, сажать, добывать, лечиться'],
      ['1 - 9 / 0', 'Выбрать предмет на панели'],
      ['B / TAB', 'Открыть рюкзак'],
      ['X / G', 'Меч / заряд оружия 0,7 с (2 ед.)'],
      ['SHIFT', 'Блок 2 ед. / парирование 0,18 с'+(g.knowsSpark?' · +K Искра':'')],
      ['ALT / C', 'Тихий шаг сзади / рывок за ' + dashCost + ' ед.'],
      ...(stockCount(g,'bow') ? [['Z Z V / G','Две стрелы и яд / дальний выстрел']] : []),
      ...(g.knowsSpark ? [[g.grimoire?'K / L':'K',g.grimoire?'Искра / гримуар'+(g.knowsIce?'  ·  I копьё':''):'Искра · Ищи гримуар в руинах']] : []),
      ...(g.h.species==='cat' ? [['R',`Тень ${g.h.choices?.[20]==='a'?5:4} с / 12 с  ·  Отскок от стены`]] : []),
      ...(g.wolves ? [['R','Зов стаи 8 с · перезарядка 20 с']] : []),
      ...(g.h.species==='rabbit' ? [['R','Подкоп  ·  S при посадке для удара']] : []),
      ['S + X / F', 'Удар вниз / добивание до 20%'],
      ['F', 'Ур. 5 · 1 с на контратаку'],
      ['M ESC - =', 'Звук · Пауза · Чертёж · Проводка'],
    ];
    lines.forEach(([a, d], i) => {
      text(b, a, x0 + 116, y0 + 65 + i * 8, amber);
      text(b, d, x0 + 193, y0 + 65 + i * 8, cream);
    });
    text(b, g.mapSpec ? mapDescription(g.mapSpec) : 'Дом и костры восстанавливают запасы', center, y0 + 186, cream, 0.5);
    text(
      b,
      g.mapSpec ? 'Заново  ·  Текущая карта с тем же зерном' : g.lit ? 'Маяк зажжён. Исследуй долину!' : 'Цель  ·  Зажги маяк за лесом справа',
      center,
      y0 + 196,
      '93edd3',
      0.5,
    );
    text(
      b,
      app.persistence ? 'Прогресс сохраняется на этом Mac' : 'Игра без сохранения',
      center,
      y0 + 206,
      tan,
      0.5,
    );
  }
  const opts = app.mode === 'quest'
    ? [['resume', 'К игре'], ['talents', 'Таланты'], ['help', 'Управление']]
    : [['resume', 'К игре'], ['quest', 'Задание'], ['new', 'Заново']];
  const w = opts.length === 3 ? 91 : 134;
  const buttonsY = y0 + (app.mode === 'quest' ? 262 : 217);
  for (let i = 0; i < opts.length; i++) {
    const [id, label] = opts[i],
      x = round(center - ((w + 5) * opts.length) / 2 + i * (w + 5) + 2);
    const co = button(b, app, id, x, buttonsY, w, 28);
    text(b, label, x + w / 2, buttonsY + 10, id === 'resume' ? 'a5f5bf' : co, 0.5);
  }
  if (app.mode !== 'quest') {
    const co = button(b, app, 'worlds', center - 46, y0 + 266, 92, 20);
    text(b, 'Мир', center, y0 + 273, co, 0.5);
    const combat = button(b, app, 'combat', center + 51, y0 + 266, 92, 20);
    text(b, 'Бой  C', center + 97, y0 + 273, combat, 0.5);
  }
}

function combatMenu(b, app) {
  const cx = floor(b.w / 2), top = floor((b.h - H) / 2);
  b.shade(0, 0, b.w, b.h, '150f25', 0.62);
  panel(b, cx - 157, top + 9, 314, 270);
  text(b, 'Бой', cx, top + 22, amber, 0.5, 2);
  combatRows.forEach(([key, label, values, names = ['Вкл', 'Выкл']], i) => {
    const y = top + 46 + i * 23;
    const color = button(b, app, 'combat-' + key, cx - 141, y, 282, 21);
    const value = names[values.indexOf(app.combatOptions[key])];
    text(b, i + 1, cx - 130, y + 7, amber);
    text(b, label, cx - 112, y + 7, color);
    text(b, value, cx + 130, y + 7, value === 'Выкл' ? tan : 'a5f5bf', 1);
  });
  text(b, app.combatSaveError ? 'Не удалось сохранить настройки' : 'Общие настройки для всех миров',
    cx, top + 231, app.combatSaveError ? 'ff9680' : tan, 0.5);
  const back = button(b, app, 'combat-back', cx - 64, top + 244, 128, 21);
  text(b, 'Назад  ESC', cx, top + 251, back, 0.5);
}

const portraits = characters.map(({ id }) => surface(80, 52, (b) => {
  b.oval(39, 49, 18, 2, dark);
  drawHero(b, { species: id, grounded: true, face: 1, stride: 0, vx: 0, tool: 0 }, 39, 48, 0);
  b.freezeLayer();
}));
const abilityTypes = ['Пассивное свойство', 'Активная способность', 'Особый талант'];

function characterPicker(b, app, canCancel) {
  const center = floor(b.w / 2),
    x0 = center - W / 2,
    y0 = floor((b.h - H) / 2),
    selected = characters[app.selectedCharacter];
  b.shade(0, 0, b.w, b.h, dark, 0.7);
  panel(b, x0 + 16, y0 + 10, 480, 268);
  text(b, 'Выбор героя', center, y0 + 20, cream, 0.5, 2);
  const difficulty=button(b,app,'difficulty',x0+29,y0+18,108,19);
  text(b,'Сложность',x0+83,y0+24,difficulty,.5);
  const worlds = button(b, app, 'worlds', x0 + 398, y0 + 18, 85, 19);
  text(b, 'Мир', x0 + 440, y0 + 24, worlds, 0.5);
  for (const [i, character] of characters.entries()) {
    const x = x0 + 29 + i * 92, y = y0 + 42;
    const current = character === selected;
    const co = button(b, app, 'character-' + character.id, x, y, 86, 71, 'plain');
    panel(b, x, y, 86, 71, current || co === amber);
    b.r(x + 5, y + 5, 76, 50, mix(dark, character.accent, current ? 0.29 : 0.13));
    b.blit(portraits[i], x + 3, y + 4);
    text(b, i + 1, x + 8, y + 8, character.accent);
    text(b, character.name, x + 43, y + 59, current ? character.accent : co, 0.5);
  }
  text(b, selected.name + '  ·  ' + selected.title, center, y0 + 120, selected.accent, 0.5);
  pill(b, x0 + 29, y0 + 132, 454, 82);
  for (const [i, [name, description]] of selected.abilities.entries()) {
    let y = y0 + 137 + i * 26;
    if (i) b.r(x0 + 38, y - 4, 436, 1, '66485c');
    text(b, name, x0 + 38, y, selected.accent);
    text(b, abilityTypes[i], x0 + 474, y, tan, 1);
    let line = '';
    y += 9;
    for (const word of description.split(' ')) {
      const next = line ? line + ' ' + word : word;
      if (width(next) > 436) {
        text(b, line, x0 + 38, y, cream);
        y += 9;
        line = word;
      } else line = next;
    }
    text(b, line, x0 + 38, y, cream);
  }
  drawDifficultySummary(b,app,center,y0+216,true);
  const x = center - (canCancel ? 4 : 76);
  const confirm = button(b, app, 'create-confirm', x, y0 + 251, 152, 20);
  text(b, 'Начать  ·  ENTER', x + 76, y0 + 258, confirm, 0.5);
  if (canCancel) {
    const cancel = button(b, app, 'create-cancel', center - 148, y0 + 251, 136, 20);
    text(b, 'Отмена  ·  ESC', center - 80, y0 + 258, cancel, 0.5);
  }
}

function worldPicker(b, g, app) {
  const center = floor(b.w / 2),
    x0 = center - W / 2,
    y0 = floor((b.h - H) / 2),
    species = app.worldsFrom === 'create' ? characters[app.selectedCharacter]?.id : g.h.species,
    index = max(0, characters.findIndex((character) => character.id === species)),
    character = characters[index];
  b.shade(0, 0, b.w, b.h, dark, 0.78);
  panel(b, x0 + 16, y0 + 10, 480, 268);
  text(b, 'Настройки мира', center, y0 + 21, amber, 0.5, 2);
  const difficulty=button(b,app,'difficulty',x0+31,y0+18,108,19);
  text(b,'Сложность',x0+85,y0+24,difficulty,.5);
  for (const [i, [size, dimensions]] of Object.entries(SIZES).entries()) {
    const x = x0 + 31 + i * 152, y = y0 + 41;
    const co = button(b, app, 'size-' + size, x, y, 146, 22, 'plain');
    panel(b, x, y, 146, 22, app.worldSize === size || co === amber);
    text(b, sizeNames[size], x + 73, y + 3, app.worldSize === size ? amber : co, 0.5);
    text(b, dimensions.join(' x ') + ' блоков', x + 73, y + 12, cream, 0.5);
  }

  // An illustration, rather than a seed preview: generation happens on creation.
  const left = x0 + 31, top = y0 + 64;
  panel(b, left, top, 132, 132);
  b.r(left + 5, top + 5, 122, 122, '333350');
  b.oval(left + 98, top + 24, 9, 9, 'ffcf79');
  b.r(left + 12, top + 24, 28, 3, '69617e');
  b.r(left + 20, top + 21, 14, 3, '69617e');
  for (let i = 0; i < 10; i++) {
    const x = left + 6 + i * 12,
      y = top + [69, 69, 57, 57, 57, 69, 81, 81, 69, 69][i];
    b.r(x, y, 12, 127 - (y - top), '754438');
    b.r(x, y, 12, 3, 'b4cc68');
    b.r(x + 1, y + 3, 10, 4, '679557');
    for (let depth = y + 13; depth < top + 123; depth += 12) {
      b.r(x + 2, depth, 4, 2, 'a76747');
      b.r(x + 8, depth + 5, 2, 3, '513748');
    }
  }
  b.r(left + 55, top + 98, 36, 24, '302a40');
  b.r(left + 67, top + 86, 12, 12, '302a40');
  b.star(left + 81, top + 110, 3, 'a5cce0');
  b.blit(portraits[index], left + 2, top + 9);
  text(b, character.name, left + 66, y0 + 201, character.accent, 0.5);

  const x = x0 + 178;
  text(b, 'Зерно мира', x, y0 + 68, amber);
  panel(b, x, y0 + 82, 198, 27, true);
  text(b, app.seedText || 'Случайное зерно', x + 10, y0 + 92, app.seedText ? cream : tan);
  const random = button(b, app, 'seed-random', x + 204, y0 + 82, 99, 27);
  text(b, 'Случайное', x + 253, y0 + 92, random, 0.5);
  drawDifficultySummary(b,app,x,y0+115);
  if (app.worldError) {
    let line = '', y = y0 + 154;
    for (const word of app.worldError.split(' ')) {
      const next = line ? line + ' ' + word : word;
      if (width(next) > 303) {
        text(b, line, x, y, 'ffac83');
        y += 10;
        line = word;
        if (y > y0 + 164) break;
      } else line = next;
    }
    if (y <= y0 + 164) text(b, line, x, y, 'ffac83');
  } else text(b, app.hasWorld ? 'Прежний мир будет удалён' : 'Герой начнёт на безопасной площадке', x, y0 + 158, app.hasWorld ? 'ffac83' : tan);
  const create = button(b, app, 'world-create', x, y0 + 173, 303, 28);
  text(b, app.confirmWorld ? 'Подтвердить замену' : app.hasWorld ? 'Заменить мир' : 'Создать мир', x + 151, y0 + 183, app.confirmWorld ? 'ffac83' : create, 0.5);

  if (app.hasWorld) {
    const co = button(b, app, 'world-resume', x0 + 31, y0 + 214, 222, 24);
    text(b, 'Продолжить игру', x0 + 142, y0 + 223, co, 0.5);
  }
  if (app.hasValley) {
    const co = button(b, app, 'valley-resume', x0 + 259, y0 + 214, 222, 24);
    text(b, 'Старое сохранение', x0 + 370, y0 + 223, co, 0.5);
  }
  const cancel = button(b, app, 'world-cancel', center - 68, y0 + 247, 136, 21);
  text(b, 'Назад  ·  ESC', center, y0 + 254, cancel, 0.5);
}

function decorPanel(b,g,app) {
  const d=app.decor,x=floor(b.w/2),y=floor(b.h/2);
  b.shade(0,0,b.w,b.h,'150f25',.6);
  panel(b,x-140,y-73,280,146);
  text(b,itemName(d.item),x,y-60,amber,.5,2);
  const action=(id,label,top)=>{
    const color=button(b,app,id,x-84,y+top,168,19);
    text(b,label,x,y+top+6,color,.5);
  };
  if (d.item==='bed') {
    text(b,g.bed===d?'Здесь ты возродишься':'Возрождаться здесь?',x,y-18,cream,.5);
    action('decor-bed','Назначить кровать',6);
  } else if (d.item==='teleporter') {
    const destinations=g.decor.filter(t=>t!==d && t.item==='teleporter');
    const start=app.travelPage*3;
    for (const [i,t] of destinations.slice(start,start+3).entries())
      action('travel:'+g.decor.indexOf(t),'Перейти · '+t.x+' / '+t.y,-33+i*20);
    if (!destinations.length) text(b,'Поставь второй телепорт',x,y-7,tan,.5);
    if (start>0) text(b,'<',x-107,y-5,button(b,app,'travel-prev',x-120,y-12,26,20),.5);
    if (start+3<destinations.length) text(b,'>',x+107,y-5,button(b,app,'travel-next',x+94,y-12,26,20),.5);
  } else if (d.item==='sign') {
    pill(b,x-115,y-32,230,22);
    text(b,app.signDraft+'_',x,y-25,cream,.5);
    text(b,app.signDraft.length+' / 32',x,y-3,tan,.5);
    action('decor-save','Записать · Enter',17);
  } else if (d.display) {
    packItem(b,x,y-15,d.display.item);
    action('decor-take','Забрать · '+itemName(d.display.item),10);
  } else {
    const seen=new Set();
    for (const [slot,stack] of g.pack.cells.entries()) {
      if (!compatibleDisplay(d.item,stack) || seen.has(stack.item)) continue;
      action('display:'+slot,itemName(stack.item),-33+seen.size*20);
      seen.add(stack.item);
    }
    if (!seen.size) text(b,'Нет подходящих предметов',x,y-7,tan,.5);
  }
  if (app.decorHint) text(b,app.decorHint,x,y+32,'ffac83',.5);
  action('decor-cancel','Назад · Esc',45);
}

import { drawDeath } from './death-ui.js';
export function hud(b, g, cam, app, signLabelY) {
  app.hits = [];
  if (app.mode === 'talents') return talentMenu(b,app,g,panel,button);
  if (app.mode==='death') return drawDeath(b,app,panel,button);
  if (app.difficultyOpen && ['create','worlds'].includes(app.mode)) return drawDifficulty(b,app,button,panel);
  if (app.mode === 'grimoire') return drawGrimoire(b,g,app);
  if (app.mode==='blueprint') return paintBlueprint(b,g,app);
  if (app.mode==='beacon') return drawBeaconMenu(b,app,g,button,panel);
  if (app.mode==='circuit') return paintCircuit(b,g,app);
  if (app.mode==='village-trade') return paintVillageTrade(b,g,app,panel,button);
  if (app.mode === 'decor') return decorPanel(b,g,app);
  if (app.mode === 'combat') return combatMenu(b, app);
  if (app.mode === 'worlds') {
    worldPicker(b, g, app);
    return;
  }
  if (app.mode === 'create') {
    characterPicker(b, app, g.used);
    return;
  }
  if (app.movingChest) {
    text(b, 'Перестановка сундука', b.w/2, 12, 'fff2c5', 0.5, 1, 2);
    return;
  }
  if (app.mode === 'pack') {
    backpackWindow(b, g, app, button);
    return;
  }
  top(b, g, app);
  const center = floor(b.w / 2),
    h = g.h,
    target = promptFor(g);
  if (target && h.grounded && !h.action && g.respawn <= 0 && g.toastTime <= 0 &&
      app.mode === 'play') {
    const y=h.y+app.viewTop-65;
    // Keep the nearby interaction prompt clear of the inscription under the cursor.
    const overlap=signLabelY!==undefined && abs(y-signLabelY)<20;
    caption(b,target.label,h.x-cam,overlap?signLabelY+(signLabelY<48?24:-24):y,cream);
  }
  if (g.noclip) caption(b, 'Noclip', center, 42, amber);
  else if (g.win > 0) {
    caption(b, 'Маяк зажжён!  ·  Изучена Искра', center, 33, amber);
    if (g.toastTime > 0) caption(b, g.toast, center, 51, cream);
  } else if (g.fishing && app.mode==='play') {
    caption(b,fishingHint(b,g.fishing),center,42,amber);
  } else if (g.toastTime > 0) caption(b, g.toast, center, 42, amber);
  else {
    if (ready(g) && !g.lit && abs(h.x - BEACON) > 42)
      caption(b, h.x < BEACON ? 'Маяк  >' : '<  Маяк', center, 37, amber);
    else if (g.lit && !g.knowsSpark && !target) caption(b, 'Вернись к маяку за заклинанием', center, 37);
    else if (!g.lit && g.clock > 1 && g.clock < 8) caption(b, 'Зажги маяк', center, 37);
  }
  if (g.recipeNotice > 0 && g.newRecipes.size && app.mode === 'play' && !g.fishing)
    caption(b, 'Новые рецепты · ' + g.newRecipes.size, center, 66, amber);
  belt(b, g, app);
  if (app.mode !== 'play') {
    app.hits = [];
    book(b, app, g);
  }
}
