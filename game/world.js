import { combatNumber, heroNumber } from './combat-numbers.js';
import { mobBarOffset, mobImpact, parryImpact } from './combat-feedback.js';
import { eliteIncoming, eliteDamage, eliteSize, eliteTempo, eliteSpeed, eliteDodge } from './elite.js';
import { swordDamage, mimicDrop, savedTreasure, enemyCoins, victoryHeal, jumpVelocity, gloveRate } from './mimic-loot.js';
import { lostHound } from './desert-hound.js';
import { tickBalls } from './desert-ball.js';
import { parrySword } from './fungal-mantis.js';
import { snailDamage, tickTrail } from './fungal-canopy.js';
import { tickSpores, lastBurst, sporeRate, updateSporeBoost } from './spores.js';
import { armorDamage } from './jungle-armor.js';
import { tickShots } from './jungle-shots.js';
import { defend, updateGuard } from './defense.js';
import { swing, canCancelSwing, chargeWeapon } from './sword.js';
import { applyCondition, copyConditions, movementRate, attackRate, incomingDamage, tickConditions } from './conditions.js';
import { forestDamage } from './valley-forest.js';
import { startEncounters, saveEncounters, tickEncounters, recordDefeat } from './encounters.js';
import { strikePoise, tickPoise, vulnerable, tickStun, stunHero } from './poise.js';
import { mobStats, tickMob } from './mob-ai.js';
import { beginGrab, tickGrab, jumpGrab, hitGrab, releaseGrab } from './mob-grab.js';
import { coordinatePack, separatePack } from './mob-pack.js';
import { runSpeed, strideLength, shellDamage } from './mob-tactics.js';
import { healMobOutOfCombat, mobLineOfSight, mobProtected, updateMobPerception } from './mob-perception.js';
import { checkProgress, dropAhead } from './mob-navigation.js';
import { hop, takeoff, flight, planHop } from './slime-motion.js';
import { isStationKit } from './workshop.js';
import { workshopSites, workshopDelta, useWorkshopSite } from './workshop-sites.js';
import { chestDelta, restoreChests } from './chests.js';
import { landmarks } from './landmarks.js';
import { learnRecipe, restoreRecipes, recipeDelta } from './recipe-discovery.js';
import { restoreGear } from './gear.js';
import { MAX_STACK, MAX_SLOTS } from './backpack.js';
import { itemName, stockRoom, canAddStock, addStock, removeStock, readableInventory, restoreInventory, inventoryDelta, resetSelection } from './inventory.js';
import { extraTrees } from './trees.js';
import { remainingLives, attackPower, burrow, quake } from './abilities.js';
import { generateMap } from './generator.js';
import { createGrid, restore as restoreGrid, serialize as serializeGrid, CELL } from './grid.js';
import { valleyMap, horizontal, vertical, settleHero, solid, editBlock, blocked } from './terrain.js';
import { W, H, abs, min, max, sign, limit, mod, random, round, sin, cos, TAU } from './art.js';
import { SPAWN, BEACON, ground } from './valley.js';
import { BEACON_ITEMS, ITEMS, itemCount } from './catalog.js';
import { dashTime, dashProtected, recoverStamina, dashCost, heartHP, healthLimit, loadAbilityReserves, maxVitals, recoverMana, restoreVitals, savedHealth, spend } from './vitals.js';
import { characterFor } from './characters.js';
import {
  createProfessions,
  noteHarvest,
  noteMining,
  noteMovement,
  noteWoodcut,
  restore as restoreProfessions,
  serialize as serializeProfessions,
} from './professions.js';

export const labels = ['Меч', 'Кирка', 'Топор', 'Семена', 'Яблоко'];
export const materials = BEACON_ITEMS.map((id) => ITEMS[id].name);
const v1ResourceSlots = 4;
const maxResourceCount = MAX_STACK * MAX_SLOTS;
export const beds = [179, 201, 223];
export const ledges = [
  [-520, -443, 145],
  [-386, -325, 111],
  [539, 603, 165],
  [660, 701, 131],
  [987, 1057, 148],
  [1090, 1154, 109],
  [1380, 1460, 158],
];
export const STEP = 1 / 120;
export const actionTime = [0.455, 0.55, 0.55, 0.46, 0.46];
const contact = [0.18, 0.26, 0.26, 0.15, 0.15];
const dashSpeed = 4*CELL/dashTime;
export const sparkSpeed = 300;
export const awakeningDuration = 5;
const sparkLife = 0.8;
const sparkCost = 1;
const names = {
  tree: 'Рубить',
  ore: 'Добывать',
  home: 'Отдохнуть',
  fire: 'Согреться',
  beacon: 'Зажечь маяк',
  learnSpark: 'Изучить Искру',
  studyFire: 'Изучить огонь маяка',
  blueprint: 'Открыть тайник',
  carpenter: 'Поговорить с плотником',
  plant: 'Посадить',
  pick: 'Собрать',
  growing: 'Растёт',
};
export const growth = 9;
export const fires = [-511, 311, 1031, 1466];
function makeObjects() {
  const nodes = [];
  for (const [kind, xs] of [
    ['tree', [-553, -167, -67, 447, 677, 968, 1160, 1360, 1536]],
    ['ore', [-436, -218, -96, 390, 566, 741, 1012, 1269, 1423, 1591]],
  ]) {
    for (const x of xs)
      nodes.push({ kind, x, y: ground(x), hp: kind === 'ore' ? 2 : 3, respawn: 0, bump: 0 });
  }
  return nodes;
}
function makeSlimes() {
  return [-490, -259, 354, 607, 932, 1081, 1342, 1520].map((x, i) => ({
    x,
    home: x,
    y: ground(x),
    phase: mod(0.06 + i * 0.43, 1.8),
    knock: 0,
    hurt: 0,
    hp: 3, maxHp:3,
    dir: -1,
    respawn: 0,
    freeze: 0,
    vy: 0,
    grounded: false,
  }));
}
export { hop };
function makeHero(species) {
  return {
    species: characterFor(species).id,
    x: SPAWN,
    y: ground(SPAWN),
    face: 1,
    vx: 0,
    vy: 0,
    grounded: true,
    stride: 0,
    action: null,
    land: 0,
    hurt: 0,
    inv: 0,
    stun: 0,
    stunGuard: 0,
    conditions: null,
    tool: 0,
    shadow: 0,
    ambush: false,
    wall: 0,
    leap: null,
    highJump: false,
    coyote: 0.09,
    buffer: 0,
    knock: 0,
    queue: 0,
    dash: 0,
    guarding:false, guardHeld:false, parryTime:0, guardFlash:0, parryFlash:0,
    manaRecovery: 0,
    staminaRecovery: 0,
    ...maxVitals,
  };
}
// Preserve surface framing and reveal the next dig target in tunnels.
function cameraDepth(g, feet) {
  if (feet < 144) return max(g.map.top, feet - 144);
  const below = max(0, feet - 208);
  return min(g.map.bottom - H, below + min(below, 48));
}

