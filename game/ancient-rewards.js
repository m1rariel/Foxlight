import { ancientItems, dawnThread, hollowStar, isAncient, yesterdayLight } from './ancient-items.js';
import { drawAncientIcon } from './ancient-weapon-art.js';
import { put } from './backpack.js';
import { LEVEL_THRESHOLDS, levelFor, PROFESSIONS } from './professions.js';
import { canOpenBeacon } from './rare-event-call.js';
import { RARITIES } from './rarity.js';
import { text } from './type.js';

const requirements = {
  [yesterdayLight]: [['combat', 5]],
  [dawnThread]: [['combat', 7], ['athletics', 5]],
  [hollowStar]: [['magic', 5]],
};
const ids = Object.keys(requirements);
const rainbow = ['ff6575', 'ffad59', 'ffdb8d', '78df89', '70b8ff', 'c788ff'];
const cream = 'fff1c8', mint = 'a4e6cc', amber = 'ffcb62', muted = 'c5a5a0';

function ownedRewards(g) {
  const owned = new Set();
  const note = cell => { if (isAncient(cell)) owned.add(cell.item); };
  g.pack.cells.forEach(note);
  for (const chest of g.chests) chest.slots.forEach(note);
  for (const decor of g.decor) note(decor.display);
  return owned;
}

export function restoreAncientRewards(g, saved) {
  const claimed = ownedRewards(g);
  if (Array.isArray(saved)) for (const id of ids) {
    if (saved.includes(id)) claimed.add(id);
  }
  g.ancientRewards = claimed;
}

export function ancientRewardsDelta(g) {
  const claimed = ids.filter(id => g.ancientRewards.has(id));
  return claimed.length ? {ancientRewards:claimed} : {};
}

function rewardStatus(g, id, owned) {
  if (g.ancientRewards.has(id) || owned.has(id)) return 'Забрано';
  if (!g.lit || !g.knowsSpark || !requirements[id].every(([track,level]) =>
    g.professions[track].xp>=LEVEL_THRESHOLDS[level-1])) return 'Закрыто';
  return 'Доступно';
}

export function handleAncientReward(g, app, id) {
  if (app.beaconTab!=='rewards' || typeof id!=='string') return false;
  const prefix = 'reward:select:';
  if (id.startsWith(prefix)) {
    const choice = id.slice(prefix.length);
    if (Object.hasOwn(requirements,choice)) app.ancientChoice=choice;
    return false;
  }
  const item = app.ancientChoice;
  if (id!=='reward:take' || !Object.hasOwn(requirements,item) || !canOpenBeacon(g) ||
      rewardStatus(g,item,ownedRewards(g))!=='Доступно') return false;

  const pack = put(g.pack,g.pack.cells.indexOf(null),{
    item, count:1, instanceId:'ancient:'+item, rarity:6, flags:RARITIES[6].flags,
  });
  if (pack===g.pack) return false;
  g.pack = pack;
  g.ancientRewards.add(item);
  return true;
}

export function drawAncientRewards(b, app, g, button) {
  const cx = Math.floor(b.w/2), top = Math.floor(b.h/2)-88;
  const left = cx-180, owned = ownedRewards(g);
  b.r(left-9,top-8,378,183,'8a533c');
  b.r(left-8,top-7,376,181,'291e35');
  text(b,'Древние находки',cx,top,amber,.5);
  for (const [i,id] of ids.entries()) {
    const y = top+16+i*24;
    const color = button(b,app,'reward:select:'+id,left,y,360,21,'thin');
    drawAncientIcon(b,id,left+16,y+10);
    for (const [j,stripe] of rainbow.entries()) b.r(left+27+j,y+8,1,5,stripe);
    text(b,ancientItems[id].name,left+42,y+6,color);
    const status = rewardStatus(g,id,owned);
    text(b,status,left+345,y+6,status==='Доступно'?mint:muted,1);
    if (app.ancientChoice===id) b.r(left+5,y+19,350,1,amber);
  }

  const item = app.ancientChoice;
  if (!Object.hasOwn(requirements,item)) {
    text(b,'Выбери находку, чтобы увидеть условия',cx,top+102,cream,.5);
    return;
  }
  text(b,g.lit?'Маяк зажжён':'Зажги маяк',left+4,top+93,g.lit?mint:muted);
  text(b,g.knowsSpark?'Искра изучена':'Изучи Искру',cx+4,top+93,g.knowsSpark?mint:muted);
  for (const [i,[track,level]] of requirements[item].entries()) {
    const xp = g.professions[track].xp, needed = LEVEL_THRESHOLDS[level-1];
    const progress = PROFESSIONS[track].name+' · ур. '+levelFor(xp)+'/'+level+' · '+xp+'/'+needed+' XP';
    text(b,progress,left+4,top+108+i*14,xp>=needed?mint:cream);
  }
  const status = rewardStatus(g,item,owned);
  if (status==='Забрано') {
    text(b,'Находка уже получена',cx,top+148,mint,.5);
  } else if (status==='Доступно') {
    if (!g.pack.cells.includes(null)) {
      text(b,'Рюкзак полон · находка ждёт',cx,top+148,amber,.5);
    } else {
      const color = button(b,app,'reward:take',cx-56,top+140,112,23);
      text(b,'Забрать',cx,top+148,color,.5);
    }
  }
}
