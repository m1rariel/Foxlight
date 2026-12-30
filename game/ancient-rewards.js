import { drawAncientPortrait } from './ancient-portrait.js';
import { specialDamage } from './combat-scale.js';
import { ancientItems, dawnThread, hollowStar, isAncient, yesterdayLight } from './ancient-items.js';
import { drawAncientIcon } from './ancient-weapon-art.js';
import { put } from './backpack.js';
import { LEVEL_THRESHOLDS, levelFor, PROFESSIONS } from './professions.js';
import { canOpenBeacon } from './rare-event-call.js';
import { RARITIES } from './rarity.js';
import { text } from './type.js';

const requirements = {
  [yesterdayLight]: [['combat', 9]],
  [dawnThread]: [['combat', 10], ['athletics', 10]],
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

function bossGoal(g, id) {
  const target = id===yesterdayLight ? 2 : id===dawnThread ? 5 : 0;
  if (!target) return 0;
  // Older saves can have only some entrances, or no arenas at all.
  const possible = new Set(g.bossWins);
  for (const gate of g.gates ?? []) {
    if (gate.color==='red' && g.miniSites.some(site=>site.biome===gate.biome))
      possible.add(gate.biome);
  }
  return Math.min(target, possible.size);
}

function rewardStatus(g, id, owned) {
  if (g.ancientRewards.has(id) || owned.has(id)) return 'Забрано';
  if (!g.lit || !g.knowsSpark || g.bossWins.size<bossGoal(g,id) || !requirements[id].every(([track,level]) =>
    g.professions[track].xp>=LEVEL_THRESHOLDS[level-1])) return 'Закрыто';
  return 'Доступно';
}

export function handleAncientReward(g, app, id) {
  if (app.beaconTab!=='rewards' || typeof id!=='string') return false;
  const prefix = 'reward:select:';
  if (id.startsWith(prefix)) {
    const choice = id.slice(prefix.length);
    if (Object.hasOwn(requirements,choice)) {
      app.ancientChoice=choice;
      app.inspectionTime=0;
    }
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

const descriptions = {
  [yesterdayLight]: ['Третий удар · силуэт', 'G · повтор серии'],
  [dawnThread]: ['Два попадания создают нить', 'F · мост    G · взрыв'],
  [hollowStar]: ['Заклинание оставляет след', 'F · обмен и повтор'],
};

export function drawAncientRewards(b, app, g, button) {
  const cx = Math.floor(b.w/2), top = Math.floor(b.h/2)-108;
  const left=cx-199, right=cx+120, owned=ownedRewards(g);
  const item=Object.hasOwn(requirements,app.ancientChoice)?app.ancientChoice:yesterdayLight;
  const accent=item===dawnThread?'ffbb72':item===hollowStar?'dfb4ff':'8ff1d9';
  b.r(cx-211,top,422,199,'110f1e');
  b.r(cx-209,top+2,418,195,'a37850');
  b.r(cx-208,top+3,416,193,'211c30');
  b.r(cx+33,top+4,174,191,'161424');
  for(const side of [-1,1])for(const bottom of [false,true]) {
    const x=cx+side*205,y=top+(bottom?192:6);
    b.line(x,y,x-side*14,y,'d69959');
    b.line(x,y,x,y+(bottom?-14:14),'d69959');
    b.star(x,y,2,amber);
  }
  text(b,'Древние находки',left+113,top+14,amber,.5);
  for(const side of [-1,1]){
    const x=left+113+side*58;
    b.line(x,top+17,x+side*46,top+17,'79543e');
    b.star(x,top+17,2,amber);
  }
  for(const [i,id] of ids.entries()) {
    const y=top+33+i*25, selected=id===item;
    const color=button(b,app,'reward:select:'+id,left,y,224,23,'thin');
    if(selected){
      b.r(left+1,y+1,222,21,'413249');
      b.r(left,y,2,23,accent);
      b.r(left+2,y+22,221,1,accent);
    }
    drawAncientIcon(b,id,left+15,y+11);
    for(const [j,stripe] of rainbow.entries())b.r(left+28+j,y+9,1,5,stripe);
    text(b,ancientItems[id].name,left+40,y+7,selected?accent:color);
    const status=rewardStatus(g,id,owned);
    text(b,status,left+215,y+7,status==='Доступно'?mint:muted,1);
  }

  drawAncientPortrait(b,item,right,top+68,app.inspectionTime,app.combatOptions?.particles);
  text(b,ancientItems[item].name,right,top+130,accent,.5);
  text(b,'Урон '+specialDamage[item],right,top+143,amber,.5);
  for(const [i,line] of descriptions[item].entries())
    text(b,line,right,top+162+i*13,cream,.5);

  const goal=bossGoal(g,item);
  function progress(row,label,value,max) {
    const y=top+112+row*15;
    text(b,label,left+3,y,value>=max?mint:cream);
    b.r(left+3,y+9,217,2,'43364d');
    b.r(left+3,y+9,Math.floor(217*Math.min(value/max,1)),2,value>=max?mint:amber);
  }
  if(goal)progress(0,'Разные боссы · '+Math.min(g.bossWins.size,goal)+'/'+goal+' · Красные порталы',g.bossWins.size,goal);
  else text(b,'Маяк зажжён · Искра изучена',left+3,top+112,mint);
  for(const [i,[track,level]] of requirements[item].entries()) {
    const xp=g.professions[track].xp,needed=LEVEL_THRESHOLDS[level-1];
    progress(i+1,PROFESSIONS[track].name+' · ур. '+levelFor(xp)+'/'+level+' · '+xp+'/'+needed+' XP',xp,needed);
  }
  const status=rewardStatus(g,item,owned);
  if(status==='Доступно' && g.pack.cells.includes(null)) {
    const color=button(b,app,'reward:take',cx-90,top+157,112,23);
    text(b,'Забрать',cx-34,top+165,color,.5);
  } else {
    const label=status==='Забрано'?'Находка уже получена':status==='Доступно'?'Рюкзак полон · находка ждёт':'Условия ещё не выполнены';
    text(b,label,left+112,top+168,status==='Забрано'?mint:muted,.5);
  }
}