export function createGame(save, species, spec) {
  const requested = save?.version === 2 ? save.mapSpec : spec;
  const generated = requested && generateMap(requested);
  if (spec && !generated) throw new RangeError('Unsupported world parameters');
  const hero = makeHero(species);
  const g = {
    h: hero,
    lives: 9,
    t: 0,
    clock: 0,
    cam: 0,
    camY: 0,
    map: generated || valleyMap,
    mapSpec: generated ? { ...requested } : null,
    grid: createGrid(),
    dirt: 0,
    ore: 0,
    rareOre: 0,
    gear: {},
    workbenchKits: 0,
    workbenches: [],
    stations: [],
    recipeNotice: 0,
    chestKits: 0,
    combatSeed: requested?.seed ?? 115,
    coins: 0,
    coinDrops: [],
    shake: 0,
    stop: 0,
    slimes: makeSlimes(),
    nodes: makeObjects().concat(extraTrees(generated || valleyMap, generated && requested)),
    crops: [-1, -1, -1],
    fruit: 2,
    bag: Array(v1ResourceSlots).fill(0),
    lit: false,
    knowsSpark: false,
    sparks: [],
    spores: [], sporeSeeds: [], bursts: [],
    balls: [],
    enemyShots: [],
    win: 0,
    toast: '',
    toastTime: 0,
    respawn: 0,
    effects: [],
    particles: [],
    texts: [],
    random: random(115),
    sounds: [],
    auto: 0,
    used: false,
    drop: 0,
    professions: createProfessions(),
    cropSeq: 0,
    cropKeys: [null, null, null],
  };
  // Never resume an unsupported grid as an empty map: autosave would
  // then erase the player's edits. A legacy valley may predate the grid.
  const readableGrid = save?.grid?.version === 1 && save.grid.chunks &&
    typeof save.grid.chunks === 'object' && !Array.isArray(save.grid.chunks);
  const legacy = save?.version === 1 && !generated && (save.grid === undefined || readableGrid);
  const sane = (x, a, b) => typeof x === 'number' && Number.isFinite(x) && x >= a && x <= b;
  if (legacy || save?.version === 2 && generated && readableGrid) {
    const hp = savedHealth(save);
    const valid = (xs, n, a, b) => Array.isArray(xs) && xs.length === n && xs.every((x) => sane(x, a, b));
    if (
      Array.isArray(save.bag) && readableInventory(save) &&
      save.bag.length >= v1ResourceSlots &&
      !save.bag.slice(0, v1ResourceSlots).includes(undefined) &&
      save.bag.every((v) => sane(v, 0, maxResourceCount)) &&
      valid(save.crops, 3, -1, growth) &&
      sane(save.x, g.map.west + 12, g.map.east - 12) &&
      hp !== null &&
      sane(save.clock, 0, 1e9) &&
      sane(save.fruit, 0, maxResourceCount)
    ) {
      g.gear = restoreGear(save.gear);
      if(Number.isInteger(save.combatSeed) && sane(save.combatSeed,0,0xffffffff)) g.combatSeed=save.combatSeed;
      if(Number.isInteger(save.coinFifths) && save.coinFifths>0 && save.coinFifths<5) g.coinFifths=save.coinFifths;
      if (Number.isInteger(save.workbenchKits) && sane(save.workbenchKits,0,maxResourceCount))
        g.workbenchKits = save.workbenchKits;
      if (Array.isArray(save.workbenches)) {
        const seen = new Set();
        for (const w of save.workbenches) {
          if (!sane(w?.x,g.map.west+CELL/2,g.map.east-CELL/2) || !sane(w.y,g.map.top+CELL,g.map.bottom) ||
              (w.x-CELL/2)%CELL || w.y%CELL) continue;
          const key = w.x + ',' + w.y;
          if (!seen.has(key)) g.workbenches.push({x:w.x,y:w.y});
          seen.add(key);
        }
      }
      if (Number.isInteger(save.chestKits) && sane(save.chestKits,0,maxResourceCount)) g.chestKits = save.chestKits;
      g.clock = save.clock;
      hero.species = characterFor(save.species).id;
      hero.hp = hp;
      hero.conditions = copyConditions(save.conditions);
      if (hero.species==='cat') g.lives=remainingLives(save.lives);
      loadAbilityReserves(hero, save);
      hero.x = save.x;
      g.grid = restoreGrid(save.grid);
      if (Number.isSafeInteger(save.coins) && save.coins >= 0) g.coins = save.coins;
      if (Array.isArray(save.coinDrops)) {
        g.coinDrops = save.coinDrops.filter(d => sane(d?.x,g.map.west,g.map.east) &&
          sane(d.y,g.map.top+8,g.map.bottom) && (d.coin !== false || d.spark === true || savedTreasure(d).treasure))
          .map(d => ({...savedDrop(d),vy:0}));
      }
      if (Number.isInteger(save.dirt) && sane(save.dirt, 0, maxResourceCount)) g.dirt = save.dirt;
      if (Number.isInteger(save.ore) && sane(save.ore, 0, maxResourceCount)) g.ore = save.ore;
      if (Number.isInteger(save.rareOre) && sane(save.rareOre, 0, maxResourceCount)) g.rareOre = save.rareOre;
      settleHero(g, save.grid ? save.y : undefined);
      g.camY = cameraDepth(g, hero.y);
      g.cam = limit(hero.x - W / 2, g.map.west, g.map.east - W);
      g.fruit = save.fruit;
      g.bag = save.bag.slice();
      g.crops = save.crops.slice();
      g.professions = restoreProfessions(save.professions);
      if (Number.isInteger(save.cropSeq) && save.cropSeq >= 0 && save.cropSeq <= 1e9) g.cropSeq = save.cropSeq;
      if (Array.isArray(save.cropKeys))
        g.cropKeys = g.cropKeys.map((key, i) => {
          const saved = save.cropKeys[i];
          return typeof saved === 'string' && saved.length > 0 && saved.length <= 64 ? saved : null;
        });
      g.lit = save.lit === true;
      g.knowsSpark = g.lit && save.knowsSpark === true;
      // Preserve the original positional timers. Extra trees use their world X
      // so changes to the order or number of trees cannot transfer a cooldown.
      const original=g.nodes.filter(n=>!n.style);
      if (valid(save.timers, original.length, 0, 90))
        original.forEach((v,i)=>{ v.respawn=save.timers[i]; });
      for (const n of g.nodes) if (n.style) {
        const remaining=save.treeTimers?.[n.x];
        if (sane(remaining,0,52)) n.respawn=remaining;
      }
      if (valid(save.slimes, g.slimes.length, 0, 90))
        g.slimes.forEach((v, i) => {
          v.respawn = save.slimes[i];
        });
      g.used = true;
    }
  }
  g.chests = restoreChests(g.map, g.used ? save?.chests : null);
  g.pack = restoreInventory(g, g.used ? save?.inventory : null);
  if (g.used && Array.isArray(save.stations)) {
    const seen = new Set([...g.workbenches, ...g.chests].map(s => s.x + ',' + s.y));
    for (const s of save.stations) {
      if (!isStationKit(s?.item) || !sane(s.x,g.map.west+CELL/2,g.map.east-CELL/2) ||
          !sane(s.y,g.map.top+CELL,g.map.bottom) || (s.x-CELL/2)%CELL || s.y%CELL) continue;
      const key = s.x + ',' + s.y;
      if (!seen.has(key)) g.stations.push({x:s.x,y:s.y,item:s.item});
      seen.add(key);
    }
  }
  restoreRecipes(g, g.used ? save : null);
  const ruin = g.map.biomeAt && landmarks(g.map,g.mapSpec.seed).ruins[0];
  g.recipeSites = {
    carpenter: {x:144,y:ground(144)},
    cache: ruin ? {x:ruin.x,y:g.map.ground(ruin.x)} : null,
  };
  g.workshopSites = workshopSites(g.map,g.mapSpec,g.used ? save?.workshopTimers : null);
  resetSelection(g);
  g.fires = fires;
  startEncounters(g, save);
  if (!g.encounters) for (const m of g.slimes) settleSlime(g, m);
  return g;
}
function savedDrop(drop) {
  const {x,y,coin,spark}=drop;
  return {x,y,...savedTreasure(drop),...(coin === false && {coin:false}),...(spark === true && {spark:true})};
}
export function snapshot(g) {
  const { h } = g;
  const inventory = inventoryDelta(g);
  return {
    ...(g.mapSpec ? { version: 2, mapSpec: { ...g.mapSpec } } : { version: 1 }),
    species: h.species,
    ...(h.species==='cat' ? {lives:g.lives} : {}),
    clock: g.clock,
    combatSeed: g.combatSeed,
    x: h.hp > 0 ? (g.noclip?.x ?? h.x) : SPAWN,
    y: h.hp > 0 ? (g.noclip?.y ?? h.y) : ground(SPAWN),
    grid: serializeGrid(g.grid),
    dirt: g.dirt,
    ...(g.workbenchKits && {workbenchKits:g.workbenchKits}),
    ...(g.workbenches.length && {workbenches:g.workbenches.map(w=>({...w}))}),
    ...chestDelta(g),
    ...recipeDelta(g),
    ...workshopDelta(g),
    ...(g.stations.length && {stations:g.stations.map(s=>({...s}))}),
    ...(g.chestKits && {chestKits:g.chestKits}),
    ...(Object.keys(g.gear).length && {gear:{...g.gear}}),
    ...(g.coinFifths && {coinFifths:g.coinFifths}),
    ...(g.coins && {coins:g.coins}),
    ...(g.coinDrops.length && {coinDrops:g.coinDrops.map(savedDrop)}),
    ...(g.rareOre ? { rareOre: g.rareOre } : {}),
    ...(g.ore ? { ore: g.ore } : {}),
    hp: h.hp || healthLimit(h),
    hpUnit: 'hp',
    ...(h.hp > 0 && h.conditions && {conditions: copyConditions(h.conditions)}),
    mana: h.hp > 0 ? h.mana : maxVitals.mana,
    staminaRecovery: h.hp > 0 ? h.staminaRecovery : 0,
    manaRecovery: h.hp > 0 ? h.manaRecovery : 0,
    stamina: h.hp > 0 ? h.stamina : maxVitals.stamina,
    lit: g.lit,
    knowsSpark: g.knowsSpark,
    bag: g.bag.slice(),
    ...(inventory && {inventory}),
    fruit: g.fruit,
    crops: g.crops.slice(),
    professions: serializeProfessions(g.professions),
    cropSeq: g.cropSeq,
    cropKeys: g.cropKeys.slice(),
    timers: g.nodes.filter(n=>!n.style).map(n=>n.respawn),
    treeTimers: Object.fromEntries(g.nodes.filter(n=>n.style && n.respawn>0).map(n=>[n.x,n.respawn])),
    ...(g.encounters ? {encounters:saveEncounters(g)} : {slimes:g.slimes.map(m=>max(0,m.respawn))}),
  };
}
export const ready = (g) =>
  BEACON_ITEMS.every((id) => {
    const count = itemCount(g.bag, id);
    return Number.isFinite(count) && count >= 1;
  });
