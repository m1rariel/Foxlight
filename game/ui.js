import { drawDialogue } from './dialogue-art.js';
import { waitingPrizes } from './victory-loot.js';
import { waitingTreasures } from './treasure.js';
import { waitingCatches } from './angler-loot.js';
import { huntBook } from './hunt-book.js';
import { remainingSeconds } from './countdown.js';
import { journeyMenu } from './journey-menu.js';
import { guideCard } from './guide-pages.js';
import { drawGuide, drawGuideHud } from './guide-ui.js';
import { kindForSeed } from './seeds.js';
import { drawDeath } from './death-ui.js';
import { drawBeaconMenu } from './rare-event-beacon.js';
import { talentMenu } from './talent-menu.js';
import { level, points, xp } from './level.js';
import { effectLabels } from './consumables.js';
import { paintBlueprint } from './blueprint-art.js';
import { paintVillageTrade } from './village-trade-art.js';
import { paintCircuit } from './circuit.js';
import { drawDifficulty, drawDifficultySummary } from './difficulty-ui.js';
import { drawGrimoire } from './grimoire.js';
import { calendar } from './calendar.js';
import { drawConditions } from './condition-art.js';
import { combatRows } from './combat-options.js';
import { W, H, round, abs, floor, cos, sin, max, limit, mix, surface, panelBackdrop } from './art.js';
import { width, text } from './type.js';
import { BEACON } from './valley.js';
import { drawHero, equipment } from './hero.js';
import { time, promptFor, ready } from './world.js';
import { keeperNote } from './story.js';
import { drawFinaleQuest } from './finale-art.js';
import { drawFishingChoice, fishingHint, fishingLayout, fishingRequirements } from './fishing-art.js';
import { hasSelectedRod } from './fishing.js';
import { BEACON_ITEMS, ITEMS, itemCount } from './catalog.js';
import { dashCost, heartHP, maxVitals, staminaLimit, manaLimit } from './vitals.js';
import { practiceRate, PROFESSIONS, LEVEL_THRESHOLDS, MAX_LEVEL, levelFor } from './professions.js';
import { characterFor, characters } from './characters.js';
import { names as biomeNames, landscapeAt } from './biomes.js';
import { SIZES } from './generator.js';
import { QUICK_SLOTS } from './backpack.js';
import { activeTool, toolHint } from './series-tools.js';
import { hasLayers } from './placement.js';
import { colors, textures } from './decor.js';
import { compatibleDisplay, isDisplayItemWorn } from './display.js';
import { fangDescription, isFang } from './fang.js';
import { drawFinish } from './decor-art.js';
import { heldMaterial, itemName, quickItem, stockCount } from './inventory.js';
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
  // The bevel has one outer row and, for deeper cuts, a one-pixel inset.
  b.r(x + d, y, w - d * 2, 1, co);
  b.r(x + d, y + h - 1, w - d * 2, 1, co);
  if (d > 1) {
    b.r(x + 1, y + 1, w - 2, d - 1, co);
    b.r(x + 1, y + h - d, w - 2, d - 1, co);
  }
  b.r(x, y + d, w, h - 2 * d, co);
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
  if (capacity>10) {
    // All six jewellery slots can increase a reserve at once. Keep the
    // exact numbers above a fixed-width gauge even with two-digit totals.
    text(b,Math.ceil(value)+'/'+capacity,x+98,y,color,.5);
    const line=b.textY?.[y+8]??y+8;
    b.r(x+75,line,46,1,'64485a');
    b.r(x+75,line,round(46*value/capacity),1,color);
    return;
  }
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
function buttonHit(app, id, x, y, w, h) {
  const hit = { id, x, y, w, h };
  app.hits.push(hit);
  return app.focus === id || includes(hit, app.px, app.py);
}
function button(b, app, id, x, y, w, h, style = 'box') {
  const hover = buttonHit(app, id, x, y, w, h);
  if (style === 'box') panel(b, x, y, w, h, hover);
  if (style === 'thin') pill(b, x, y, w, h);
  return hover ? amber : cream;
}
function caption(b, str, x, y, col = cream, avoid) {
  let w = width(str) + 15;
  x = round(limit(x, w / 2 + 3, b.w - w / 2 - 3));
  // Both positions are now in HUD pixels, including the edge clamp above.
  if (avoid && abs(y-avoid.y)<20 && abs(x-avoid.x)<(w+avoid.w)/2+4)
    y=avoid.y+(avoid.y<48?24:-24);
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
export function saveWarning(app) {
  if(app.saveConflict)return 'Конфликт сохранения';
  return app.managed && app.persistence===false ? 'Сбой записи · повторяем' : app.preferenceWarning || '';
}

function top(b, g, app, pointer) {
  const edge = b.w - W,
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
    caption(b,'Альфа '+companion.level+' · '+(remaining?'Стая '+remainingSeconds(remaining)+' с':cooldown?'R '+remainingSeconds(cooldown)+' с':'R · Стая'),edge+439,43,'acd8fc');
    b.r(edge+396,61,86,4,'432a3a');
    b.r(edge+397,62,round(84*rage.value/10),2,'ff965e');
  }
  if (!g.h.shadow && g.h.shadowCooldown>0) caption(b,'Тень '+remainingSeconds(g.h.shadowCooldown)+' с',edge+446,43,'b0abc3');
  if (g.h.shadow>0) caption(b,'Тень '+remainingSeconds(g.h.shadow)+(g.h.ambush?'  x3':''),edge+446,43,'dfbbff');
  const effects = effectLabels(g.h);
  effects.forEach((label,i)=>text(b,label,x+67+i*148,85,'8bdd83',0.5));
  // Stack large totals under their icons so the backpack stays clear of notices.
  const counts = BEACON_ITEMS.map(id => itemCount(g.bag, id));
  const stacked = counts.some(n => n >= 100);
  const a = button(b, app, 'quest', x, y + 51, 134, stacked ? 24 : 18, 'thin');
  for (const [i, id] of BEACON_ITEMS.entries()) {
    if (stacked) {
      const iconX = x + 19 + i * 32;
      packItem(b, iconX, y + 59, id);
      text(b, counts[i], iconX, y + 66, counts[i] ? cream : 'bc95a0', 0.5, 1, 0);
    } else counter(b, x + 9 + i * 32, y + 60, id, counts[i]);
  }
  if (a === amber && !effects.length) text(b, 'Задание', x + 67, y + 74, cream, 0.5, 1, 2);
  button(b, app, 'pack', 151, 59, 34, 26);
  packIcon(b, 161, 66);
  const m = time(g),
    {season,day} = calendar(g.clock),
    hour = floor(m / 60) % 24,
    pad = (n) => String(n).padStart(2, '0');
  const date = season + ' ' + day,
    extra = Math.max(0, width(date) - 45),
    clockLeft = edge + 366 - extra,
    clockCenter = edge + 414 - Math.ceil(extra / 2);
  panel(b, clockLeft, y, 76 + extra, 26);
  sun(b, clockLeft + 14, 23, hour >= 20 || hour < 6);
  text(b, date, clockCenter, 15, cream, 0.5);
  text(b, pad(hour) + ':' + pad(floor(m % 60)), clockCenter, 25, amber, 0.5);
  tinyButtons(b, app);
  const warning=app.mode==='play' && saveWarning(app);
  const region = warning || (g.map.biomeAt ? biomeNames[landscapeAt(g, g.h.x, g.h.y)] :
    g.mapSpec
      ? sizeNames[g.mapSpec.size] + ' · Зерно ' + g.mapSpec.seed
      : g.h.x < -110
      ? 'Мшистый лес'
      : g.h.x < 520
        ? 'Лисья долина'
        : g.h.x < 958
          ? 'Янтарный перевал'
          : 'Тихие мельницы');
  const w = width(region);
  const center = Math.min(floor(b.w / 2), clockLeft - 15 - Math.ceil(w / 2));
  text(b, region, center, 17, warning?'ff9980':'fff3cc', 0.5, 1, 2);
  for (let s of [-1, 1]) {
    let u = round(center + s * (w / 2 + 10));
    b.star(u, 20, 3, 'ffdd84');
    b.p(u, 20, 'fffad4');
    if (round(center + w / 2 + 31) >= clockLeft - 1) continue;
    b.line(u + 5 * s, 20, u + 18 * s, 20, 'ffca87');
    b.p(u + 21 * s, 20, cream);
  }
  if (g.h.tool===1 || heldMaterial(g)) buildingControls(b,g,app);
  else if (g.h.tool===2 && g.mapSpec?.generatorVersion>=7) {
    const hint=toolHint(activeTool(g)?.item ?? 'axe',g.mapSpec.generatorVersion);
    pill(b,11,96,width(hint)+14,18);
    text(b,hint,18,101,cream);
  }
  if (active) return drawConditions(b, g.h, x, 1, pointer, app.mode !== 'play');
}