export const time = (g) => 17 * 60 + 20 + g.clock * 5;
export const dark = (g) => {
  const m = mod(time(g), 1440);
  return m < 500 ? limit((500 - m) / 155) : limit((m - 1100) / 165);
};
export function promptFor(g, tool = -1) {
  const h = g.h;
  let best = null,
    dist = 1000;
  function candidate(type, x, y, range, entity, slot) {
    if (tool !== -1 && slot !== tool) return;
    const d = abs(x - h.x);
    if (d > range || abs(y - h.y) > 30 || dist <= d) return;
    dist = d;
    best = { type, x, y, entity, slot, label: type === 'workshop' ? entity.label : names[type] };
  }
  for (const n of g.nodes) if (n.respawn <= 0) candidate(n.kind, n.x, n.y, 39, n, n.kind === 'ore' ? 1 : 2);
  for (let i = 0; i < 3; i++) {
    const age = g.crops[i];
    candidate(age < 0 ? 'plant' : age >= growth ? 'pick' : 'growing', beds[i], ground(beds[i]), 23, i, 3);
  }
  for (const site of g.workshopSites) {
    const rock = site.item==='sand' || site.item==='crystal';
    if (site.cooldown>0 || (!rock && tool!==-1) || abs(site.y-h.y)>12 || abs(site.x-h.x)>18) continue;
    if (blocked(g,site.x,site.y,4,12)) continue;
    candidate('workshop',site.x,site.y,18,site,rock?1:3);
  }
  if (tool === -1) {
    if (!g.lit || !g.knowsSpark)
      candidate(g.lit ? 'learnSpark' : 'beacon', BEACON, ground(BEACON), 38, null, 3);
    else if (!g.knownRecipes.has('R157'))
      candidate('studyFire', BEACON, ground(BEACON), 38, null, 3);
    const { carpenter, cache } = g.recipeSites;
    if (cache && !g.knownRecipes.has('R153')) candidate('blueprint',cache.x,cache.y,24,null,3);
    candidate('carpenter',carpenter.x,carpenter.y,19,null,3);
    candidate('home', 109, ground(109), 23, null, 4);
    for (const x of fires) candidate('fire', x, ground(x), 25, null, 4);
  }
  return best;
}
export function tell(g, str, d = 1.6) {
  g.toast = str;
  g.toastTime = d;
}
function fx(g, id, x, y, dir = 1) {
  g.effects.push({ id, x, y, dir, t: 0 });
}
function sound(g, id) {
  g.sounds.push(id);
}
function chips(g, x, y, colors, n = 6, speed = 66) {
  for (let i = 0; i < n; i++) {
    const life = g.random(0.15, 0.55);
    g.particles.push({
      x,
      y,
      vx: g.random(-speed, speed),
      vy: g.random(-speed * 1.6, -14),
      life,
      time: life,
      color: colors[i % colors.length],
      r: g.random(1, 2.7),
    });
  }
}
function number(g, x, y, str, col = 'fff2a1') {
  g.texts.push({ x, y, str, col, life: 0.84 });
}
function gain(g, id, x, y) {
  if (!addStock(g, id, 1)) {
    tell(g, 'В рюкзаке нет места');
    return;
  }
  number(g, x, y - 37, '+1 ' + itemName(id));
  fx(g, 'loot', x, y + 8);
  sound(g, 'loot');
  if (ready(g) && !g.lit) tell(g, g.h.x < BEACON ? 'К маяку  >' : '<  К маяку', 3);
  return true;
}
function damageMob(g, m, y, dir, power, swingHit) {
  m.hitAt = g.t;
  const raw=power;
  power=eliteIncoming(m,power);
  power=m.id==='snail' ? snailDamage(m,power) : m.id==='crab' ? armorDamage(m,power,g.h.x) : m.id==='stump' ? forestDamage(m,power) : shellDamage(m,power);
  const armored=mobImpact(g,m,y,dir,raw,power,swingHit,g.h.x);
  m.hp = max(0,m.hp-power);
  if (m.warning && (m.id==='leech' || m.ai?.move==='grab' || m.ai?.move==='bubble' || (m.id==='puffball' && m.ai?.move==='open'))) m.hurt=.23;
  if (strikePoise(m,mobStats[m.id],swingHit?.poise) && (!m.id || m.id==='slime')) {
    // Cancel the jump without moving the physical body to its animation anchor.
    m.y-=hop(m);
    m.phase=0;
    m.jumpClip=null;
  }
  hitGrab(g,m);
  fx(g, 'hit', m.x, y + 6, dir);
  sound(g, 'hit');
  if(power>0)m.damagedAt=g.t;
  const kind=!power || armored?'armor':swingHit?.critical?'critical':'normal';
  combatNumber(g,m.x,y-mobBarOffset(m)-16,power,kind);
  if (m.hp <= 0) {
    if(m.id==='puffball') lastBurst(g,m);
    if(m.id==='hound') lostHound(g,m);
    m.respawn = 24;
    fx(g, 'poof', m.x, y);
    recordDefeat(g,m,y);
    const spark = (!m.id || m.id==='slime') && !gain(g, 'spark', m.x, y);
    victoryHeal(g);
    if(m.id==='mimic') g.coinDrops.push(mimicDrop(g,m.x,y));
    else {
      if (mobStats[m.id]?.heavy) g.coinDrops.push({x:m.x-5,y,vy:0});
      g.coinDrops.push({x:m.x, y, vy:0, ...(spark && {spark:true})});
    }
    chips(g, m.x, y - 13, ['9cfdf8', 'ffc644', 'ec89ff'], 15);
  }
}
function hurtMobs(g, h, swingHit) {
  for (const m of g.slimes) {
    if (m.respawn > 0) continue;
    const d = (m.x - h.x) * h.face,
      y = m.y - hop(m);
    const extra=eliteSize(m)-1;
    if(d < -13-13*extra || d > 59+13*extra || abs(y-10-(h.y-17)) > 31+23*extra)continue;
    if(m.ai?.buried) continue;
    if (parrySword(m)) {
      parryImpact(g,m,-h.face);
      continue;
    }
    if (vulnerable(m,mobStats[m.id])) {
      m.knock = h.face * 129;
      m.hurt = 0.23;
    }
    g.stop = 0.061;
    damageMob(g,m,y,h.face,swordDamage(m,swingHit.power,h),swingHit);
    if(swingHit.strong && m.hp>0)m.knock=h.face*270;
  }
}
function castSpark(g, { x: aimX, y: aimY }) {
  if (!g.knowsSpark || !Number.isFinite(aimX) || !Number.isFinite(aimY)) return;
  const { h } = g;
  if (!spend(h, 'mana', sparkCost)) {
    tell(g, 'Не хватает маны');
    return;
  }
  const x = h.x;
  const y = h.y - 16;
  const dx = aimX - x;
  const dy = aimY - y;
  const length = Math.hypot(dx, dy);
  g.sparks.push({ x, y, power:attackPower(h), dx: length ? dx / length : h.face, dy: length ? dy / length : 0, age: 0 });
  g.used = true;
}
function slimeContact(spark, x, y, distance, size) {
  // Clip the flight segment to the slime's hitbox on both axes.
  let near = 0;
  let far = distance;
  for (const [position, direction, low, high] of [
    [spark.x, spark.dx, x - 13*size, x + 13*size],
    [spark.y, spark.dy, y - 23*size, y + 2],
  ]) {
    if (!direction) {
      if (position < low || position > high) return Infinity;
      continue;
    }
    const a = (low - position) / direction;
    const b = (high - position) / direction;
    near = max(near, min(a, b));
    far = min(far, max(a, b));
  }
  return near <= far ? near : Infinity;
}
function crossesGround(g, { x, y, dx, dy }, distance) {
  const steps = Math.max(1, Math.ceil(distance));
  for (let i = 0; i <= steps; i++) {
    const d = distance * i / steps;
    if (y + dy * d >= 0 && solid(g, x + dx * d, y + dy * d)) return true;
  }
  return false;
}
function tickSparks(g, dt) {
  g.sparks = g.sparks.filter((spark) => {
    const distance = sparkSpeed * min(dt, sparkLife - spark.age);
    let impact = distance;
    let hit = null;
    let hitY;
    for (const slime of g.slimes) {
      if (slime.respawn > 0 || slime.ai?.buried) continue;
      const y = slime.y - hop(slime);
      const contact = slimeContact(spark, slime.x, y, impact, eliteSize(slime));
      if (contact === Infinity || (hit && contact >= impact)) continue;
      impact = contact;
      hit = slime;
      hitY = y;
    }
    if (crossesGround(g, spark, impact)) return false;
    if (hit) {
      damageMob(g, hit, hitY, sign(spark.dx) || 1, spark.power);
      return false;
    }
    spark.x += spark.dx * distance;
    spark.y += spark.dy * distance;
    spark.age += dt;
    return spark.age + 1e-8 < sparkLife;
  });
}
function dash(g, h) {
  if (!spend(h, 'stamina', dashCost)) {
    tell(g, 'Не хватает выносливости');
    return;
  }
  h.dash = dashTime;
  h.knock = 0;
  chips(g, h.x, h.y - 4, ['9cd883', 'cffb97', 'fff3a5'], 12);
  sound(g, 'step');
}
function interact(g, h, a) {
  const target = a.target;
  if (a.block) {
    if (h.tool !== 1) return;
    const result = editBlock(g, a.block);
    if (!result) return;
    const { x, y, material, place } = result;
    number(g, x + CELL / 2, y - 6, (place ? '-1 ' : '+1 ') + itemName(material));
    fx(g, 'chip', x + CELL / 2, y + CELL / 2, h.face);
    sound(g, 'mine');
    if (!place) alertMobs(g, x + CELL / 2, y + CELL / 2);
    return;
  }
  if (a.tool === 0) {
    hurtMobs(g, h, a);
    return;
  }
  if (!target) {
    if (a.tool === 4) {
      if (h.hp === healthLimit(h)) tell(g, 'Здоровье полное');
      else if (removeStock(g, 'apple', 1)) {
        const gain=min(healthLimit(h)-h.hp,2*heartHP);
        h.hp+=gain;
        heroNumber(g,gain,'heal');
        sound(g, 'eat');
        fx(g, 'loot', h.x, h.y);
      } else tell(g, 'Нет яблок');
    } else tell(g, ['', 'Подойди к камню', 'Подойди к дереву', 'Грядки у дома'][a.tool]);
    return;
  }
  const { type, x, y, entity: n } = target;
  if (abs(h.x - x) > 46 || abs(y - h.y) > 39) return;
  switch (type) {
    case 'tree':
    case 'ore': {
      const woody = type === 'tree';
      if (n.respawn > 0) return;
      const item = woody ? 'wood' : 'stone';
      if (n.hp === 1 && !stockRoom(g, item)) {
        tell(g, 'В рюкзаке нет места');
        break;
      }
      n.hp--;
      n.bump = 0.19;
      g.shake = 0.08;
      g.stop = 0.042;
      sound(g, woody ? 'chop' : 'mine');
      fx(g, 'chip', x, y + 4, h.face);
      chips(g, x, y - 12, woody ? ['d96f35', 'ffc870', '90c636'] : ['6adcf1', 'adbbca', 'fffddc'], 11);
      if (!n.hp) {
        if (gain(g, item, x, y)) {
          if (woody) noteWoodcut(g.professions);
          else noteMining(g.professions);
        }
        n.respawn = 52;
        fx(g, 'poof', x, y);
      }
      break;
    }
    case 'plant':
      g.crops[n] = 0;
      g.cropKeys[n] = 'crop-' + n + '-' + ++g.cropSeq;
      chips(g, x, y, ['794142', 'd89841', 'ced843']);
      sound(g, 'plant');
      break;
    case 'pick':
      if (!canAddStock(g, {apple:1, crop:1})) {
        tell(g, 'В рюкзаке нет места');
        break;
      }
      g.crops[n] = -1;
      addStock(g, 'apple', 1);
      if (gain(g, 'crop', x, y)) noteHarvest(g.professions, g.cropKeys[n] || 'crop-' + n + '-legacy');
      g.cropKeys[n] = null;
      break;
    case 'growing':
      tell(g, 'Ещё ' + Math.ceil(growth - g.crops[n]) + ' с');
      break;
    case 'home':
    case 'fire': {
      const previous=h.hp;
      restoreVitals(h);
      heroNumber(g,h.hp-previous,'heal');
      fx(g, 'loot', h.x, h.y);
      tell(g, 'Запасы восстановлены');
      sound(g, 'eat');
      break;
    }
    case 'workshop':
      if (abs(h.y-y)<=12 && abs(h.x-x)<=22 && !blocked(g,x,y,4,12)) tell(g,useWorkshopSite(g,n),2);
      break;
    case 'blueprint':
      if (learnRecipe(g,'R153')) tell(g,'Чертёж изучен · Мощение');
      break;
    case 'carpenter':
      if (!g.workbenches.length) tell(g,'Плотник · Поставь верстак и вернись',3);
      else if (learnRecipe(g,'R150')) tell(g,'Плотник научил делать забор',3);
      else tell(g,'Плотник · На забор нужны доски и гвозди',3);
      break;
    case 'studyFire':
      if (g.lit && learnRecipe(g,'R157')) tell(g,'Огонь маяка · Изучен костёр',3);
      break;
    case 'learnSpark':
      if (g.lit && !g.knowsSpark) {
        g.knowsSpark = true;
        tell(g, 'Изучено заклинание Искра', 3);
      }
      break;
    case 'beacon':
      if (g.lit) break;
      if (ready(g)) {
        for (const id of BEACON_ITEMS) removeStock(g, id, 1);
        g.lit = true;
        g.knowsSpark = true;
        g.win = awakeningDuration;
        fx(g, 'loot', x, y - 30);
        sound(g, 'win');
        for (let i = 0; i < 5; i++)
          chips(g, x + g.random(-50, 50), y - 90, ['ffbb31', 'ff7f50', 'ffeba1', 'affedf'], 29, 111);
      } else tell(g, 'Нужны все четыре ресурса', 2.4);
      break;
  }
}

function begin(g, input) {
  const h = g.h;
  if (input.dash) {
    h.queue = 0;
    dash(g, h);
    return;
  }
  if (input.block && h.tool === 1) {
    h.queue = 0;
    h.face = sign(input.block.x - h.x) || h.face;
    h.action = { t: 0, tool: 1, block: input.block, face: h.face };
    return;
  }
  let active = input.slash ? 0 : h.tool;
  const target = input.use ? promptFor(g) : active > 0 && active < 4 ? promptFor(g, active) : null;
  if (input.use && !target) {
    if (h.queue > 0) tell(g, 'Подойди ближе');
    h.queue = 0;
    return;
  }
  if (target) {
    active = target.slot;
    if (abs(target.x - h.x) > 2) h.face = sign(target.x - h.x);
  } else if (input.aim != null) h.face = sign(input.aim - h.x) || h.face;
  h.action = active===0 ? swing(g) : {t:0,tool:active,target,face:h.face};
  h.queue = 0;
}
function queueAction(h, { use, aim, slash, dash, block }) {
  h.queue = 0.14;
  h.waiting = { use, aim, slash, dash, block };
}
// During flight, noclip holds the last unobstructed position for exit and saves.
export function toggleNoclip(g) {
  const h = g.h;
  if (g.respawn > 0 || h.hp <= 0) return;
  if (g.noclip) {
    h.x = g.noclip.x;
    settleHero(g, g.noclip.y);
    g.noclip = null;
    g.cam = limit(h.x - W / 2, g.map.west, g.map.east - W);
    g.camY = cameraDepth(g,h.y);
    tell(g, 'Noclip выкл', 1);
    return;
  }
  releaseGrab(g);
  g.noclip = {x:h.x, y:h.y};
  g.drop = 0;
  Object.assign(h, {vx:0, vy:0, grounded:false, dash:0, wall:0, leap:null, highJump:false,
    queue:0, action:null, buffer:0, coyote:0, hurt:0, knock:0, land:0});
}