function buildingControls(b,g,app) {
  const item=heldMaterial(g);
  if (item) {
    const label='ПКМ · '+itemName(item)+'  '+stockCount(g,item);
    pill(b,11,96,width(label)+14,20);
    text(b,label,18,102,cream);
  } else {
    pill(b,11,96,134,20);
    text(b,'Руда '+g.ore+'   Редкая '+g.rareOre,18,102,cream);
    if (g.mapSpec?.generatorVersion>=7) {
      const hint=toolHint(activeTool(g)?.item ?? 'pickaxe');
      if (hint) {
        pill(b,11,146,width(hint)+14,18);
        text(b,hint,18,151,cream);
      }
    }
  }
  if (!item || hasLayers(item)) {
    const color=button(b,app,'wallLayer',151,124,64,18);
    text(b,app.blockLayer==='back'?'Слой: фон':'Слой: блок',183,129,color,.5);
  }
  if (item==='slope') for (const [i,id] of ['slopeLeft','slopeRight'].entries()) {
    const x=11+i*68;
    const color=button(b,app,id,x,124,66,18);
    text(b,i?'Скос >':'Скос <',x+33,129,(app.slope??'slopeLeft')===id?amber:color,.5);
  }
  if (item==='paint') {
    for (const [i,texture] of textures.entries()) for (const [j,color] of colors.entries()) {
      const x=11+(i*3+j)*32;
      button(b,app,'decor:paint:'+color+':'+texture,x,145,29,22);
      drawFinish(b,x+6,148,{color,texture});
    }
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
    if (item === 'apple' || kindForSeed(item) || isPlacementMaterial(item)) {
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
  const rod=app.mode==='play' && !g.expedition && !g.noclip && hasSelectedRod(g);
  const layout=rod && fishingLayout(b,g,app,bottom);
  quickBelt(b,g,app,rod?layout.belt:bottom+243);
  if(rod)drawFishingChoice(b,g,layout.choice,(id,x,y,w,h,style)=>button(b,app,id,x,y,w,h,style));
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
    const row = y + r * 32;
    const spacing = ids.length === 4 ? 76 : 96;
    const barWidth = ids.length === 4 ? 68 : 78;
    for (const [i, id] of ids.entries()) {
      const x = center + (i - (ids.length - 1) / 2) * spacing;
      const xp = g.professions[id].xp;
      const level = levelFor(xp);
      const start = LEVEL_THRESHOLDS[level - 1];
      const progress = level === MAX_LEVEL ? 1 : (xp - start) / (LEVEL_THRESHOLDS[level] - start);
      text(b, PROFESSIONS[id].name + ' ' + level, x, row, cream, 0.5);
      b.r(x - barWidth / 2, row + 9, barWidth, 3, '694450');
      b.r(x - barWidth / 2, row + 9, round(barWidth * progress), 3, amber);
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
    const journalColor=button(b,app,'resident-book',center-149,y0+30,56,19,'thin');
    text(b,'J Жители',center-121,y0+36,journalColor,.5);
    if(g.journey) {
      const color=button(b,app,'journey',center+83,y0+30,66,19,'thin');
      text(b,'T Время',center+116,y0+36,color,.5);
    }
    text(b, 'Уровень '+level(g)+'  ·  Очки талантов '+points(g), center-5, y0 + 34, amber, 0.5);
    text(b, level(g)===30 ? 'Максимальный уровень' : 'Опыт '+xp(g)%100+' / 100', center, y0 + 47, cream, 0.5);
  } else text(b, app.worldLabel || 'Лисий огонь', center, y0 + 40, amber, 0.5, 2);
  b.r(x0 + 116, y0 + 62, 281, 1, '93604d');
  if (app.mode === 'quest') {
    if (app.skillsOpen) {
      text(b,'Профессии',center,y0+74,amber,.5);
      practice(b,g,center,y0+96);
      text(b,'Рыбалка · '+fishingRequirements,center,y0+186,cream,.5);
      const bonuses=[];
      if(levelFor(g.professions.mining.xp)>=5)bonuses.push('Руда +25%');
      if(practiceRate(g.professions,'woodcutting')>1)bonuses.push('Рубка +25%');
      if(practiceRate(g.professions,'farming')>1)bonuses.push('Рост +20%');
      if(practiceRate(g.professions,'athletics')>1)bonuses.push('Бег +10%');
      if(bonuses.length)text(b,bonuses.join(' · '),center,y0+201,amber,.5);
    } else if (!drawFinaleQuest(b,g,center,y0+(g.knowsSpark?66:65))) {
      if (g.keeperNoteRead) {
        text(b,g.lit?'Маяк зажжён · Записка смотрителя':'Записка смотрителя',center,y0+66,amber,.5);
        keeperNote.forEach((line,i)=>text(b,line,center,y0+76+i*10,cream,.5));
      } else {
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
      }
      const instr = {
        crop: practiceRate(g.professions,'farming')>1 ? 'Посади семя у дома. Собери через 7,5 с' : 'Посади семя у дома. Собери через 9 с',
        stone: 'Разбей руду с голубыми кристаллами',
        wood: 'Сруби дерево у тропы',
        spark: 'Источник · Искристый слизень',
      };
      const wideCounts = BEACON_ITEMS.some(id => itemCount(g.bag, id) >= 1000);
      const labelX = x0 + (wideCounts ? 161 : 154);
      for (const [i, id] of BEACON_ITEMS.entries()) {
        const y = y0 + 105 + i * 24;
        counter(b, x0 + (wideCounts ? 119 : 126), y, id, itemCount(g.bag, id));
        text(b, ITEMS[id].name, labelX, y - 8, amber);
        text(b, instr[id], labelX, y + 3, cream);
      }
      const hint=g.keeperNoteRead
        ? g.knowsSpark?'K · Искра · 1 мана':g.lit?'E у маяка · изучить заклинание':'E у маяка · по 1 единице каждого ресурса'
        : g.knowsSpark?'Расход 1 ед. маны  ·  +1 каждые 5 с':'E   Действие рядом с целью';
      text(b,hint,center,y0+194,'90e8d2',.5);
    } else if (!g.knowsSpark) {
      text(b,'E у маяка · изучить заклинание Искра',center,y0+198,amber,.5);
    }
    const toggle=button(b,app,'skills',center-75,y0+215,150,21,'thin');
    text(b,app.skillsOpen?'TAB · К заданию':'TAB · Профессии',center,y0+222,toggle,.5);
  } else {
    const tab=app.helpTab ?? 0;
    ['Основы','Сражение','Мир и герой'].forEach((label,i)=>{
      const x=center-141+i*95;
      const color=button(b,app,'help:'+i,x,y0+66,91,19,'thin');
      if (tab===i) b.r(x+8,y0+83,75,1,amber);
      text(b,label,x+45,y0+72,tab===i?amber:color,.5);
    });
    const lines = tab===0 ? [
      ['A D  /  < >', 'Идти влево и вправо'],
      ['SPACE  /  W', 'Прыгнуть. Сойти с мостка  S'],
      ['J  /  ЛКМ', 'Применить предмет. Можно удерживать'],
      ['E', 'Собирать, сажать, добывать, лечиться'],
      ['1 - 9 / 0', 'Выбрать предмет на панели'],
      ['B / TAB', 'Рюкзак · ЛКМ и цифра для пояса'],
      ['Q / G', 'Задание · затем G для путеводителя'],
    ] : tab===1 ? [
      ['X / G', 'Меч / заряд оружия 0,7 с (2 ед.)'],
      ['SHIFT', 'Блок 2 ед. / парир. 0,18 с'+(g.knowsSpark?' / +K Искра':'')],
      ['ALT / C', 'Тихий шаг сзади / рывок за ' + dashCost + ' ед.'],
      ...(stockCount(g,'bow') ? [['Z Z V / G','Две стрелы и яд / дальний выстрел']] : []),
      ...(g.knowsSpark ? [[g.grimoire?'K / L':'K',g.grimoire?'Искра / гримуар'+(g.knowsIce?'  ·  I копьё':''):'Искра · Ищи гримуар в руинах']] : []),
      ['S + X / F', 'Удар вниз / добивание до 20%'],
      ['F', 'Ур. 5 · 1 с на контратаку'],
    ] : [
      ...(g.h.species==='raccoon' ? [['R','Карманное измерение · личный сундук']] : []),
      ...(g.h.species==='cat' ? [['R',`Тень ${g.h.choices?.[20]==='a'?5:4} с / 12 с  ·  Отскок от стены`]] : []),
      ...(g.wolves ? [['R','Зов стаи 8 с · перезарядка 20 с']] : []),
      ...(g.h.species==='rabbit' ? [['R','Подкоп  ·  S при посадке для удара']] : []),
      ['M / ESC', 'Звук / пауза'],
      ['- / =', 'Чертёж / проводка'],
      ['Q / TAB', 'Задание · затем TAB для профессий'],
      ['Q / J', 'Задание · затем J для журнала жителей'],
      ...(g.journey ? [['Q / T','Задание · затем T для времени мира']] : []),
    ];
    lines.forEach(([a, d], i) => {
      text(b, a, x0 + 116, y0 + 93 + i * 13, amber);
      text(b, d, x0 + 180, y0 + 93 + i * 13, cream);
    });
    if (tab===2) text(b, g.mapSpec ? mapDescription(g.mapSpec) : 'Дом и костры восстанавливают запасы', center, y0 + 184, cream, 0.5);
    if (tab===2) text(
      b,
      g.guest ? 'Личный герой · '+characterFor(g.h.species).name : app.managed ? 'Герой закреплён за этим миром' : g.mapSpec ? 'Заново  ·  Текущая карта с тем же зерном' : g.lit ? 'Маяк зажжён. Исследуй долину!' : 'Цель  ·  Зажги маяк за лесом справа',
      center,
      y0 + 195,
      '93edd3',
      0.5,
    );
    text(
      b,
      g.guest ? 'Персонаж сохраняется в мире хоста' : app.saveConflict ? 'Файл мира изменён · запись остановлена' :
      app.persistence ? app.preferenceWarning || 'Прогресс сохраняется на этом Mac' : app.managed ? 'Сбой записи · повторите выход в меню' : 'Игра без сохранения',
      center,
      y0 + 206,
      saveWarning(app)?'ff9980':tan,
      0.5,
    );
  }
  const opts = app.mode === 'quest'
    ? [['resume', 'К игре'], ['talents', 'Таланты'], ['help', 'Управление'], ['guide:open','G · Гид']]
    : g.guest ? [['resume','К игре'],['quest','Задание']]
    : [['resume', 'К игре'], ['quest', 'Задание'], app.managed ? ['settings','Настройки'] : ['new', 'Заново']];
  const widths=opts.length===4 ? [78,82,71,55] : opts.length===3 ? [91,91,91] : [134,134];
  let x=center-Math.ceil((widths.reduce((a,b)=>a+b)+5*(opts.length-1))/2);
  const buttonsY = y0 + (app.mode === 'quest' ? 262 : 217);
  for (let i = 0; i < opts.length; i++) {
    const [id, label] = opts[i], w=widths[i];
    const co = button(b, app, id, x, buttonsY, w, 28);
    text(b, label, x + w / 2, buttonsY + 10, id === 'resume' ? 'a5f5bf' : co, 0.5);
    x+=w+5;
  }
  if (app.mode !== 'quest') {
    if (app.slotMark) text(b, 'Слот ' + app.slotMark, center, y0 + 249, tan, 0.5);
    const co = g.guest ? tan : button(b, app, 'worlds', center - 46, y0 + 266, 92, 20);
    text(b, g.guest?'F8 · выйти':app.managed?'В меню':'Мир', center, y0 + 273, co, 0.5);
    const hunt = button(b, app, 'hunt', center - 143, y0 + 266, 92, 20);
    const pending=waitingPrizes(g).length+waitingTreasures(g).length+waitingCatches(g).length;
    text(b, 'Добыча  L'+(pending?' · '+pending:''), center - 97, y0 + 273, pending?'a4e6cc':hunt, 0.5);
    const combat = button(b, app, 'combat', center + 51, y0 + 266, 92, 20);
    text(b, 'Бой  C', center + 97, y0 + 273, combat, 0.5);
  }
}

function combatMenu(b, app, base) {
  const cx = floor(b.w / 2), top = floor((b.h - H) / 2);
  panelBackdrop(b, '150f25', 0.62, base);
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
  const error=app.saveConflict || app.combatSaveError || app.preferenceWarning;
  text(b, app.saveConflict ? 'Файл мира изменён · запись остановлена' :
    error ? 'Не удалось сохранить настройки' : 'Общие настройки для всех миров',
    cx, top + 231, error ? 'ff9680' : tan, 0.5);
  const back = button(b, app, 'combat-back', cx - 64, top + 244, 128, 21);
  text(b, 'Назад  ESC', cx, top + 251, back, 0.5);
}

const portraits = characters.map(({ id }) => surface(80, 52, (b) => {
  b.oval(39, 49, 18, 2, dark);
  drawHero(b, { species: id, grounded: true, face: 1, stride: 0, vx: 0, tool: 0 }, 39, 48, 0);
  b.freezeLayer();
}));
const abilityTypes = ['Пассивное свойство', 'Активная способность', 'Особый талант'];

function characterPicker(b, app, canCancel, base) {
  const center = floor(b.w / 2),
    x0 = center - W / 2,
    y0 = floor((b.h - H) / 2),
    selected = characters[app.selectedCharacter];
  panelBackdrop(b, dark, 0.7, base);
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
    let y = y0 + 137 + i * 23;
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
  text(b, app.mode==='abilities'?'Готово  ·  ENTER':'Начать  ·  ENTER', x + 76, y0 + 258, confirm, 0.5);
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
    const half=Math.max(84,Math.ceil(width(label)/2)+6);
    const color=button(b,app,id,x-half,y+top,half*2,19);
    text(b,label,x,y+top+6,color,.5);
    return color===amber;
  };
  const page=entries=>{
    const start=(app.decorPage??0)*3;
    const side=d.item==='mannequin'?120:107;
    if (start>0) text(b,'<',x-side,y-5,button(b,app,'decor-prev',x-side-13,y-12,26,20),.5);
    if (start+3<entries.length) text(b,'>',x+side,y-5,button(b,app,'decor-next',x+side-13,y-12,26,20),.5);
    return entries.slice(start,start+3);
  };
  if (d.item==='bed') {
    text(b,g.bed===d?'Здесь ты возродишься':'Возрождаться здесь?',x,y-18,cream,.5);
    action('decor-bed','Назначить кровать',6);
  } else if (d.item==='teleporter') {
    const destinations=g.decor.filter(t=>t!==d && t.item==='teleporter');
    for (const [i,t] of page(destinations).entries())
      action('travel:'+g.decor.indexOf(t),'Перейти · '+t.x+' / '+t.y,-33+i*20);
    if (!destinations.length) text(b,'Поставь второй телепорт',x,y-7,tan,.5);
  } else if (d.item==='sign') {
    pill(b,x-115,y-32,230,22);
    text(b,app.signDraft+'_',x,y-25,cream,.5);
    text(b,app.signDraft.length+' / 32',x,y-3,tan,.5);
    action('decor-save','Записать · Enter',17);
  } else if (d.display) {
    packItem(b,x,y-15,d.display.item);
    const fang=isFang(d.display) && fangDescription(d.display);
    if (fang) text(b,fang[1],x,y-1,tan,.5);
    action('decor-take','Забрать · '+itemName(d.display.item)+(fang?' · '+fang[0]:''),10);
  } else {
    const choices=[...g.pack.cells.entries()].filter(([,stack])=>compatibleDisplay(d.item,stack));
    for (const [i,[slot,stack]] of page(choices).entries()) {
      const fang=isFang(stack) && fangDescription(stack);
      const numbered=fang || choices.some(([,other])=>other!==stack && other.item===stack.item);
      const prefix=numbered?'Яч. '+(slot+1)+' · ':'';
      const label=fang?'Клинок · '+fang[0]+(isDisplayItemWorn(g,stack)?' · в руке':''):itemName(stack.item);
      if (action('display:'+slot,prefix+label,-33+i*20) && fang && !app.decorHint)
        text(b,fang[1],x,y+32,tan,.5);
    }
    if (!choices.length) text(b,'Нет подходящих предметов',x,y-7,tan,.5);
  }
  if (app.decorHint) text(b,app.decorHint,x,y+32,'ffac83',.5);
  action('decor-cancel','Назад · Esc',45);
}

export function hud(b, g, cam, app, hoverLabel) {
  app.hits = [];
  if (app.mode==='dialogue' || app.mode==='resident-book') return drawDialogue(b,g,app,buttonHit);
  if (app.mode==='guide') return drawGuide(b,g,app,panel,button);
  if (app.mode==='death') return drawDeath(b,app,panel,button);
  if (app.mode==='beacon') return drawBeaconMenu(b,app,g,button,panel);
  if (app.mode==='journey' && g.journey) return journeyMenu(b,app,g,panel,button);
  if (app.mode === 'talents') return talentMenu(b,app,g,panel,button);
  if (app.mode === 'hunt') return huntBook(b,app,panel,button,g);
  if (app.mode === 'combat') return combatMenu(b, app);
  if (app.mode==='blueprint') return paintBlueprint(b,g,app);
  if (app.mode==='village-trade') return paintVillageTrade(b,g,app,panel,button);
  if (app.mode==='circuit') return paintCircuit(b,g,app);
  if (app.difficultyOpen && ['create','worlds'].includes(app.mode)) return drawDifficulty(b,app,button,panel);
  if (app.mode === 'grimoire') return drawGrimoire(b,g,app);
  if (app.mode === 'decor') return decorPanel(b,g,app);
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
  // The book covers the controls. Condition icons still have read-only hints.
  if (app.mode!=='play') {
    const hint=g.h.conditions && drawConditions(b,g.h,11,1,app,true);
    book(b,app,g);
    hint?.();
    return;
  }
  const conditionHint = top(b, g, app, app);
  const guide=g.guide;
  const guided=guide && guide.mode!=='off' && !guide.quiet && !guide.collapsed &&
    !g.expedition && !g.fishing && g.respawn<=0;
  const center = floor(b.w / 2), h = g.h;
  const showPrompt = app.mode === 'play' && h.grounded && !h.action && g.respawn <= 0;
  // Old saves can also use the target to suppress the reminder at the beacon.
  const target = g.toastTime <= 0 && (showPrompt || (g.lit && !g.knowsSpark)) ? promptFor(g) : null;
  if (showPrompt && target) {
    const y=h.y+app.viewTop-65;
    caption(b,target.label,h.x-cam,y,target.hint?'ff9980':cream,hoverLabel);
  }
  let guideTop=80;
  function notice(y,color) {
    const lines=g.toast.split('\n');
    const w=Math.max(...lines.map(line=>width(line)))+16;
    const ability=g.wolves || h.shadow>0 || h.shadowCooldown>0;
    if (lines.length===1 && w<=b.w-296) return caption(b,g.toast,center,y,color);
    // Reserve the hero's status, backpack and active effects before stacking the journal.
    const x=Math.min(b.w-w-4,Math.max(190,center-Math.floor(w/2)));
    if (ability && x+w>b.w-150) y=Math.max(y,69);
    if (x<190 || (effectLabels(h).length>1 && y+lines.length*13+5>=84)) y=Math.max(y,97);
    const height=lines.length*13+5;
    pill(b,x,y,w,height);
    lines.forEach((line,i)=>text(b,line,x+w/2,y+5+i*13,color,.5));
    guideTop=Math.max(guideTop,y+height+4);
  }
  if (g.noclip) caption(b, 'Noclip', center, 42, amber);
  else if (g.win > 0) {
    caption(b, 'Маяк зажжён!  ·  Изучена Искра', center, 33, amber);
    if (g.finale && g.toastTime<=0) caption(b,'Q · Три руны маяка',center,51,cream);
    if (g.toastTime > 0) notice(51,cream);
  } else if (g.fishing && app.mode==='play') {
    caption(b,fishingHint(b,g.fishing),center,42,amber);
  } else if (g.toastTime > 0) {
    if (!guided || g.toast!==guideCard(g).goal)
      notice(42,amber);
  }
  else {
    if (ready(g) && !g.lit && abs(h.x - BEACON) > 42)
      caption(b, h.x < BEACON ? 'Маяк  >' : '<  Маяк', center, 37, amber);
    else if (g.lit && !g.knowsSpark && !target) caption(b, 'Вернись к маяку за заклинанием', center, 37);
    else if (!guided && !g.lit && g.clock > 1 && g.clock < 8) caption(b, 'Зажги маяк', center, 37);
  }
  if (g.recipeNotice > 0 && g.newRecipes.size && !g.fishing) {
    if (g.noclip || g.win>0 || g.toastTime>0 || (guided && guide.hints.length))
      b.star(190,65,3,amber);
    else caption(b, 'Новые рецепты · ' + g.newRecipes.size, center, 66, amber);
  }
  belt(b, g, app);
  if(!g.expedition && !g.fishing)drawGuideHud(b,g,cam,app,panel,button,guideTop);
  conditionHint?.();
}

export function titlePanel(b,app) {
  app.hits=[];
  if(app.mode==='difficulty') drawDifficulty(b,app,button,panel,dark);
  else if(app.mode==='abilities') characterPicker(b,app,false,dark);
  else combatMenu(b,app,dark);
}