function fly(g, dt, input) {
  const {h,map} = g;
  const dx = +!!input.right - +!!input.left;
  const dy = +!!input.down - +!!input.jump;
  g.noclip.dx = dx;
  const distance = 320 * dt / (Math.hypot(dx,dy) || 1);
  if (dx) h.face = dx;
  h.x = limit(h.x + dx * distance, map.west + 12, map.east - 12);
  h.y = limit(h.y + dy * distance, map.top + 32, map.bottom);
  if (!blocked(g,h.x,h.y)) {
    g.noclip.x = h.x;
    g.noclip.y = h.y;
  }
}

function tickPlayer(g, dt, input) {
  const h = g.h;
  let jumped = false;
  if (input.down) g.drop = 0.22;
  const dir = +!!input.right - +!!input.left;
  if (input.ability && h.species==='rabbit' && !h.action && !h.dash && h.hurt<=0) {
    if (dir) h.face=dir;
    if (burrow(g,input.down)) {
      sound(g,'mine');
      fx(g,'chip',h.x+(input.down?0:h.face*CELL),h.y);
    } else tell(g,'Здесь подкоп невозможен');
  }
  g.drop = max(0, g.drop - dt);
  h.land = max(0, h.land - dt);
  h.hurt = max(0, h.hurt - dt);
  h.inv = h.inv <= dt + 1e-9 ? 0 : h.inv - dt;
  if (input.jump) h.buffer = 0.14;
  if (h.grounded) h.coyote = 0.09;
  h.coyote = max(0, h.coyote - dt);
  const wall = h.wall && !h.grounded && horizontal(g,h,h.x+h.wall)!==h.x+h.wall ? h.wall : 0;
  if (h.buffer > 0 && (h.coyote > 0 || wall) && h.hurt < 0.16) {
    if (wall) {
      h.vx=-wall*180;
      h.face=-wall;
    }
    if (h.species==='rabbit') h.leap=h.y;
    h.vy = jumpVelocity(h,-282);
    jumped = true;
    jumpGrab(g);
    h.grounded = false;
    h.coyote = 0;
    h.buffer = 0;
    sound(g, 'jump');
    chips(g, h.x, h.y - 1, ['eee19d', 'bfc448', 'c57c46'], 6, 48);
  }
  h.buffer = max(0, h.buffer - dt);
  if (dir && !h.action && !h.dash && h.hurt < 0.05) h.face = dir;
  h.comboLeft=max(0,(h.comboLeft||0)-dt);
  if(input.dash && canCancelSwing(h.action) && h.stamina>=dashCost && h.hurt<.16) {
    h.action=null;h.combo=0;
  }
  if(input.dash && h.charge) { h.charge=0;h.chargeBlocked=true; }
  if(h.guarding) input={...input,charge:false,press:false,attack:false,slash:false,use:false,block:null};
  chargeWeapon(g,input.charge,dt);
  if (!h.charge && (input.press || input.dash || input.block)) queueAction(h,input);
  const repeat =
    input.slash || (input.attack && h.tool <= 2) || (input.use && [1, 2].includes(promptFor(g)?.slot));
  if (!h.charge && !h.action && !h.dash && h.hurt < 0.16 && (h.queue > 0 || repeat)) {
    begin(g, h.queue > 0 ? h.waiting : input);
  }
  h.queue = max(0, h.queue - dt);
  const a = h.action;
  if (a) {
    const was = a.t;
    a.t += a.tool === 0 ? dt * attackRate(h) * gloveRate(h) : dt;
    if (a.tool === 0 && was < 0.12 && a.t >= 0.12) {
      fx(g, 'slash', h.x, h.y + 5, h.face);
      sound(g, 'swing');
    }
    // Place on the upswing: the feet have cleared the cell before the
    // jump carries the hero beyond the reach of a normal pick strike.
    const key = a.block?.place ? 0.12 : contact[a.tool];
    if (was < key && a.t >= key) interact(g, h, a);
    if (a.t >= actionTime[a.tool]+(a.strong?.18:0)) {
      if(a.tool===0) h.comboLeft=.8;
      h.action = null;
    }
  }
  const accel = h.grounded ? 960 : 602;
  const speed = dir * (h.guarding ? .5 : 1) * (a ? (a.tool === 0 ? 78 : 39) : runSpeed);
  if (h.dash > 0) h.vx = h.face * dashSpeed * min(1,h.dash/dt);
  else {
    h.vx += limit(speed * movementRate(h) - h.vx, -accel * dt, accel * dt);
    if (h.hurt > 0.14) h.vx = 0;
  }
  let nx = limit(h.x + (h.vx + h.knock) * dt, g.map.west + 12, g.map.east - 12);
  h.knock *= Math.exp(-dt * 9.5);
  const freeX = horizontal(g, h, nx);
  h.wall=0;
  if (freeX !== nx) {
    if (h.species==='cat' && !h.grounded && !h.dash && dir===sign(nx-h.x) && h.vy>=0 && !input.down)
      h.wall=dir;
    nx = freeX;
    h.vx = 0;
    h.knock = 0;
  }
  const prevX = h.x;
  h.x = nx;
  if (h.grounded) {
    const last = Math.floor(h.stride * 2);
    h.stride += (abs(h.vx) * dt) / strideLength;
    if (last !== Math.floor(h.stride * 2)) {
      chips(g, h.x - h.face * 4, h.y - 1, ['fbdb96', 'bfb13b'], 3, 24);
      sound(g, 'step');
      if (dir && !a && !h.dash && h.x !== prevX) alertMobs(g, h.x, h.y);
    }
  }
  if(h.dash>0) {
    h.dash=max(0,h.dash-dt);
    if(h.dash<1e-9) { h.dash=0; h.vx=0; }
  }
  h.vy = h.wall ? 0 : h.vy + 696 * dt;
  let old = h.y;
  const nextY = old + h.vy * dt;
  let bottom = vertical(g, h, nextY);
  h.y = nextY;
  if (h.vy < 0 && nextY <= bottom) {
    h.y = bottom;
    h.vy = 0;
    bottom = Infinity;
  }
  if (h.leap!==null && h.leap-h.y>=3*CELL) h.highJump=true;
  if (g.drop <= 0 && h.vy >= 0)
    for (let [l, r, y] of ledges) {
      if (h.x >= l - 4 && h.x <= r + 4 && old <= y) bottom = min(bottom, y);
    }
  if (h.y >= bottom && h.vy >= 0) {
    if (!h.grounded && h.vy > 135) {
      chips(g, h.x, h.y - 2, ['f4dba3', 'cad049', 'db9753'], 10, 52);
      sound(g, 'land');
      alertMobs(g, h.x, bottom);
      h.land = 0.14;
    }
    h.y = bottom;
    h.vy = 0;
    h.grounded = true;
    if (h.highJump && input.down && vertical(g,h,h.y)===h.y) {
      quake(g,hop);
      sound(g,'mine');
      g.shake=0.15;
      fx(g,'chip',h.x,h.y);
      h.grounded=vertical(g,h,h.y)===h.y;
    }
    h.highJump=false;
    h.leap=null;
  } else h.grounded = false;
  noteMovement(g.professions, { moved: dir !== 0 && h.x !== prevX, jumped, dt });
}
// Keep m.y as the animation anchor: rendering and combat use m.y - hop(m).
// Terrain collisions operate on the actual feet, including the animated hop.
const slimeWidth = 12, slimeHeight = 17;
const slimeGravity = 8 * 18 / (flight * flight);
function canSenseHero(g, m) {
  return !g.noclip && g.h.shadow <= 0 && (g.h.x > 270 || (m.home < 0 && g.h.x < 0));
}

// Listen only at the instant of impact. Remember the source, not a moving hero.
function alertMobs(g, x, y) {
  for (const m of g.slimes) {
    if (m.respawn > 0 || !canSenseHero(g, m)) continue;
    if (m.id && m.id !== 'slime' && mobStats[m.id]?.sense !== 'sound') continue;
    if (Math.hypot(x - m.x, y - (m.y - hop(m))) <= 8 * CELL)
      m.heard = {x, y, until: g.t + 1.8};
  }
}

// A step must clear the full body at the crest of the existing 18 px arc.
function wallAhead(g, body, dir) {
  if (!dir) return false;
  const x = body.x + dir;
  return blocked(g, x, body.y, slimeWidth, slimeHeight) &&
    (blocked(g, x, body.y - CELL, slimeWidth, slimeHeight) ||
     blocked(g, body.x, body.y - 18, slimeWidth, slimeHeight));
}

function settleSlime(g, m) {
  m.stun=m.stunGuard=m.poiseDamage=0;
  m.perception = null;
  m.progress = null;
  m.heard = null;
  m.waiting = false;
  m.jumpClip = null;
  m.hopVx=m.splat=0;
  m.attacking = m.warning = m.didHit = false;
  m.vy = 0;
  m.y = g.map.ground(m.home);
  while (m.y > g.map.top + slimeHeight && blocked(g, m.x, m.y, slimeWidth, slimeHeight)) m.y -= CELL;
  m.grounded = hop(m) === 0 && vertical(g, m, m.y, slimeWidth, slimeHeight) === m.y;
}
function tickDrops(g, dt) {
  if (!g.coinDrops.length) return;
  const h = g.h;
  g.coinDrops = g.coinDrops.filter(drop => {
    // A block placed over a drop should leave it on the new surface.
    while (drop.y >= g.map.top + CELL + 8 && blocked(g,drop.x,drop.y,4,8))
      drop.y = Math.floor((drop.y - 1) / CELL) * CELL;
    drop.vy = min(320, drop.vy + 600 * dt);
    const next = drop.y + drop.vy * dt;
    const floor = vertical(g,drop,next,4,8);
    drop.y = min(next,floor);
    if (drop.y === floor) drop.vy = 0;
    if (g.noclip || g.respawn > 0 || h.hp <= 0 ||
        abs(h.x - drop.x) > 18 || abs(h.y - 16 - (drop.y - 4)) > 20) return true;
    if (drop.coin !== false && g.coins < Number.MAX_SAFE_INTEGER) {
      drop.coin = false;
      const paid=enemyCoins(g,drop.amount??1);
      delete drop.amount;
      number(g,drop.x,drop.y - 25,'+'+paid+' мон.','ffcb62');
      sound(g,'loot');
    }
    if (drop.spark && stockRoom(g, 'spark') && gain(g, 'spark', drop.x, drop.y)) delete drop.spark;
    if(drop.treasure && stockRoom(g,drop.treasure) && gain(g,drop.treasure,drop.x,drop.y))delete drop.treasure;
    return drop.coin !== false || drop.spark === true || !!drop.treasure;
  });
}

// Check sight from the top of the jumping slime, above a single step.
function slimeSight(g,m) {
  return mobLineOfSight(g,m.x,m.y-hop(m)-slimeHeight,g.h.x,g.h.y-slimeHeight);
}

function tickMobs(g, dt, night) {
  const h = g.h;
  coordinatePack(g,night,dt);
  for (let m of g.slimes) {
    if (m.respawn > 0) {
      m.respawn -= dt;
      if (m.respawn <= 0) {
        Object.assign(m, { x: m.home, hp: 3, damagedAt:undefined, lastCombatAt:undefined, swordRemainder:0, hurt: 0, knock: 0, freeze: 0 });
        settleSlime(g, m);
      }
      continue;
    }
    if (m.hp<=0) continue;
    if (h.grab?.mob===m) {
      m.knock=0;
      m.hurt=max(0,m.hurt-dt);
      continue;
    }
    const beforeHeal=m.hp;
    const stunned=m.freeze>0 || m.stun>0;
    if (m.id && m.id!=='slime') {
      const attack=tickMob(g,m,dt,night);
      if(m.hp>beforeHeal)combatNumber(g,m.x,m.y-mobBarOffset(m)-16,m.hp-beforeHeal,'heal');
      updateSporeBoost(g,m);
      if (!stunned && !m.ai?.buried) hitHero(g,m,attack);
      continue;
    }
    const previousPhase = m.phase;
    if(!stunned) m.splat=max(0,(m.splat||0)-dt);
    const body = { x: m.x, y: m.y - hop(m) };
    m.freeze=max(0,m.freeze-dt);
    m.hurt = max(0, m.hurt - dt);
    const dx = h.x - m.x;
    const sense = m.packSense ?? updateMobPerception(g,m,dt,night,{lineOfSight:slimeSight,feetY:body.y});
    const awake = sense.visible;
    // Night shortens preparation only. The physical jump keeps its duration.
    const preparing = awake && m.grounded && m.phase <= takeoff;
    const tempo=preparing ? (m.hp<(m.maxHp??3) ? 1.35 : 1)*eliteTempo(m)/sense.reaction : 1;
    if (!stunned) m.phase = mod(m.phase + dt*tempo, 1.8);
    const repelled = g.lit && abs(m.x - BEACON) < 82;
    if (repelled || awake) m.heard = null;
    healMobOutOfCombat(m,dt,m.maxHp??3);
    if(m.hp>beforeHeal)combatNumber(g,m.x,m.y-mobBarOffset(m)-16,m.hp-beforeHeal,'heal');
    // A roaming slime chooses a jump before takeoff. The beacon tutorial
    // and old fixed encounters keep their original idle behaviour.
    const withdrawing = m.perception.withdraw > 0;
    const patrol = m.patrolDir && !withdrawing && !sense.engaged && !sense.returning && !m.heard;
    if (patrol && !repelled && m.grounded && m.phase<=takeoff) {
      const next=m.x+m.patrolDir*24;
      if (Math.abs(next-m.home)>9*CELL || (m.home<0 && next>-slimeWidth) ||
          (m.home>=0 && next<270+slimeWidth) || wallAhead(g,body,m.patrolDir) ||
          (g.lit && Math.abs(next-BEACON)<96)) m.patrolDir*=-1;
    }
    const target = withdrawing ? m.perception.shelterX :
      sense.engaged ? sense.targetX : patrol ? m.home+m.patrolDir*9*CELL : m.home;
    const holding=awake && m.pack && !m.pack.canAttack;
    const direction = holding ? sign(m.pack.x-m.x) :
      awake ? sign(planHop(dx,h.vx)) : abs(target-m.x)>7 ? sign(target-m.x) : 0;
    if (m.grounded && previousPhase <= takeoff) {
      m.hopVx=awake && !holding ? planHop(dx,h.vx) : direction*36;
      m.hopVx*=eliteSpeed(m);
      if(awake && !holding && eliteDodge(m,h,g.t))m.hopVx=(Math.sign(m.x-h.x)||1)*110;
      const reach = abs(m.hopVx)*flight;
      const landing = { x:body.x + direction*(reach-slimeWidth), y:body.y };
      m.waiting = !repelled && (wallAhead(g,body,direction) ||
        (direction!==0 && dropAhead(g,landing,direction)));
      if (patrol && m.waiting) m.patrolDir*=-1;
    }
    if (awake && (m.waiting || abs(dx)<8 && h.y<body.y-34))
      checkProgress(m,dt,target,sense.targetY);
    else m.progress=null;
    m.warning = awake && !holding && !m.waiting && !repelled && !stunned && m.grounded && m.phase <= takeoff;
    if (m.phase < previousPhase) m.jumpClip = null;
    if (stunned) m.dir=0;
    else if (repelled) {
      m.dir = sign(m.x - BEACON) || 1;
      m.x += dt * m.dir * 72;
    } else if (previousPhase <= takeoff && m.grounded) {
      m.dir = direction;
    }
    if (!stunned && !repelled && !m.waiting && m.phase > takeoff && m.phase < takeoff + flight && m.hurt <= 0) {
      const airborne=Math.min(dt, m.phase-takeoff);
      m.x += (m.hopVx??0)*airborne;
    }
    // Perception controls the chase distance. Only the protected home is a hard boundary.
    m.x += m.knock * dt;
    if (m.home > 270) m.x = max(m.x, 270 + slimeWidth);
    if (m.home < 0) m.x = min(m.x, -slimeWidth);
    m.x = horizontal(g, body, limit(m.x, g.map.west + slimeWidth, g.map.east - slimeWidth), slimeWidth, slimeHeight);
    body.x = m.x;
    m.knock *= Math.exp(-dt * 8.6);
    // Recheck support every frame: mining can remove it while the mob waits.
    m.grounded = m.grounded && vertical(g, body, body.y, slimeWidth, slimeHeight) === body.y;
    let fallTime = dt;
    if (!m.waiting && m.grounded && previousPhase <= takeoff && m.phase > takeoff && m.hurt <= 0) {
      m.attacking = awake && !holding && !repelled;
      m.jumpClip = m.attacking ? 'attack' : 'move';
      m.didHit = false;
      fallTime = m.phase - takeoff;
      m.vy = -4 * 18 / flight;
      m.grounded = false;
    }
    const nextY = body.y + m.vy * fallTime + slimeGravity * fallTime * fallTime / 2;
    m.vy += slimeGravity * fallTime;
    const boundary = vertical(g, body, nextY, slimeWidth, slimeHeight);
    const landed = Number.isFinite(boundary) && nextY >= body.y && nextY >= boundary;
    const ceiling = Number.isFinite(boundary) && nextY < body.y && nextY <= boundary;
    const feet = landed || ceiling ? boundary : nextY;
    if (landed && !m.grounded && m.jumpClip==='attack') m.splat=.22;
    if (landed || ceiling) m.vy = 0;
    m.grounded = landed;
    m.y = feet + hop(m);
    if (landed || m.phase >= takeoff + flight || m.phase <= takeoff) m.attacking = false;
    const attack=m.attacking && !m.didHit && abs(h.x-m.x)<=18 &&
      h.y>=feet-slimeHeight && h.y-34<=feet;
    if (!stunned) hitHero(g,m,attack);
  }
  separatePack(g);
}

// Resolve one source once. Only the attack consumes its per-swing hit marker.
// Touching a live body remains dangerous between swings and during recoil.
function hitHero(g,m,attack) {
  if(m.parriedUntil>g.t+1e-9)return;
  const h=g.h;
  if (g.noclip || h.shadow>0 || h.inv>0 || dashProtected(h) || h.hp<=0 ||
      mobProtected(g,h.x) || mobProtected(g,m.x)) return;
  const dx=h.x-m.x, feet=m.y-hop(m);
  if (!attack && (abs(dx)>=6+slimeWidth*eliteSize(m) || h.y<=feet-slimeHeight*eliteSize(m) || h.y-32>=feet)) return;
  applyHit(g,m,attack,dx);
}

// A launched projectile is independent of its source, including after death or concealment.
function shotHit(g,p) {
  const h=g.h;
  if (h.inv>0 || dashProtected(h) || mobProtected(g,h.x)) return;
  if (p.kind==='mud') applyCondition(h,'slow');
  if (p.kind==='venom' || p.kind==='venomArc') applyCondition(h,'poison');
  const power=p.kind==='ball'?mobStats.scarab.damage:1;
  applyHit(g,null,true,p.vx,power*(p.eliteDamage??1));
}

function applyHit(g,m,attack,dx,shotPower=1) {
  const h=g.h;
  const stats=mobStats[m?.id];
  const heavySting=attack && m?.id==='scorpion' && m.ai?.venomMove==='sting' && m.ai.venomHeavy;
  const enragedBite=attack && m?.id==='mimic' && m.hp<(m.maxHp??15)*.3 && m.ai?.mimicMove==='bite';
  const damage=(stats?.damage ?? shotPower)*heartHP*eliteDamage(g,m)*sporeRate(m)*(heavySting || enragedBite?1.5:1);
  if(h.charge) {h.charge=0;h.chargeBlocked=true;}
  const loss=defend(g,m,stats,attack,dx,incomingDamage(h,attack ? Math.round(damage) : max(1,Math.round(damage/2))));
  if(!loss)return;
  h.hp=max(0,h.hp-loss);
  heroNumber(g,loss);
  if (attack) {
    if (m) m.didHit=true;
    if (m && ((m.id==='scorpion' && m.ai?.venomMove==='sting') ||
        (m.id==='centipede' && stats.action==='stretch'))) applyCondition(h,'poison');
    if(m && (m.id!=='boar' || !m.ai?.move || m.ai.move==='charge') &&
       (m.id!=='doll' || m.ai?.move==='overhead')) stunHero(h,stats);
    h.hurt=0.27;
    if(!h.action?.heavy) h.action=null;
  }
  // Integrated with the existing drag and gravity at 120 Hz: 17 or 40 px, 6.5 px up.
  h.knock=(sign(dx) || -h.face)*(heavySting || (attack && stats?.heavy) ? 365 : 155);
  h.vy=attack && m?.id==='boar' && m.ai?.move==='uppercut' ? -220 : -98;
  h.grounded=false;
  h.inv=0.7;
  if (attack && (m?.id==='leech' || m?.ai?.move==='grab') && h.hp>0 && beginGrab(g,m)) {
    m.warning=m.attacking=false;
    m.ai.state='recover';
    m.ai.time=0;
    tell(g,'Захват · Два прыжка или два удара',2);
  }
  g.heroHitAt=g.t;
  if(heavySting || (attack && stats?.heavy))g.shake=.13;
  sound(g, 'hurt');
  chips(g, h.x, h.y - 19, ['ffae8b', 'ff6d67', 'fff9e0'], 8);
  resolveDefeat(g);
}
function drainHero(g,m) {
  const h=g.h;
  const loss=min(h.hp,incomingDamage(h,1));
  h.hp-=loss;
  if(loss>0)g.heroHitAt=g.t;
  heroNumber(g,loss,'periodic');
  const gain=min(loss,(m.maxHp??mobStats[m.id].hp)-m.hp);
  if (gain>0) {
    m.hp+=gain;
    combatNumber(g,m.x,m.y-mobBarOffset(m)-16,gain,'heal');
  }
  resolveDefeat(g);
}
function resolveDefeat(g) {
  const h=g.h;
  if (h.hp<=0 && h.species==='cat' && g.lives>0) {
    h.hp=1;
    g.lives--;
    tell(g,'Девять жизней  ·  Осталось '+g.lives);
  }
  if (h.hp <= 0) {
    releaseGrab(g);
    for (const enemy of g.slimes) enemy.observation=null;
    g.respawn = 1.25;
    h.conditions=null;
    h.vx = 0;
    tell(g, 'Возвращение домой', 1.25);
  }
}
export function tick(g, dt, input = {}) {
  if (g.stop<=0 && g.respawn<=0) tickStun(g.h,dt);
  if (g.h.stun>0 && !g.noclip) input={};
  if (g.h.shadow>0 && g.stop<=0) {
    g.h.shadow-=dt;
    if (g.h.shadow<1e-8) { g.h.shadow=0; g.h.ambush=false; }
  }
  if (!g.noclip && input.ability && g.h.species==='cat' && g.h.hp>0 && g.respawn<=0 &&
      !g.h.shadow && !g.h.action && !g.h.dash && g.h.hurt<=0) {
    g.h.shadow=4;
    g.h.ambush=true;
    g.used=true;
    tell(g,'Теневая походка');
  }
  if (!g.noclip && input.cast && g.h.hp > 0 && g.respawn <= 0) castSpark(g, input.cast);
  if (g.stop > 0) {
    if (!g.noclip && input.dash) queueAction(g.h, input);
    g.stop -= dt;
    return;
  }
  g.t += dt;
  if (input.guard || input.ability || input.block || input.left || input.right || input.jump || input.press || input.use || input.attack || input.slash || input.dash)
    g.used = true;
  if (g.used) g.clock += dt;
  g.toastTime -= dt;
  for (const site of g.workshopSites) if (site.cooldown>0) site.cooldown = max(0,site.cooldown-dt);
  if (g.recipeNotice > 0) g.recipeNotice -= dt;
  g.win = max(0, g.win - dt);
  g.shake = max(0, g.shake - dt);
  if (g.respawn > 0) {
    g.respawn -= dt;
    if (g.respawn <= 0) {
      Object.assign(g.h, makeHero(g.h.species), { inv: 2 });
      resetSelection(g);
      settleHero(g);
      g.cam = 0;
      g.camY = cameraDepth(g, g.h.y);
      fx(g, 'poof', g.h.x, g.h.y);
      sound(g, 'eat');
    }
    return;
  }
  for (const a of g.effects) a.t += dt;
  g.effects = g.effects.filter((a) => a.t < 1.7);
  for (const n of g.nodes) {
    if (n.respawn > 0) {
      n.respawn -= dt;
      if (n.respawn <= 0) {
        n.hp = n.kind === 'ore' ? 2 : 3;
        n.respawn = 0;
      }
    }
    n.bump = max(0, n.bump - dt);
  }
  for (let i = 0; i < 3; i++) if (g.crops[i] >= 0) g.crops[i] = min(growth, g.crops[i] + dt);
  recoverMana(g.h, dt);
  tickGrab(g,dt,drainHero);
  updateGuard(g.h,g.noclip?{}:input,dt);
  recoverStamina(g.h,dt);
  for (const m of g.slimes) if (m.respawn<=0) tickPoise(m,dt,g.t);
  if (g.respawn>0) return;
  if (g.noclip) fly(g, dt, input);
  else {
    tickPlayer(g, dt, input);
    const damage = tickConditions(g.h, dt);
    if (damage) {
      g.h.hp = max(0, g.h.hp - damage);
      g.heroHitAt=g.t;
      heroNumber(g,damage,'periodic');
      resolveDefeat(g);
    }
  }
  if (g.sparks.length) tickSparks(g, dt);
  const night = dark(g) >= 0.5;
  tickTrail(g,dt);
  tickSpores(g,dt);
  if (g.enemyShots.length) tickShots(g,dt,shotHit);
  if (g.balls.length) tickBalls(g,dt,shotHit);
  tickMobs(g, dt, night);
  for(const m of g.slimes)
    if(Number.isFinite(m.damagedAt) && (m.perception?.engaged || m.attacking || m.warning))m.lastCombatAt=g.t;
  tickDrops(g, dt);
  for (let p of g.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 290 * dt;
  }
  g.particles = g.particles.filter((p) => p.life > 0);
  for (let m of g.texts) {
    m.y -= 30 * dt;
    m.life -= dt;
  }
  g.texts = g.texts.filter((m) => m.life > 0);
  const center = limit(g.h.x - W / 2, g.map.west, g.map.east - W);
  const follow = 1 - Math.exp(-dt * 7.2);
  g.cam += (center - g.cam) * follow;
  const depth = cameraDepth(g, g.h.y);
  // A long fall must not outrun the camera.
  g.camY = limit(g.camY + (depth - g.camY) * follow,
    limit(g.h.y - 214, g.map.top, g.map.bottom - H), min(g.map.bottom - H, g.h.y - 32));
  tickEncounters(g,dt,night);
}
