import { readableVictoryLoot, restoreVictoryLoot, victoryLootDelta } from './victory-loot.js';
import { readableTreasures, restoreTreasures, treasureDelta, nearbyTreasure, treasurePrompt, openTreasure } from './treasure.js';
import { huntDrop, validHuntDrop } from './hunt-loot.js';
import { placementTool, houseParts, buckets } from './placement.js';
import { strikeHP } from './combat-scale.js';
import { countdown, remainingSeconds } from './countdown.js';
import { loadPlots, plotPrompt, till, hoeTarget, tend, growPlots } from './garden.js';
import { createGuide, saveGuide, tickGuide, guideEvent } from './guide.js';
import { loadJourney, journeyDelta, noteJourney } from './journey.js';
import { ultimate as rabbitFinal, rabbitBurrow, rabbitGravity, rabbitQuake, tickRabbit } from './rabbit-talents.js';
import { ultimate as raccoonFinal } from './raccoon-talents.js';
import { ultimate as foxFinal } from './fox-talents.js';
import { ultimate as wolfFinal } from './wolf-talents.js';
import { loadTalents, talentDelta } from './talents.js';
import { award, loadProgress, progressDelta, readableProgression } from './progression.js';
import { yardTargets, visitYard, expireYardQuote } from './yard-discovery.js';
import { combatNumber, heroNumber, advanceTexts } from './combat-numbers.js';
import { resolveDeath, deathSave, holdsTool } from './death.js';
import { saveEffects, clearEffects } from './consumables.js';
import { activeWeapon } from './series.js';
import { activeAncient, dawnThread, hollowStar } from './ancient-items.js';
import { ancientRewardsDelta, restoreAncientRewards } from './ancient-rewards.js';
import { followBridge, formDawnBridge, landOnBridge, recordAncientStrike, releaseAncientCharge, threadSlows, tickAncientCombat } from './ancient-combat.js';
import { recordAncientSpell, swapAncientSpell } from './ancient-spell.js';
import { typedDamage } from './damage-types.js';
import { restoreFang, fangDelta, tickFang } from './fang.js';
import { transportFloor } from './transport.js';
import { restoreScribe, scribeDelta, scribePrompt, useScribe } from './scribe-ruins.js';
import { restoreBlueprint, blueprintDelta } from './blueprint.js';
import { restoreCircuit, circuitDelta, circuitPrompt, useCircuit, tickCircuit, wiredDoor } from './circuit.js';
import { speaker, journalDelta, followTrails } from './resident-journal.js';
import { placeResidents, settleResidents } from './residents.js';
import { tailorTarget, canVisitTailor, restoreScarf, scarfDelta } from './tailor.js';
import { visitVillage, villageTargets, modelComplete } from './village.js';
import { villageTradeTargets } from './village-trade.js';
import { finaleDelta } from './finale.js';
import { restoreStory, storyTargets, readKeeperNote } from './story.js';
import { canCompleteFinale, completeFinale } from './finale.js';
import { fishingInput } from './fishing.js';
import { addFishingPools } from './fishing-pools.js';
import { readableFishingLog, restoreFishingLog, fishingDelta } from './angler-loot.js';
import { abandonedWorkshop } from './abandoned-workshop.js';
import { hearingCells } from './desert-weather.js';
import { eliteIncoming, eliteDamage, eliteSize, eliteTempo, eliteSpeed, eliteDodge } from './elite.js';
import { coinReward, mimicDrop, savedTreasure, enemyCoins, hungerHeal, victoryHeal, jumpVelocity, gloveRate } from './mimic-loot.js';
import { cloudFloor } from './flora.js';
import { airCapacity, submerged, tickBreath } from './breath.js';
import { lakeFloor, fluidAt, filled, contactFluid, flow, loadWater, readableWater, wet } from './water.js';
import { hunterDamage } from './frost-hunters.js';
import { advanceClock, maxClock, minutesAt } from './calendar.js';
import { eclipseActive, underOpenSky, rareManaTime, bloodMoonPower, loadRareCall, rareCallDelta } from './rare-event.js';
import { beaconMenuTarget } from './rare-event-call.js';
import { loadRareShower, rareShowerDelta, tickRareShower } from './rare-event-shards.js';
import { loadCaveLife, tickCaveLife, caveLifeDelta } from './cave-life.js';
import { pushWind, raiseSpikes } from './elements.js';
import { restoreWolves, wolfDelta, tickWolves, wolfHit, wolfHurt, wolfVictory, rageRate } from './wolf-pack.js';
import { ORES } from './ore-veins.js';
import { restoreTrials, trialDelta, observeSpell } from './spirit-trials.js';
import { readableMiniSites, restoreMiniSites, resumeNearby, nearbySign, miniSignLabel, summonMini, miniDelta, damageMini, combatTargets } from './mini-sites.js';
import { tickMiniBoss, inMiniArena } from './mini-boss.js';
import { bossNames, noteForestWin, readableGates } from './gates.js';
import { readablePortalRewards, restorePortal, portalDelta, nearbyPortal, portalPrompt, enterPortal, tickExpedition } from './portal.js';
import { payForIce, payForSpell, readableSpells, restoreSpells, spellDelta, useSpell, tickSpirit } from './combat-spells.js';
import { updateGuard, defend, guardCost } from './defense.js';
import { swing, swingDuration, swordTime, reachBonus, startBite, swordDamage, canCancelSwing, chargeWeapon } from './sword.js';
import { heavyDamage } from './frost-heavy.js';
import { snailDamage, tickTrail } from './fungal-canopy.js';
import { lostHound } from './desert-hound.js';
import { tickBalls } from './desert-ball.js';
import { tickSpores, lastBurst, sporeRate, updateSporeBoost } from './spores.js';
import { parrySword } from './fungal-mantis.js';
import { mobImpact, parryImpact, mobBarOffset } from './combat-feedback.js';
import { armorDamage } from './jungle-armor.js';
import { tickShots } from './jungle-shots.js';
import { applyCondition, copyConditions, movementRate, attackRate, incomingDamage, tickConditions } from './conditions.js';
import { forestDamage } from './valley-forest.js';
import { health, startEncounters, saveEncounters, tickEncounters, recordDefeat } from './encounters.js';
import { strikePoise, tickPoise, vulnerable, tickStun, stunHero } from './poise.js';
import { mobStats, tickMob } from './mob-ai.js';
import { beginGrab, tickGrab, jumpGrab, hitGrab, releaseGrab } from './mob-grab.js';
import { coordinatePack, separatePack } from './mob-pack.js';
import { runSpeed, strideLength, shellDamage } from './mob-tactics.js';
import { ambushReady, healMobOutOfCombat, mobLineOfSight, mobProtected, updateMobPerception } from './mob-perception.js';
import { checkProgress, dropAhead } from './mob-navigation.js';
import { hop, takeoff, flight, planHop } from './slime-motion.js';
import { isStationKit } from './workshop.js';
import { updateAutumnPatch, workshopSites, workshopDelta, useWorkshopSite } from './workshop-sites.js';
import { foxSpeed, foxStrike, foxGuard, swapDecoy, tickFoxTalents } from './fox-talents.js';
import { wispLimit, restoreFox, saveFox, leaveDecoy, tickDecoys, lureView } from './fox-magic.js';
import { tickPumps } from './plumbing.js';
import { loadMaterials, readablePlacedWood, tickMaterials, icyFloor } from './materials.js';
import { activeTool, furnitureTarget, requiredAxe, workRate } from './series-tools.js';
import { decorAt, decorDelta, readableDecor, restoreDecor } from './decor.js';
import { rememberSlime, tickRaccoon, restoreRaccoon, raccoonDelta } from './raccoon-talents.js';
import { readableChests, chestDelta, restoreChests } from './chests.js';
import { landmarks } from './landmarks.js';
import { learnRecipe, restoreRecipes, recipeDelta } from './recipe-discovery.js';
import { restoreGear } from './gear.js';
import { MAX_STACK, MAX_SLOTS } from './backpack.js';
import { growthFor, kindForSeed } from './seeds.js';
import { spendArrow, onDisplay, placementSlot, heldMaterial, quickItem, itemName, stockCount, stockRoom, canAddStock, addStock, removeStock, canReceiveStack, readableInventory, restoreInventory, inventoryDelta, resetSelection } from './inventory.js';
import { extraTrees } from './trees.js';
import * as catSkills from './cat-talents.js';
import { remainingLives, attackPower, burrow, quake } from './abilities.js';
import { generateMap, mapBounds, mapRegions } from './generator.js';
import { createGrid, gridRevision, readWorldGrid, serialize as serializeGrid, CELL } from './grid.js';
import { nearbyDoor, toggleDoor } from './house.js';
import { reachesPlot, blockTarget, valleyMap, horizontal, vertical, settleHero, solid, editBlock, blocked, walkGround, ladderAtHero } from './terrain.js';
import { W, H, abs, min, max, sign, limit, mod, random, round, sin, cos, TAU } from './art.js';
import { SPAWN, BEACON, beds, fires, ground } from './valley.js';
import { BEACON_ITEMS, ITEMS, itemCount } from './catalog.js';
import { rulesFor, readableRules, ruleDelta, enemyHealth, enemyDamage } from './difficulty.js';
import { bowTool, restoreBowIds, selectedBow } from './bow.js';
import { leaveSparkLight, tickSparkLights } from './common-talents.js';
import { ordinaryPower, shotPower } from './biome-damage.js';
import { spendDash, walkingRate, manaLimit, staminaLimit, shielded, dashTime, dashProtected, dashCost, healthLimit, tickSoup, heartHP, loadAbilityReserves, maxVitals, recoverMana, recoverStamina, restoreVitals, savedHealth, spend } from './vitals.js';
import { characterFor } from './characters.js';
import {
  createProfessions, readableProfessions, miningRate, practiceRate,
  noteCombat,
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
export { beds };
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
const respawnProtection=2;
export const actionTime = [swordTime, 0.55, 0.55, 0.46, 0.46];
const contact = [0.18, 0.26, 0.26, 0.15, 0.15];
const dashSpeed = 4*CELL/dashTime;
export const sparkSpeed = 300;
export const awakeningDuration = 5;
const sparkLife = 0.8;
const sparkCost = 1;
const names = {
  openDoor:'E · Открыть дверь', closeDoor:'E · Закрыть дверь',
  tree: 'Рубить',
  ore: 'Добывать',
  home: 'Отдохнуть',
  fire: 'Согреться',
  beacon: 'Зажечь маяк',
  learnSpark: 'Изучить Искру',
  studyFire: 'Изучить огонь маяка',
  studyLens: 'Изучить линзу у маяка',
  studyWaterLens: 'Изучить линзу у воды',
  grimoire:'Взять гримуар',
  blueprint: 'Открыть тайник',
  carpenter: 'Поговорить с плотником',
  plant: 'Посадить',
  pick: 'Собрать',
  growing: 'Растёт',
};
export const growth = growthFor('crop');
const growTime=(g,i)=>growthFor(g.cropKinds[i]);
export { fires };
const harvestHealth = kind => kind === 'ore' ? 2 : 3;

function makeObjects() {
  const nodes = [];
  for (const [kind, xs] of [
    ['tree', [-553, -167, -67, 447, 677, 968, 1160, 1360, 1536]],
    ['ore', [-436, -218, -96, 390, 566, 741, 1012, 1269, 1423, 1591]],
  ]) {
    for (const x of xs)
      nodes.push({ kind, x, y: ground(x), hp: harvestHealth(kind), respawn: 0, bump: 0 });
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
    hp: health('slime'),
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
    barrier:0, guarding:false, guardHeld:false, parryTime:0, guardFlash:0, parryFlash:0,
    species: characterFor(species).id,
    x: SPAWN,
    y: ground(SPAWN),
    face: 1,
    vx: 0,
    vy: 0,
    grounded: true,
    stride: 0,
    airSeconds: airCapacity,
    action: null,
    land: 0,
    hurt: 0,
    inv: 0,
    stun: 0,
    stunGuard: 0,
    conditions: null,
    tool: 0,
    shadow: 0,
    shadowCooldown: 0,
    ambush: false,
    wall: 0,
    leap: null,
    highJump: false,
    coyote: 0.09,
    buffer: 0,
    knock: 0,
    queue: 0,
    dash: 0,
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

export function supportsGrid(save) {
  // Never resume an unsupported grid as an empty map: autosave would
  // then erase the player's edits. A legacy valley may predate the grid.
  return readWorldGrid(save?.grid);
}

const sane = (x, a, b) => typeof x === 'number' && Number.isFinite(x) && x >= a && x <= b;
const valid = (xs, n, a, b) => Array.isArray(xs) && xs.length === n && xs.every((x) => sane(x, a, b));

// Optional IDs may be absent in older worlds. Never coerce a JSON object
// or array to a lookup key — it can throw or alias a real victory or gate.
const scalarId = id => id == null || typeof id === 'string' || typeof id === 'number';
function readableWorldIds(save) {
  const live=save.encounters?.live;
  return scalarId(save.rareCall?.id) &&
    (save.bossWins===undefined || Array.isArray(save.bossWins) &&
      save.bossWins.every(id=>typeof id==='string' && Object.hasOwn(bossNames,id))) &&
    // Stale rematches without a matching first win are ignored by restorePortal.
    (save.bossRematchWins===undefined || Array.isArray(save.bossRematchWins) &&
      save.bossRematchWins.every(id=>typeof id==='string')) &&
    (!Array.isArray(live) || live.every(m=>scalarId(m?.id) && scalarId(m?.zone)));
}

// Validate before loading any placement. Silently skipping a bad entry would
// permanently remove it on the next autosave. Chests have already been checked.
function readableStations(map, {workbenches, stations, chests}) {
  if (workbenches === undefined && stations === undefined) return true;
  if ((workbenches !== undefined && !Array.isArray(workbenches)) ||
      (stations !== undefined && !Array.isArray(stations))) return false;
  const seen = new Set();
  function reserve(p) {
    if (!sane(p?.x, map.west + CELL/2, map.east - CELL/2) ||
        !sane(p.y, map.top + CELL, map.bottom) || (p.x - CELL/2) % CELL || p.y % CELL) return false;
    const key = p.x + ',' + p.y;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }
  if (workbenches && !workbenches.every(reserve)) return false;
  if (!stations?.length) return true;
  for (const chest of chests ?? []) seen.add(chest.x + ',' + chest.y);
  return stations.every(s => typeof s?.item === 'string' && isStationKit(s.item) && reserve(s));
}

// A legacy save may have harvest history without a planting counter. Avoid
// reusing those keys, including after the counter reaches its exact limit.
function nextCropKey(g, bed) {
  function next() {
    g.cropSeq = g.cropSeq === Number.MAX_SAFE_INTEGER ? 1 : g.cropSeq + 1;
    return 'crop-' + bed + '-' + g.cropSeq;
  }
  let key = next();
  if (g.professions.harvested.includes(key) || g.cropKeys.includes(key)) {
    const used = new Set([...g.professions.harvested, ...g.cropKeys]);
    while (used.has(key)) key = next();
  }
  return key;
}

// Empty beds use age -1. Older saves omit seed kinds and watering flags.
function readableCrops({crops, cropKinds, watered, cropSeq, cropKeys}) {
  if (cropSeq !== undefined && (!Number.isSafeInteger(cropSeq) || cropSeq < 0)) return false;
  if (cropKeys !== undefined) {
    if (!Array.isArray(cropKeys) || cropKeys.length !== 3) return false;
    for (const [i, key] of cropKeys.entries()) {
      if (key !== null && (typeof key !== 'string' || !key || key.length > 64 ||
          cropKeys.indexOf(key) !== i)) return false;
    }
  }
  if (!Array.isArray(crops) || crops.length !== 3 ||
      (cropKinds !== undefined && (!Array.isArray(cropKinds) || cropKinds.length !== 3)) ||
      (watered !== undefined && (!Array.isArray(watered) || watered.length !== 3))) return false;
  for (let i = 0; i < crops.length; i++) {
    const kind = cropKinds === undefined ? 'crop' : cropKinds[i];
    if(kind!=='mint' && kind!=='crop')return false;
    const wet = watered === undefined ? false : watered[i];
    if (typeof wet !== 'boolean') return false;
    if (crops[i] === -1) {
      if (kind !== 'crop' || wet) return false;
    } else {
      const ripe = growthFor(kind);
      if (!ripe || !sane(crops[i], 0, ripe)) return false;
    }
  }
  return true;
}

// A missing amount is an old single coin. An explicit invalid amount cannot
// be dropped by savedTreasure or the next pickup would pay that default.
function readableDrops(map, drops) {
  if (drops === undefined) return true;
  return Array.isArray(drops) && drops.every(drop => {
    if (!sane(drop?.x, map.west, map.east) || !sane(drop.y, map.top + 8, map.bottom) ||
        (drop.coin !== undefined && typeof drop.coin !== 'boolean') ||
        (drop.spark !== undefined && typeof drop.spark !== 'boolean')) return false;
    if (!validHuntDrop(drop,mobStats)) return false;
    const saved = savedTreasure(drop);
    return saved.treasure === drop.treasure &&
      (drop.fang === undefined || !!saved.fang) &&
      (drop.coin === false ? drop.spark === true || !!saved.treasure || !!drop.loot : saved.amount === drop.amount);
  });
}

// Empty wallets and worlds from before the greed ring omit these fields.
function readableWallet({coins, coinFifths}) {
  return (coins === undefined || (Number.isSafeInteger(coins) && coins >= 0)) &&
    (coinFifths === undefined || (Number.isInteger(coinFifths) && coinFifths >= 0 && coinFifths < 5));
}

// Called after checking the version, grid and generator. Keep the menu and
// the loader in agreement without creating a game for each visible card.
export function readableProgress(save, map = save.version===1 ? valleyMap : mapBounds(save.mapSpec.size, save.mapSpec.generatorVersion),
    loadedHP = savedHealth(save), grid, waterCells, checkedDecor) {
  const ids=save.decor?.length ? new Set() : undefined;
  const regions=!map.biomeAt && save.version===2 && save.mapSpec.generatorVersion>=8 &&
    (Array.isArray(save.gates) || Array.isArray(save.miniSites) || Array.isArray(save.treasureSites))
    ? {...map,biomeAt:mapRegions(save.mapSpec.seed).biomeAt} : map;
  return Array.isArray(save.bag) && readableWallet(save) && readableDrops(map, save.coinDrops) &&
    readableRules(save.rules) && readableSpells(save) && readableProfessions(save.professions) && readableProgression(save) &&
    readableWorldIds(save) && readablePortalRewards(save) &&
    readableGates(regions,save) && readableMiniSites(regions,save) && readableVictoryLoot(save) &&
    readableTreasures(regions,save) && readableFishingLog(save) &&
    readablePlacedWood(save.placedWood, grid ?? save.grid) &&
    readableWater(map, save.water, grid ?? save.grid, grid ? map.baseAt : null, waterCells) &&
    readableChests(map, save.chests) &&
    readableStations(map, save) && readableInventory(save,ids) &&
    readableDecor(map,save,grid ?? save.grid,ids,checkedDecor) &&
    save.bag.length >= v1ResourceSlots &&
    !save.bag.slice(0, v1ResourceSlots).includes(undefined) &&
    save.bag.every((v) => sane(v, 0, maxResourceCount)) &&
    readableCrops(save) &&
    sane(save.x, map.west + 12, map.east - 12) &&
    loadedHP !== null &&
    sane(save.clock, 0, maxClock) &&
    sane(save.fruit, 0, maxResourceCount);
}

export function createGame(save, species, spec, rules) {
  return loadGame(save,species,spec,rules);
}

// The map specification and all shared data come from this same live host.
// Reuse its immutable terrain instead of generating another map at every join.
export function restoreGuestGame(host,profile) {
  const save={...profile,...sharedSnapshot(host)};
  return loadGame(save,profile.species,undefined,undefined,host);
}

function loadGame(save,species,spec,rules,host) {
  const requested = save?.version === 2 ? save.mapSpec : spec;
  const generated = requested && (host ? host.map : generateMap(requested));
  if (spec && !generated) throw new RangeError('Unsupported world parameters');
  const hero = makeHero(species);
  const g = {
    h: hero,
    rules:rulesFor(rules),
    lives: 9,
    t: 0,
    clock: 0, clockError: 0,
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
    coins: 0,
    coinDrops: [],
    shake: 0,
    stop: 0,
    slimes: makeSlimes(),
    nodes: makeObjects().concat(extraTrees(generated || valleyMap, generated && requested)),
    crops: [-1, -1, -1],
    watered: [false,false,false],
    cropKinds:['crop','crop','crop'],
    fruit: 2,
    bag: Array(v1ResourceSlots).fill(0),
    lit: false,
    knowsSpark: false,
    sparks: [],
    enemyShots: [],
    balls: [],
    spores: [],
    sporeSeeds: [],
    bursts: [],
    win: 0,
    toast: '',
    toastTime: 0,
    respawn: 0,
    effects: [],
    particles: [],
    texts: [],
    random: random(115),
    combatSeed: requested?.seed ?? 115,
    sounds: [],
    auto: 0,
    used: false,
    drop: 0,
    professions: createProfessions(),
    cropSeq: 0,
    cropKeys: [null, null, null],
  };
  const loadedGrid = save?.grid && createGrid();
  const readableGrid = readWorldGrid(save?.grid, loadedGrid);
  const legacy = save?.version === 1 && !generated && (save.grid === undefined || readableGrid);
  let loadedHP, waterCells;
  const checkedDecor=save?.decor ? [] : undefined;
  if (legacy || save?.version === 2 && generated && readableGrid) {
    loadedHP = savedHealth(save);
    if (Array.isArray(save.water)) waterCells=new Map();
    if (readableProgress(save,g.map,loadedHP,loadedGrid || g.grid,waterCells,checkedDecor)) {
      g.rules=rulesFor(save.rules);
      g.gear = restoreGear(save.gear);
      restoreFang(g,save);
      if (typeof save.equippedAncientId==='string') g.equippedAncientId=save.equippedAncientId;
      restoreScarf(g,save);
      if(Number.isSafeInteger(save.equippedBowId) && save.equippedBowId>0)g.equippedBowId=save.equippedBowId;
      if (Number.isInteger(save.workbenchKits) && sane(save.workbenchKits,0,maxResourceCount))
        g.workbenchKits = save.workbenchKits;
      if (save.workbenches) g.workbenches = save.workbenches.map(({x,y}) => ({x,y}));
      if (Number.isInteger(save.chestKits) && sane(save.chestKits,0,maxResourceCount)) g.chestKits = save.chestKits;
      g.clock = save.clock;
      if(Number.isInteger(save.combatSeed) && sane(save.combatSeed,0,0xffffffff)) g.combatSeed=save.combatSeed;
      hero.species = characterFor(save.species).id;
      if (sane(save.airSeconds,0,airCapacity)) hero.airSeconds=save.airSeconds;
      hero.conditions = copyConditions(save.conditions);
      if (hero.species==='cat') {
        g.lives=remainingLives(save.lives);
        if(sane(save.shadowCooldown,0,12)) hero.shadowCooldown=save.shadowCooldown;
      }
      hero.x = save.x;
      if (loadedGrid) g.grid = loadedGrid;
      g.coins = save.coins ?? 0;
      if (save.coinFifths) g.coinFifths = save.coinFifths;
      if (save.coinDrops) g.coinDrops = save.coinDrops.map(d => ({...savedDrop(d),vy:0}));
      if (Number.isInteger(save.dirt) && sane(save.dirt, 0, maxResourceCount)) g.dirt = save.dirt;
      if (Number.isInteger(save.ore) && sane(save.ore, 0, maxResourceCount)) g.ore = save.ore;
      if (Number.isInteger(save.rareOre) && sane(save.rareOre, 0, maxResourceCount)) g.rareOre = save.rareOre;
      settleHero(g, save.grid ? save.y : undefined);
      g.camY = cameraDepth(g, hero.y);
      g.cam = limit(hero.x - W / 2, g.map.west, g.map.east - W);
      g.fruit = save.fruit;
      g.bag = save.bag.slice();
      g.crops = save.crops.slice();
      g.watered=g.crops.map((age,i)=>age>=0 && save.watered?.[i]===true);
      g.cropKinds=g.crops.map((age,i)=>age>=0 && save.cropKinds?.[i]==='mint'?'mint':'crop');
      g.professions = restoreProfessions(save.professions);
      g.cropSeq = save.cropSeq ?? 0;
      if (save.cropKeys) g.cropKeys = save.cropKeys.slice();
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
      if (save.nodeHealth) for (const n of g.nodes) {
        const hp=save.nodeHealth[nodeKey(n)];
        if (!n.respawn && Number.isInteger(hp) && hp>0 && hp<n.hp) n.hp=hp;
      }
      if (valid(save.slimes, g.slimes.length, 0, 90))
        g.slimes.forEach((v, i) => {
          v.respawn = save.slimes[i];
        });
      g.used = true;
      g.fallen = save.fallen===true;
    }
  }
  g.chests = restoreChests(g.map, g.used ? save?.chests : null);
  g.pack = restoreInventory(g, g.used ? save?.inventory : null);
  // Inventory sync has now removed missing gear and computed the actual limits.
  if (g.used) {
    restoreBowIds(g);
    loadAbilityReserves(hero, save);
    hero.hp = min(loadedHP, healthLimit(hero));
    if (hero.hp>0 && sane(save.inv,0,respawnProtection)) hero.inv=save.inv;
  }
  if (g.used && save.stations) g.stations = save.stations.map(({x,y,item}) => ({x,y,item}));
  // Legacy solo worlds recover old discoveries from storage. A shared chest
  // may contain ingredients the current player has never acquired.
  if (host || save?.coopId) {
    const recipes={pack:g.pack,chests:[]};
    restoreRecipes(recipes,save);
    g.knownRecipes=recipes.knownRecipes;
    g.newRecipes=recipes.newRecipes;
  } else restoreRecipes(g, g.used ? save : null);
  restoreSpells(g,g.used ? save : null);
  if (g.knowsBarrier && hero.hp>0 && sane(save.barrier,0,5) && save.barrier>0) {
    hero.barrier=save.barrier;
    hero.barrierRemainder=save.barrierRemainder===.5?.5:0;
  }
  const ruin = g.map.biomeAt && landmarks(g.map,g.mapSpec.seed).ruins[0];
  g.recipeSites = {
    dyer: {x:-250,y:ground(-250)},
    tailor: {x:-216,y:ground(-216)},
    villager: {x:-184,y:ground(-184)},
    carpenter: {x:144,y:ground(144)},
    cache: ruin ? {x:ruin.x,y:g.map.ground(ruin.x)} : null,
  };
  g.workshopSites = workshopSites(g.map,g.mapSpec,g.used ? save?.workshopTimers : null);
  g.recipeSites.abandoned = abandonedWorkshop(g);
  g.modelLadder = !!(g.recipeSites.abandoned && g.used && save.modelLadder===true && !modelComplete(g));
  loadWater(g, g.used ? save : null, g.used ? waterCells : undefined);
  // Only resume a pulse if the restored landing is still in the same fluid.
  if (g.used && hero.hp>0 && (save.contactType==='lava' || save.contactType==='honey') &&
      sane(save.contactDelay,0,.5) && save.contactDelay>0 &&
      fluidAt(g,hero.x,hero.y-6)===save.contactType) {
    hero.contactType=save.contactType;
    hero.contactDelay=save.contactDelay;
  }
  restoreDecor(g, g.used ? save : null, checkedDecor);
  restoreAncientRewards(g, g.used ? save?.ancientRewards : null);
  restoreFox(g, g.used ? save : null);
  restoreMiniSites(g,g.used ? save : null);
  g.pendingCharm=!!(g.used && save.pendingCharm===true && g.h.species==='cat' && g.miniWins.has('mushroom'));
  restoreTrials(g,g.used ? save : null);
  restorePortal(g,g.used ? save : null);
  restoreVictoryLoot(g,g.used ? save : null);
  if (g.fallen) g.expedition=null;
  loadCaveLife(g,g.used ? save : null);
  resetSelection(g);
  g.fires = fires;
  loadMaterials(g,save?.placedWood);
  if (!save || g.used) startEncounters(g, save);
  loadRareCall(g,g.used ? save : null);
  loadRareShower(g,g.used ? save : null);
  placeResidents(g,g.used ? save : null);
  updateAutumnPatch(g,g.used ? save?.workshopTimers : null);
  if (!g.encounters) for (const [i,m] of g.slimes.entries()) {
    m.maxHp=enemyHealth(g,health('slime'));
    m.hp=m.maxHp;
    const wound=g.used && save.slimeWounds?.[i];
    if (!m.respawn && Number.isInteger(wound?.hp) && sane(wound.hp,1,m.maxHp)) {
      m.hp=wound.hp;
      if (sane(wound.arrowPoison,0,1)) m.arrowPoison=wound.arrowPoison;
    }
    settleSlime(g,m);
  }
  restoreScribe(g,g.used ? save : null);
  restoreBlueprint(g,g.used ? save : null);
  restoreStory(g,g.used ? save : null);
  // The circuit samples pressure immediately, including on ice and clouds.
  if (g.used && !hero.grounded) {
    hero.grounded = lakeFloor(g,hero,hero.y)===hero.y ||
      (hero.y<0 && cloudFloor(g,hero,hero.y)===hero.y);
  }
  restoreCircuit(g,g.used ? save : null);
  if (g.used && !hero.grounded) hero.coyote=0;
  if (g.used && hero.hp>0 && !g.fallen) {
    if (hero.y===save.y) restoreMotion(g,save.motion);
    g.sparks=restoreSurfaceArrows(g,save.surfaceArrows);
  }
  loadPlots(g,g.used?save?.plots:null);
  g.guide=createGuide(g.used ? save?.guide : null,'off');
  loadJourney(g,g.used ? save : null);
  loadProgress(g,g.used ? save : null);
  loadTalents(g,g.used ? save : null);
  // The first attack always ends shadow. Talent 20a adds a fifth second.
  if (g.used && hero.species==='cat' && hero.hp>0 && sane(save.shadow,0,catSkills.shadowDuration(hero)) &&
      save.shadow>0 && save.shadow<=hero.shadowCooldown) {
    hero.shadow=save.shadow;
    hero.ambush=true;
  }
  if(host)g.guest=true;
  restoreRaccoon(g,g.used ? save : null);
  restoreWolves(g,g.used ? save : null);
  restoreTreasures(g,g.used ? save : null);
  restoreFishingLog(g,g.used ? save : null);
  if(!g.used)addFishingPools(g);
  return g;
}
function savedDrop(drop) {
  const {x,y,coin,spark}=drop;
  const hunt=drop.loot ? {source:drop.source,loot:drop.loot.map(({item,count})=>({item,count}))} : {};
  return {x,y,...hunt,...savedTreasure(drop),...(coin === false && {coin:false}),...(spark === true && {spark:true})};
}
function landing(g,d) {
  const x=d.x+(d.item==='bed'?CELL:CELL/2), y=d.y+CELL;
  if (blocked(g,x,y) || filled(g,x,y-1) || filled(g,x,y-CELL-1) ||
      vertical(g,{x,y},y)!==y) return null;
  return {x,y};
}

export function useFurnishing(g,source,destination) {
  if (!g.decor.includes(source) || g.respawn>0 || g.noclip || g.h.hp<=0 || g.h.grab ||
      Math.hypot(source.x+8-g.h.x,source.y+8-g.h.y+16)>3*CELL) return false;
  if (source.item==='bed') {
    if (!landing(g,source)) return false;
    g.bed=source;
    tell(g,'Место возрождения · Кровать');
    return true;
  }
  if (source.item!=='teleporter' || destination===source || !g.decor.includes(destination) ||
      destination.item!=='teleporter') return false;
  const point=landing(g,destination);
  if (!point) return false;
  Object.assign(g.h,point,{vx:0,vy:0,grounded:true,climbing:false,dash:0,wall:0,leap:null,
    highJump:false,queue:0,action:null,buffer:0,coyote:0,knock:0});
  g.drop=0;
  g.cam=limit(point.x-W/2,g.map.west,g.map.east-W);
  g.camY=cameraDepth(g,point.y);
  fx(g,'poof',point.x,point.y);
  return true;
}

// Match partial harvests by location, independent of generator array order.
const nodeKey = n => n.kind+':'+n.x+':'+n.y;
function harvestDelta(nodes) {
  const timers=[],treeTimers={};
  let nodeHealth;
  for (const n of nodes) {
    if (!n.style) timers.push(n.respawn);
    else if (n.respawn>0) treeTimers[n.x]=n.respawn;
    if (!n.respawn && n.hp>0 && n.hp<harvestHealth(n.kind))
      (nodeHealth??={})[nodeKey(n)]=n.hp;
  }
  return {timers,treeTimers,...(nodeHealth && {nodeHealth})};
}

function saveMotion(g) {
  const {h}=g;
  if (g.noclip || h.hp<=0 || g.respawn>0) return;
  const airborne=!g.expedition && !h.grounded;
  if (!airborne && !h.dash) return;
  return {face:h.face,...(h.dash>0 && {dash:h.dash}),
    ...(airborne && {vx:h.vx,vy:h.vy,...(g.drop>0 && {drop:g.drop}),
      ...(h.leap!=null && {leap:h.leap,highJump:h.highJump})})};
}

function restoreMotion(g,motion) {
  const {h,map}=g;
  if (motion?.face!==1 && motion?.face!==-1) return;
  if (sane(motion.dash,0,dashTime) && motion.dash>0 && (!g.expedition || g.expedition.portal.biome)) {
    h.dash=motion.dash;
    h.face=motion.face;
  }
  if (g.expedition || h.grounded || !sane(motion.vx,-dashSpeed,dashSpeed) ||
      !sane(motion.vy,-512,Math.sqrt(2*696*(map.bottom-map.top))+696*STEP)) return;
  h.face=motion.face;
  h.vx=motion.vx;
  h.vy=motion.vy;
  if (sane(motion.drop,0,.22)) g.drop=motion.drop;
  if (h.species==='rabbit' && sane(motion.leap,map.top+32,map.bottom)) {
    h.leap=motion.leap;
    h.highJump=motion.highJump===true;
  }
}

function restoreSurfaceArrows(g,raw) {
  if (!Array.isArray(raw)) return [];
  const shots=[],map=g.map;
  // An arrow can fly beyond the map boundary before its lifetime expires.
  const margin=2*sparkLife*sparkSpeed;
  for (const a of raw.slice(0,Math.ceil(2*sparkLife/STEP))) {
    if (a?.kind!=='arrow' && a?.kind!=='poisonArrow') continue;
    const {x,y,dx,dy,age,kind,charged,fromShadow,power,protectedOrigin}=a;
    const lifetime=charged ? 2*sparkLife : sparkLife;
    if (!sane(x,map.west-margin,map.east+margin) || !sane(y,map.top-margin,map.bottom+margin) ||
        !Number.isFinite(dx) || !Number.isFinite(dy) || abs(Math.hypot(dx,dy)-1)>1e-8 ||
        !sane(age,0,lifetime) || age>=lifetime || typeof protectedOrigin!=='boolean' ||
        (charged!==undefined && (charged!==true || kind!=='arrow')) ||
        (fromShadow!==undefined && (fromShadow!==true || g.h.species!=='cat')) ||
        power!==(charged?2:1)*(fromShadow?3:1)) continue;
    shots.push({x,y,dx,dy,age,kind,power,protectedOrigin,...(charged && {charged}),...(fromShadow && {fromShadow})});
  }
  return shots;
}

// Guests and the host use the same character format. Capturing another player
// must never serialize the terrain, encounters, shared storage or other heroes.
export function playerSnapshot(g) {
  const { h } = g;
  const motion=saveMotion(g);
  const inventory = inventoryDelta(g);
  const spawn = h.hp<=0 && g.bed ? landing(g,g.bed) : null;
  const rested = h.hp>0 ? h : {...h};
  if (rested!==h) clearEffects(rested);
  return {
    species: h.species,
    ...(motion && {motion}),
    ...(g.guide?.enabledBefore ? {guide:saveGuide(g)} : {}),
    ...journeyDelta(g),
    // An absent record means a legacy save. Its loader infers XP from world
    // milestones, even if a different player achieved them.
    ...(g.coopId && !g.progression.events.length ? {progression:{xp:0,points:0,events:[]}} : progressDelta(g)),
    ...talentDelta(g),
    ...(h.species==='cat' ? {lives:g.lives,shadowCooldown:h.hp>0?h.shadowCooldown:0,
      ...(h.hp>0 && h.ambush && h.shadow>0 && {shadow:h.shadow})} : {}),
    ...(h.hp>0 && (h.contactType==='lava' || h.contactType==='honey') &&
      {contactType:h.contactType,contactDelay:h.contactDelay}),
    ...(h.hp>0 && h.airSeconds<airCapacity && {airSeconds:h.airSeconds}),
    ...fangDelta(g),
    ...(g.equippedAncientId && {equippedAncientId:g.equippedAncientId}),
    ...scarfDelta(g),
    ...journalDelta(g),
    x: h.hp > 0 ? (g.noclip?.x ?? h.x) : (spawn?.x ?? SPAWN),
    y: h.hp > 0 ? (g.noclip?.y ?? h.y) : (spawn?.y ?? ground(SPAWN)),
    dirt: g.dirt,
    ...(g.workbenchKits && {workbenchKits:g.workbenchKits}),
    ...deathSave(g),
    ...saveFox(g),
    ...recipeDelta(g),
    ...raccoonDelta(g),
    ...blueprintDelta(g),
    ...(g.bed && {bed:{x:g.bed.x,y:g.bed.y}}),
    ...(g.keeperNoteRead && {keeperNoteRead:true}),
    ...(g.chestKits && {chestKits:g.chestKits}),
    ...(Object.keys(g.gear).length && {gear:{...g.gear}}),
    ...(g.equippedBowId && {equippedBowId:g.equippedBowId}),
    ...(g.coinFifths && {coinFifths:g.coinFifths}),
    ...(g.coins && {coins:g.coins}),
    ...(g.rareOre ? { rareOre: g.rareOre } : {}),
    ...(g.ore ? { ore: g.ore } : {}),
    hp: g.fallen ? 0 : h.hp || healthLimit(rested),
    // A save during the respawn delay already places the hero at home.
    ...(!g.fallen && (g.respawn>0 || h.inv>0) && {inv:g.respawn>0 ? respawnProtection : h.inv}),
    hpUnit: 'hp',
    ...(h.hp > 0 && saveEffects(h)),
    ...(h.hp>0 && h.barrier>0 && {barrier:h.barrier,
      ...(h.barrierRemainder===.5 && {barrierRemainder:.5})}),
    ...(h.hp > 0 && h.conditions && {conditions: copyConditions(h.conditions)}),
    mana: h.hp > 0 ? h.mana : manaLimit(rested),
    manaRecovery: h.hp > 0 ? h.manaRecovery : 0,
    staminaRecovery: h.hp > 0 ? h.staminaRecovery : 0,
    stamina: h.hp > 0 ? h.stamina : staminaLimit(rested),
    knowsSpark: g.knowsSpark,
    ...spellDelta(g),
    ...fishingDelta(g),
    ...trialDelta(g),
    ...wolfDelta(g),
    ...(g.pendingCharm && {pendingCharm:true}),
    bag: g.bag.slice(),
    ...(inventory && {inventory}),
    fruit: g.fruit,
    professions: serializeProfessions(g.professions),
  };
}

function sharedSnapshot(g) {
  const {h}=g;
  const arrows=g.sparks.filter(a=>!projectileOwner.has(a) && (a.kind==='arrow' || a.kind==='poisonArrow'));
  return {
    ...(g.mapSpec ? { version: 2, mapSpec: { ...g.mapSpec } } : { version: 1 }),
    ...(arrows.length && h.hp>0 && {surfaceArrows:arrows.map(a=>({...a}))}),
    clock: g.clock,
    ...rareCallDelta(g),
    ...rareShowerDelta(g),
    ...(g.water && {water:Array.from(g.water.cells.values(), p=>[...p])}),
    combatSeed: g.combatSeed,
    grid: serializeGrid(g.grid),
    ...(g.materials.wood.size && {placedWood:Object.fromEntries(g.materials.wood)}),
    ...(g.workbenches.length && {workbenches:g.workbenches.map(w=>({...w}))}),
    ...ruleDelta(g),
    ...chestDelta(g),
    ...decorDelta(g,false),
    ...ancientRewardsDelta(g),
    ...scribeDelta(g),
    ...finaleDelta(g),
    ...circuitDelta(g),
    ...(g.modelLadder && {modelLadder:true}),
    ...workshopDelta(g),
    ...(g.stations.length && {stations:g.stations.map(s=>({...s}))}),
    ...(g.coinDrops.length && {coinDrops:g.coinDrops.map(savedDrop)}),
    lit: g.lit,
    ...portalDelta(g),
    ...miniDelta(g),
    ...victoryLootDelta(g),
    ...treasureDelta(g),
    ...caveLifeDelta(g),
    crops: g.crops.slice(),
    ...(g.plots.length && {plots:g.plots.map(p=>({...p}))}),
    ...(g.watered.some(Boolean) && {watered:g.watered.slice()}),
    ...(g.cropKinds.includes('mint') && {cropKinds:g.cropKinds.slice()}),
    cropSeq: g.cropSeq,
    cropKeys: g.cropKeys.slice(),
    ...harvestDelta(g.nodes),
    ...(g.encounters ? {encounters:saveEncounters(g)} : {slimes:g.slimes.map(m=>max(0,m.respawn))}),
    ...(!g.encounters && g.slimes.some(m=>!m.respawn && m.hp<m.maxHp) &&
      {slimeWounds:g.slimes.map(m=>!m.respawn && m.hp<m.maxHp ? {hp:m.hp,arrowPoison:m.arrowPoison} : null)}),
  };
}

export function snapshot(g) {
  return {...sharedSnapshot(g),...playerSnapshot(g)};
}

export const ready = (g) =>
  BEACON_ITEMS.every((id) => {
    const count = itemCount(g.bag, id);
    return Number.isFinite(count) && count >= 1;
  });
export const time = (g) => minutesAt(g.clock);
export const dark = (g) => {
  if(eclipseActive(g) && underOpenSky(g))return .92;
  const m = mod(time(g), 1440);
  return m < 500 ? limit((500 - m) / 155) : limit((m - 1100) / 165);
};
export function promptFor(g, tool = -1) {
  if(tool===-1){
    const marker=nearbySign(g);
    if(marker)return {...marker,type:'miniSign',label:miniSignLabel(g,marker),slot:3};
    const portal=portalPrompt(g);
    if(portal)return {...nearbyPortal(g),type:'portal',label:'E · '+portal,slot:3};
    const chest=nearbyTreasure(g);
    if(chest)return {...chest,type:'treasure',label:'E · '+treasurePrompt(g,chest.id),slot:3};
  }
  const h = g.h;
  const kind=activeTool(g)?.kind;
  let best = null,
    dist = 1000;
  function candidate(type, x, y, range, entity, slot) {
    if (tool !== -1 && slot !== tool) return;
    if (slot===1 && (kind==='hammer' || (kind==='shovel' && entity?.item!=='sand'))) return;
    const d = abs(x - h.x);
    if (d > range || abs(y - h.y) > 30 || dist <= d) return;
    // Only reachable contenders need an equipment search or a terrain check.
    if ((slot===1 && onDisplay(g,'pickaxe')) || (slot===2 && onDisplay(g,'axe'))) return;
    if (type==='fire' && entity && blocked(g,x,entity.y+8,4,4)) return;
    dist = d;
    best = { type, x, y, entity, slot, label: entity?.gate ? names[type].replace('дверь','калитку') : names[type] ?? entity?.label };
  }
  for (const n of g.nodes) if (n.respawn <= 0) candidate(n.kind, n.x, n.y, 39, n, n.kind === 'ore' ? 1 : 2);
  if (best?.type==='tree') {
    const hint=requiredAxe(g,best.entity.style);
    if (hint) best.label=best.hint=hint;
  }
  for (let i = 0; i < 3; i++) {
    const age = g.crops[i];
    candidate(age < 0 ? 'plant' : age >= growTime(g,i) ? 'pick' : 'growing', beds[i], ground(beds[i]), 23, i, 3);
  }
  if(best?.type==='plant'){
    const seed=kindForSeed(quickItem(g,g.quickSlot));
    if(seed?.id==='mint') {
      best.mint=true;
      best.label='Посадить мяту';
    } else if(seed) best.label=best.hint='Для цветов сделай грядку мотыгой';
  }
  for(const p of g.plots??[]) {
    if(!reachesPlot(g,p.x,p.y))continue;
    candidate('plot',p.x,p.y,30,p,3);
    if(best?.entity===p)Object.assign(best,plotPrompt(g,p),{cropKey:p.key});
  }
  for (const site of g.workshopSites) {
    const rock = site.item==='sand' || site.item==='crystal';
    if (site.cooldown>0 || (!rock && tool!==-1) || abs(site.y-h.y)>12 || abs(site.x-h.x)>18) continue;
    if (blocked(g,site.x,site.y,4,12)) continue;
    candidate('workshop',site.x,site.y,18,site,rock?1:3);
  }
  if (tool === -1) {
    const control = circuitPrompt(g);
    if (control) return control;
    const nearby = nearbyDoor(g);
    const door = wiredDoor(g,nearby) ? null : nearby;
    if (door && (h.face === sign(door.x+CELL/2-h.x) || abs(door.x+CELL/2-h.x) <= 14)) {
      const type = door.open ? 'closeDoor' : 'openDoor';
      return { type, x:door.x+CELL/2, y:door.y+CELL, entity:door, slot:3, label:door.gate ? names[type].replace('дверь','калитку') : names[type] };
    }
    if (door) candidate(door.open ? 'closeDoor' : 'openDoor',door.x+CELL/2,door.y+CELL,24,door,3);
    if (!g.lit || !g.knowsSpark)
      candidate(g.lit ? 'learnSpark' : 'beacon', BEACON, ground(BEACON), 38, null, 3);
    else if (!g.knownRecipes.has('R120') && abs(h.x-BEACON)<=38 && stockCount(g,'lens'))
      candidate('studyLens', BEACON, ground(BEACON), 38, null, 3);
    else if (!g.knownRecipes.has('R157'))
      candidate('studyFire', BEACON, ground(BEACON), 38, null, 3);
    else if (canCompleteFinale(g))
      candidate('storyFinale', BEACON, ground(BEACON), 38, {label:'Снять затмение'}, 3);
    const { carpenter, cache } = g.recipeSites;
    if (cache && !g.knownRecipes.has('R153')) candidate('blueprint',cache.x,cache.y,24,null,3);
    else if(cache && g.knowsSpark && !g.grimoire) candidate('grimoire',cache.x,cache.y,24,null,3);
    yardTargets(g,candidate);
    villageTargets(g,candidate);
    villageTradeTargets(g,candidate);
    tailorTarget(g,candidate);
    storyTargets(g,candidate);
    candidate('carpenter',carpenter.x,carpenter.y,19,null,3);
    candidate('home', 109, ground(109), 23, null, 4);
    for (const d of g.decor) if (d.item==='campfire')
      candidate('fire',d.x+8,d.y+CELL,25,d,4);
    for (const x of fires) candidate('fire', x, ground(x), 25, null, 4);
    const scribe=scribePrompt(g);
    if (scribe && abs(h.x-scribe.x)<=dist) return scribe;
    if (!best && g.water && (!g.knownRecipes.has('R110') || !g.knownRecipes.has('R115')) && stockCount(g,'lens')) {
      for (const x of [h.x,h.x-CELL,h.x+CELL])
        for (const y of [h.y-6,h.y+1])
          if (wet(g,x,y)) candidate('studyWaterLens',x,y,CELL,null,3);
    }
    return beaconMenuTarget(g,best) ?? best;
  }
  return best;
}
export function tell(g, str, d = 1.6) {
  if(str==='В рюкзаке нет места')guideEvent(g,'full');
  g.toast = str;
  g.toastTime = d;
}
function fx(g, id, x, y, dir = 1) {
  const effect={ id, x, y, dir, t: 0 };
  g.effects.push(effect);
  return effect;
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
function gain(g, id, x, y, species) {
  if (!addStock(g, id, 1, species)) {
    tell(g, 'В рюкзаке нет места');
    return;
  }
  number(g, x, y - 37, '+1 ' + itemName(id));
  fx(g, 'loot', x, y + 8);
  sound(g, 'loot');
  if (ready(g) && !g.lit) tell(g, g.h.x < BEACON ? 'К маяку  >' : '<  К маяку', 3);
  return true;
}
function damageMob(g,m,y,dir,power,...args) {
  damageHP(g,m,y,dir,Math.round(power*strikeHP),...args);
}
function swordHP(m,power,h) {
  return swordDamage(m,power*strikeHP,h);
}
function damageHP(g, m, y, dir, power, swingHit, impactX=g.h.x,type) {
  m.hitAt = g.t;
  if(m===g.miniBoss) {
    const before=g.coins;
    const prize=damageMini(g,m,power);
    mobImpact(g,m,y,dir,power,power,swingHit,impactX);
    fx(g,m.hp?'hit':'poof',m.x,y,dir);
    sound(g,'hit');
    if(power>0)m.damagedAt=g.t;
    combatNumber(g,m.x,y-44,power,type==='poison'?'periodic':swingHit?.critical?'critical':'normal');
    if(!m.hp){
      noteForestWin(g,m,y);
      wolfVictory(g,m);
      victoryHeal(g);
      let summary=(swingHit?.counter?'Контратака · ':'')+'Победа · +'+(g.coins-before)+' монет';
      if(m.biome==='mushroom' && g.h.species==='cat'){
        g.pendingCharm=!addStock(g,'catCharm',1);
        summary+=g.pendingCharm?' · Кошачий оберег ждёт места':' · Кошачий оберег в рюкзаке';
      }
      tell(g,prize?[summary,prize.items,prize.hint].join('\n'):summary,4);
    }
    return prize;
  }
  const raw=power;
  power=eliteIncoming(m,typedDamage(m,power,type));
  switch(m.id) {
    case 'centipede': power=hunterDamage(m,power,impactX);break;
    case 'golem': power=heavyDamage(m,power);break;
    case 'snail': power=snailDamage(m,power);break;
    case 'crab': power=armorDamage(m,power,impactX);break;
    case 'stump': power=forestDamage(m,power);break;
    default: power=shellDamage(m,power);
  }
  const armored=mobImpact(g,m,y,dir,raw,power,swingHit,impactX);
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
  const kind=type==='poison'?'periodic':!power || armored?'armor':swingHit?.critical?'critical':'normal';
  combatNumber(g,m.x,y-mobBarOffset(m)-16,power,kind);
  if (m.hp <= 0) {
    m.respawn = 24;
    fx(g, 'poof', m.x, y);
    if(m.id==='puffball') lastBurst(g,m);
    if(m.id==='hound') lostHound(g,m);
    wolfVictory(g,m);
    noteForestWin(g,m,y);
    recordDefeat(g,m,y);
    rememberSlime(g,m);
    award(g,'enemy',m.id ?? 'slime');
    if (g.h.species==='fox' && g.wisps<wispLimit) g.wisps++;
    const spark = (!m.id || m.id==='slime') && !gain(g, 'spark', m.x, y);
    victoryHeal(g);
    if(m.id==='mimic') g.coinDrops.push(mimicDrop(g,m.x,y));
    else {
      const heavy=mobStats[m.id]?.heavy;
      const amount=coinReward(g,m,heavy);
      const hunt=huntDrop(g.combatSeed,m.id ?? 'slime',heavy,m.modifiers?.length);
      g.coinDrops.push({x:m.x,y,vy:0,amount,...hunt,...(spark && {spark:true})});
    }
    chips(g, m.x, y - 13, ['9cfdf8', 'ffc644', 'ec89ff'], 15);
  }
}
function canFinish(g,m) {
  return m!==g.miniBoss && !m.elite && m.hp>0 && m.hp*5<=m.maxHp;
}

function inSwordReach(g,h,m,down,bite=false,bonus=reachBonus(activeWeapon(h))) {
  const d=(m.x-h.x)*h.face, y=m.y-hop(m);
  const extra=eliteSize(m)-1;
  const close=down ? abs(d)<=20+13*extra && y>h.y && y-h.y<=59+bonus :
    d>=(bite?0:-13-13*extra) && d<=(bite?118:59+bonus)+13*extra && abs(y-10-(h.y-17))<=31+23*extra;
  return close && !(m.respawn>0 || m.ai?.buried || mobProtected(g,h.x) || mobProtected(g,m.x)) &&
    mobLineOfSight(g,h.x,h.y-16,m.x,y-10);
}

function specialSword(g) {
  const h=g.h;
  if(h.guarding || h.action || h.dash || h.charge || h.hurt>=.16 || h.stun || h.grab || !holdsTool(g,'sword') || onDisplay(g,'sword'))return;
  const ancient=activeAncient(h);
  if(ancient===dawnThread || ancient===hollowStar) {
    const message=ancient===dawnThread ? formDawnBridge(g) :
      swapAncientSpell(g,(cast,origin,destination)=>castSpark(g,cast,false,{origin,destination}));
    if(message)tell(g,message);
    return;
  }
  const counter=h.counterUntil>=g.t-1e-9;
  if(!counter && !g.slimes.some(m=>canFinish(g,m) && inSwordReach(g,h,m,false)))return;
  h.queue=0;
  h.comboLeft=0;
  h.action=swing(g);
  if(counter){
    delete h.counterUntil;
    h.action.counter=true;
    h.action.power*=2;
  }else h.action.finish=true;
}

function hurtMobs(g, h, swingHit) {
  const move=swingHit.fangMove;
  if (move==='pull') {
    if (h.fangTier!==6) return;
    const target=combatTargets(g).filter(m=>m!==g.miniBoss && !m.elite && m.hp>0 &&
      (m.x-h.x)*h.face>16 && inSwordReach(g,h,m,false))
      .sort((a,b)=>abs(a.x-h.x)-abs(b.x-h.x))[0];
    if (target) {
      target.x=horizontal(g,target,h.x+16*h.face,slimeWidth,slimeHeight);
      target.knock=0;
      target.hurt=.23;
    }
    return;
  }
  if (move==='bite' && h.fangTier!==5) return;
  let mark;
  for (const m of combatTargets(g)) {
    if(!inSwordReach(g,h,m,swingHit.down,move==='bite',swingHit.reach) || (swingHit.finish && !canFinish(g,m)))continue;
    const y=m.y-hop(m);
    if (parrySword(m)) {
      parryImpact(g,m,-h.face);
      continue;
    }
    const ambush=m!==g.miniBoss && ambushReady(m,h);
    const hit=ambush && !swingHit.critical ? {...swingHit,critical:true,power:swingHit.power*1.75,poise:swingHit.poise+1} : swingHit;
    if (vulnerable(m,mobStats[m.id])) {
      m.knock = h.face * 129;
      m.hurt = 0.23;
    }
    g.stop = 0.061;
    const previousHP=m.hp;
    const damage=swingHit.finish ? m.hp : foxStrike(g,m,hit,swordHP);
    const type=move || swingHit.finish?undefined:swingHit.damageType;
    const prize=damageHP(g,m,y,h.face,damage,hit,h.x,type);
    if(swingHit.ancient===dawnThread && previousHP>0 && (!mark || abs(m.x-h.x)<abs(mark.x-h.x)))
      mark={x:m.x,y:y-10};
    if(m.hp<previousHP)catSkills.refund(h,swingHit);
    if(ambush)h.sneaking=false;
    if(m.hp<previousHP){
      const healed=m.hp<=0 && hungerHeal(h);
      if(healed)heroNumber(g,healed,'heal');
      if (swingHit.fangStrike && h.fangTier===6 && previousHP<m.maxHp && !h.pullCooldown) h.maw=2;
      wolfHit(g,m);
      noteCombat(g.professions);
      if(!prize && (swingHit.counter || swingHit.finish))tell(g,swingHit.counter?'Контратака':'Добивание');
      if(swingHit.finish)break;
    }
    if(swingHit.strong && m.hp>0) m.knock=h.face*270;
  }
  recordAncientStrike(g,swingHit,mark);
}
function echoStrike(g,origin,stroke) {
  const anchor={...origin,face:stroke.face};
  for(const m of combatTargets(g)) {
    if(m.hp<=0 || !inSwordReach(g,anchor,m,stroke.down,false,stroke.reach))continue;
    if(parrySword(m)) { parryImpact(g,m,-stroke.face); continue; }
    damageHP(g,m,m.y-hop(m),stroke.face,swordHP(m,stroke.power),null,origin.x,stroke.damageType);
  }
}
// Keep ownership outside the replicated projectile and outside the save.
const projectileOwner=new WeakMap();
const poisonOwner=new WeakMap();
function castSpark(g, { x: aimX, y: aimY, kind='spark' },charged=false,{origin=g.h,destination=g.h,record=false}={}) {
  const {h}=g;
  let cast=false;
  function onCast() {
    cast=true;
    if(record)recordAncientSpell(g,{kind,x:aimX,y:aimY});
  }
  if(kind==='earth') {
    const message=raiseSpikes(g,aimX,aimY,origin,onCast,destination);
    if(message) tell(g,message);
    return cast;
  }
  if(['summon','target','barrier','heal'].includes(kind)) {
    const message=useSpell(g,{kind,x:aimX,y:aimY},origin,onCast,origin!==h);
    if(message) tell(g,message);
    return cast;
  }
  if(!Number.isFinite(aimX) || !Number.isFinite(aimY)) return;
  if(kind==='arrow' || kind==='poisonArrow') {
    const error=spendArrow(g,kind,charged);
    if(error)return tell(g,error);
    if(h.bowSeries===3)tell(g,'Z Z V · Две стрелы и яд');
    if(!selectedBow(g).durability)tell(g,'Лук изношен · B у верстака');
  } else if(kind==='ice') {
    const result=payForIce(g);
    if(result!=='cast') {
      if(result) tell(g,result);
      return cast;
    }
  } else if(kind==='wind' ? !g.knowsWind : kind!=='spark' || !g.knowsSpark) return;
  else if (!payForSpell(g, kind==='spark'?sparkCost:2)) {
    tell(g, 'Не хватает маны');
    return;
  }
  if(kind==='spark'||kind==='ice'||kind==='wind') {
    onCast();
    if (kind!=='ice') observeSpell(g,kind);
  }
  const x = origin.x;
  const y = origin.y - 16;
  const dx = aimX - x;
  const dy = aimY - y;
  const length = Math.hypot(dx, dy);
  const multiplier=charged || kind==='ice' ? 2 : kind==='spark' && g.trials.spark?.learned ? 1.25 : 1;
  const shot={x,y,...(kind!=='spark' && {kind}),protectedOrigin:mobProtected(g,x),
    ...(h.ambush && h.shadow>0 && {fromShadow:true}),
    ...(charged && {charged:true}),power:attackPower(h)*multiplier,
    dx:length?dx/length:origin.face,dy:length?dy/length:0,age:0};
  if(g.guest)projectileOwner.set(shot,g);
  g.sparks.push(shot);
  if(kind==='spark' && record)guideEvent(g,'cast');
  g.used = true;
  return cast;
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
function crossesGround(g, spark, distance) {
  const { x, y, dx, dy } = spark;
  const steps = Math.max(1, Math.ceil(distance));
  for (let i = 0; i <= steps; i++) {
    const d = distance * i / steps;
    if ((g.mapSpec || y + dy * d >= 0) && solid(g, x + dx * d, y + dy * d)) {
      leaveSparkLight(g,spark,d);
      return true;
    }
  }
  return false;
}
function tickSparks(host, dt) {
  host.sparks = host.sparks.filter((spark) => {
    const g=projectileOwner.get(spark) ?? host;
    if(g!==host && !host.guests?.has(g))return false;
    const lifetime=spark.charged ? 2*sparkLife : sparkLife;
    const distance = sparkSpeed * min(dt, lifetime - spark.age);
    let impact = distance;
    let hit = null;
    let hitY;
    for (const slime of combatTargets(g)) {
      if (slime.hp<=0 || slime.respawn > 0 || slime.ai?.buried) continue;
      const y = slime.y - hop(slime);
      const contact = slimeContact(spark, slime.x, y, impact, eliteSize(slime));
      if (contact === Infinity || (hit && contact >= impact)) continue;
      impact = contact;
      hit = slime;
      hitY = y;
    }
    if (crossesGround(g, spark, impact)) return false;
    if (hit) {
      leaveSparkLight(g,spark,impact);
      if (!spark.protectedOrigin && !mobProtected(g,hit.x)) {
        if(spark.kind==='wind') {
          pushWind(g,hit,spark.dx);
          return false;
        }
        const before=hit.hp;
        // Enemy saves use integer HP. Carry fractions between successful impacts.
        let power=spark.power;
        if(!spark.kind && !Number.isInteger(power)){
          power+=g.fireRemainder;
          g.fireRemainder=power-Math.floor(power);
          power=Math.floor(power);
        }
        const type=spark.kind==='ice'?'cold':!spark.kind?'fire':undefined;
        damageMob(g,hit,hitY,sign(spark.dx)||1,power,null,spark.x+spark.dx*impact,type);
        if(hit.hp<before)catSkills.refund(g.h,spark);
        if(hit.hp<before) {
          wolfHit(g,hit);
          if(spark.kind==='arrow' || spark.kind==='poisonArrow')noteCombat(g.professions);
          if(spark.kind==='ice') {hit.chill=1.5;hit.chillRate=g.trials.ice?.learned ? .5 : .6;}
          if(spark.kind==='poisonArrow' && hit.hp>0) {
            hit.arrowPoison=1;
            if(g.guest)poisonOwner.set(hit,g);
            else poisonOwner.delete(hit);
          }
          if(!spark.kind && g.knowsSpark && g.sparkHits<10) {
            g.sparkHits=Math.min(10,g.sparkHits+1);
            if(g.sparkHits===10 && !g.knowsIce && g.grimoire) tell(g,'Практика завершена · гримуар L');
          }
        }
      }
      return false;
    }
    spark.x += spark.dx * distance;
    spark.y += spark.dy * distance;
    spark.age += dt;
    return spark.age + 1e-8 < lifetime;
  });
}
function dash(g, h) {
  if (!spendDash(h)) {
    tell(g, 'Не хватает выносливости');
    return;
  }
  leaveDecoy(g);
  h.dash = dashTime;
  h.knock = 0;
  chips(g, h.x, h.y - 4, ['9cd883', 'cffb97', 'fff3a5'], 12);
  sound(g, 'step');
}
function canPlaceHeld(g, block) {
  const item=heldMaterial(g);
  return item && !buckets.includes(item) &&
    (block.slot===undefined || block.slot===placementSlot(g)) &&
    (Object.hasOwn(houseParts,block.material) ? houseParts[block.material] : block.material)===item;
}

export function talkingTo(g,role) {
  return !g.noclip && !g.expedition && !g.fallen && g.respawn<=0 && g.h.hp>0 &&
    !!role && speaker(promptFor(g))===role;
}

export function residentService(g,role) {
  if(talkingTo(g,role))interact(g,g.h,{target:promptFor(g),tool:3});
}

function interact(g, h, a) {
  const target = a.target;
  if ((a.tool===1 || a.tool===2) && activeTool(g)!==a.seriesTool) return;
  if (a.block) {
    if (a.block.place) {
      if (!canPlaceHeld(g,a.block)) return;
    } else if (h.tool!==1) return;
    if (a.furniture && decorAt(g,a.block.x,a.block.y)!==a.furniture) return;
    const result = editBlock(g, a.block);
    if (!result) return;
    const { x, y, material, place } = result;
    if (result.refund !== false || place) number(g, x + CELL / 2, y - 6, (place ? '-1 ' : '+1 ') + itemName(material));
    fx(g, 'chip', x + CELL / 2, y + CELL / 2, h.face);
    sound(g, 'mine');
    if (!place) alertMobs(g, x + CELL / 2, y + CELL / 2);
    return;
  }
  if (a.tool === 0) {
    if(a.ancient && a.ancient!==activeAncient(h))return;
    if(a.heavy && a.ancient)releaseAncientCharge(g,a);
    hurtMobs(g, h, a);
    if(g.catCopies)catSkills.repeatSwing(g,a,combatTargets(g),inSwordReach,damageHP);
    return;
  }
  if (!target) {
    if (a.tool === 4) {
      if (h.hp >= healthLimit(h)) tell(g, 'Здоровье полное');
      else if (removeStock(g, 'apple', 1)) {
        const gain=min(healthLimit(h)-h.hp,2*heartHP);
        h.hp+=gain;
        heroNumber(g,gain,'heal');
        sound(g, 'eat');
        fx(g, 'loot', h.x, h.y);
      } else tell(g, 'Нет яблок');
    } else if (a.seriesTool?.kind==='shovel') tell(g,'Подойди к песку');
    else if (a.seriesTool?.kind==='hammer') tell(g,'Выбери мебель');
    else tell(g, ['', 'Подойди к камню', 'Подойди к дереву', 'Грядки у дома'][a.tool]);
    return;
  }
  const { type, x, y, entity: n } = target;
  if (abs(h.x - x) > 46 || abs(y - h.y) > 39) return;
  if(a.talk) {
    const role=speaker(target);
    if(talkingTo(g,role)) g.openDialogue=role;
    return;
  }
  switch (type) {
    case 'yard':
      tell(g,visitYard(g,n)+settleResidents(g),3);
      return;
    case 'scribe':
      tell(g,useScribe(g,n),3);
      return;
    case 'circuit':
      if (useCircuit(g,n)) sound(g,'click');
      return;
    case 'openDoor':
    case 'closeDoor':
      if (wiredDoor(g,n)) return;
      if (toggleDoor(g,n)) sound(g,'click');
      else tell(g,'Освободи проход');
      return;
    case 'tree':
    case 'ore': {
      const woody = type === 'tree';
      if (n.respawn > 0 || (woody && requiredAxe(g,n.style))) return;
      const item = woody ? 'wood' : 'stone';
      const species = woody ? n.style ?? 'valley' : undefined;
      if (n.hp === 1 && !stockRoom(g, item, species)) {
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
        if (gain(g, item, x, y, species)) {
          if (woody) noteWoodcut(g.professions);
          else noteMining(g.professions);
        }
        n.respawn = 52;
        fx(g, 'poof', x, y);
      }
      break;
    }
    case 'till':
      tell(g,reachesPlot(g,x,y)?till(g,target):'Нужна свободная земля перед тобой');
      break;
    case 'plot': {
      if(!reachesPlot(g,x,y))break;
      const message=tend(g,target,nextCropKey);
      if(message)tell(g,message);
      break;
    }
    case 'plant':
      if(target.hint){tell(g,target.hint);break;}
      if(g.crops[n]>=0 || (target.mint && !removeStock(g,'mintSeeds',1)))break;
      g.cropKinds[n]=target.mint?'mint':'crop';
      g.watered[n]=false;
      g.crops[n] = 0;
      g.cropKeys[n] = nextCropKey(g, n);
      chips(g, x, y, ['794142', 'd89841', 'ced843']);
      sound(g, 'plant');
      break;
    case 'pick': {
      if(g.crops[n]<growTime(g,n))break;
      const mint=g.cropKinds[n]==='mint';
      if (!canAddStock(g, mint?{mint:1}:{apple:1, crop:1})) {
        tell(g, 'В рюкзаке нет места');
        break;
      }
      g.watered[n]=false;
      g.crops[n] = -1;
      g.cropKinds[n]='crop';
      if(!mint)addStock(g, 'apple', 1);
      if (gain(g, mint?'mint':'crop', x, y)) noteHarvest(g.professions, g.cropKeys[n] || 'crop-' + n + '-legacy');
      g.cropKeys[n] = null;
      break;
    }
    case 'growing':
      tell(g, 'Ещё ' + remainingSeconds((growTime(g,n) - g.crops[n])/practiceRate(g.professions,'farming')) + ' с');
      break;
    case 'home':
    case 'fire': {
      if(type==='fire' && n && (!g.decor.includes(n) || n.item!=='campfire')) return;
      const previous=h.hp;
      restoreVitals(h);
      heroNumber(g,h.hp-previous,'heal');
      fx(g, 'loot', h.x, h.y);
      tell(g, 'Запасы восстановлены');
      sound(g, 'eat');
      break;
    }
    case 'workshop':
      if (abs(h.y-y)<=12 && abs(h.x-x)<=22 && !blocked(g,x,y,4,12)) tell(g,useWorkshopSite(g,n)+settleResidents(g),3);
      break;
    case 'keeperNote': {
      const note=readKeeperNote(g);
      if (note) tell(g,note,7);
      break;
    }
    case 'grimoire':
      if(g.knowsSpark && !g.grimoire) {
        g.grimoire=true;
        tell(g,'Найден гримуар · открыть L',3);
        sound(g,'loot');
      }
      break;
    case 'blueprint':
      if (learnRecipe(g,'R153')) tell(g,'Чертёж изучен · Мощение');
      break;
    case 'villageTrade': {
      const here=promptFor(g);
      if (here?.type==='villageTrade' && here.entity.role===n.role) g.openVillageTrade=n.role;
      break;
    }
    case 'tailor':
      if (canVisitTailor(g)) g.openTailor=true;
      break;
    case 'waypost':
    case 'dyeBush':
    case 'modelLadder':
    case 'dyer':
    case 'villager':
    case 'abandoned':
      if (abs(h.x-x)<=22 && abs(h.y-y)<=12 && !blocked(g,x,y,4,12)) tell(g,visitVillage(g,type)+settleResidents(g),type==='villager'?6:3);
      break;
    case 'carpenter':
      if (!g.workbenches.length) tell(g,'Кто опять грыз морковь? Поставь верстак у дома',3);
      else if (learnRecipe(g,'R150')) tell(g,'Пора спасать огород! Изучен забор'+settleResidents(g),3);
      else tell(g,'Плотник · На забор нужны доски и гвозди',3);
      break;
    case 'studyWaterLens':
      if (abs(x-h.x)<=CELL && abs(y-h.y)<=CELL && wet(g,x,y) && stockCount(g,'lens')) {
        learnRecipe(g,'R110');
        learnRecipe(g,'R115');
        tell(g,'Изучены кольцо росы и амулет прилива',3);
      }
      break;
    case 'beaconMenu':
      if (promptFor(g)?.type==='beaconMenu')g.openBeaconMenu=true;
      break;
    case 'studyLens':
      if(g.lit && stockCount(g,'lens') && learnRecipe(g,'R120'))tell(g,'Изучена линза-маяк',3);
      break;
    case 'storyFinale':
      if (completeFinale(g)) {
        tell(g,'Затмение снято · Маяк снова ведёт путников\nОставшиеся порталы ждут тебя',8);
        sound(g,'win');
      }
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
        award(g,'beacon');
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

function oreRate(g) {
  return miningRate(g.professions)*(1+(g.h.jewels?.mining??0)/100);
}
function begin(g, input) {
  const h = g.h;
  if (input.dash) {
    h.queue = 0;
    if (!swapDecoy(g)) dash(g, h);
    return;
  }
  if (input.shovel && input.shovel!==activeTool(g)) { h.queue=0; return; }
  if (input.block?.place) {
    h.queue=0;
    if (!canPlaceHeld(g,input.block)) return;
    h.face=sign(input.block.x-h.x) || h.face;
    const block={...input.block,slot:placementSlot(g)};
    h.action={t:0,tool:placementTool,block,face:h.face};
    return;
  }
  if (h.tool===placementTool && !input.use && !input.slash) { h.queue=0; return; }
  const seriesTool=activeTool(g);
  const miningTool=seriesTool?.tool===1 ? seriesTool.item : 'pickaxe';
  if (input.block && h.tool===1 && (!holdsTool(g,miningTool) || onDisplay(g,miningTool))) { h.queue=0; return; }
  if (input.block && h.tool === 1) {
    h.queue = 0;
    h.face = sign(input.block.x - h.x) || h.face;
    const target=!input.block.place && blockTarget(g,input.block);
    if (seriesTool?.kind==='shovel' || (seriesTool?.kind==='hammer' && !furnitureTarget(target))) return;
    const ore=target?.ok && (ORES.includes(target.material) || ['ore','rareOre'].includes(target.material));
    if (!target?.ok) return;
    const mine=!target.decor && !target.finish;
    h.action = { t: 0, tool: 1, block: input.block, face: h.face, seriesTool,
      mining:mine ? { material:target.material, second:false, progress:0 } : null,
      rate:(ore?oreRate(g):1)*workRate(seriesTool,target) };
    if (seriesTool?.kind==='hammer') h.action.furniture=decorAt(g,target.x,target.y);
    return;
  }
  if(h.tool===bowTool && !input.slash && !input.use){
    h.queue=0;
    castSpark(g,{kind:'arrow',x:input.bowAim?.x??input.aim??h.x+h.face*96,y:input.bowAim?.y??h.y-16});
    return;
  }
  let active = input.slash ? 0 : h.tool;
  const hoe=active===3 && !input.use && quickItem(g,g.quickSlot)==='hoe';
  const target = hoe ? hoeTarget(g,sign(input.aim-h.x)||h.face,!!input.down)
    : input.use ? promptFor(g) : active > 0 && active < 4 ? promptFor(g, active) : null;
  if (input.use && !target) {
    if (h.queue > 0) tell(g, 'Подойди ближе');
    h.queue = 0;
    return;
  }
  if (target) {
    if (target.type==='tree' && target.hint) {
      h.queue=0;
      guideEvent(g,'tree',target);
      tell(g,target.hint);
      return;
    }
    active = target.slot;
    if (abs(target.x - h.x) > 2) h.face = sign(target.x - h.x);
  } else if (input.aim != null) h.face = sign(input.aim - h.x) || h.face;
  const tool=['sword',miningTool,'axe'][active];
  if (tool && (!holdsTool(g,tool) || onDisplay(g,tool))) { h.queue=0; return; }
  h.action = active===0 ? swing(g) : { t:0,tool:active,target,face:h.face,power:1 };
  if(input.talk && speaker(target)) h.action.talk=true;
  if (active===1 || active===2) {
    h.action.seriesTool=activeTool(g);
    h.action.rate=workRate(h.action.seriesTool,target);
    if(target?.type==='tree')h.action.rate*=practiceRate(g.professions,'woodcutting')*(1+(h.jewels?.woodcut??0)/100);
  }
  if (input.slash && h.action.fangStrike && h.fangTier===6 && h.maw>0 && !input.down) {
    h.action.fangMove='pull';
    h.maw=0;
    h.pullCooldown=8;
  }
  if(input.slash && input.down && !h.grounded && h.vy>0 && !h.climbing)h.action.down=true;
  h.queue = 0;
}
function queueAction(h, { use, talk, aim, bowAim, slash, down, dash, block, shovel }) {
  h.queue = 0.14;
  h.waiting = { use, talk, aim, bowAim, slash, down, dash, block, shovel };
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
    const result = rabbitBurrow(g, !!input.down, burrow);
    if (result === 'preview') tell(g,'Подкоп · R ещё раз для подтверждения');
    else if (result) {
      sound(g,'mine');
      fx(g,'chip',h.x+(input.down?0:h.face*CELL),h.y);
    } else tell(g,'Здесь подкоп невозможен');
  }
  g.drop = max(0, g.drop - dt);
  h.land = max(0, h.land - dt);
  h.hurt = max(0, h.hurt - dt);
  h.inv = h.inv <= dt + 1e-9 ? 0 : h.inv - dt;
  const swimming = wet(g,h.x,h.y-6);
  h.sneaking=!!input.sneak && h.grounded && !swimming && !h.dash && !input.dash && !input.jump && !h.hurt && !h.guarding;
  const climbDirection = +!!input.down - +!!input.up;
  const onLadder = ladderAtHero(g, h, !!input.down || h.climbing);
  if (!onLadder) h.climbing = false;
  if (onLadder && climbDirection && !h.dash && h.hurt < .16) h.climbing = true;
  const copiedJump = !!g.raccoonJump;
  if (copiedJump) { delete g.raccoonJump; h.climbing=false; h.buffer=.14; }
  if (input.jump && !(input.up && onLadder)) {
    if (h.climbing) h.coyote = .09;
    h.buffer = 0.14; h.climbing = false;
  }
  if (h.climbing) { h.buffer = 0; h.coyote = 0; }
  if (h.grounded) h.coyote = 0.09;
  h.coyote = max(0, h.coyote - dt);
  const wall = h.wall && !h.grounded && horizontal(g,h,h.x+h.wall)!==h.x+h.wall ? h.wall : 0;
  if (copiedJump || (h.buffer > 0 && (h.coyote > 0 || wall || swimming) && h.hurt < 0.16)) {
    if (wall) {
      catSkills.rebound(h,wall);
      h.vx=-wall*180;
      h.face=-wall;
    }
    if (h.species==='rabbit') h.leap=h.y;
    h.vy = copiedJump ? -Math.sqrt(2*696*3*CELL) : swimming ? -190 : jumpVelocity(h,-282);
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
  h.comboLeft=countdown(h.comboLeft||0,dt);
  if(input.dash && canCancelSwing(h.action) && h.stamina>=dashCost && h.hurt<.16) {
    h.action=null;h.combo=0;
  }
  if(input.dash && h.charge) { h.charge=0;h.chargeBlocked=true; }
  if(h.guarding) input={...input,charge:false,press:false,attack:false,slash:false,use:false,block:null};
  if(input.bite && h.fangTier===5) {
    if (h.biteCooldown) tell(g,'Оскал · ещё '+remainingSeconds(h.biteCooldown)+' с');
    else startBite(g);
  }
  if(input.special)specialSword(g);
  if(chargeWeapon(g,input.charge && (h.tool===bowTool || holdsTool(g,'sword')),dt)){
    const aim=input.bowAim??{x:h.x+h.face*96,y:h.y-16};
    castSpark(g,{kind:'arrow',x:aim.x,y:aim.y},true);
    input={...input,press:false,attack:false,slash:false};
  }
  if (!h.charge && (input.press || input.dash || input.block)) queueAction(h, input);
  const repeat =
    input.slash || (input.attack && h.tool <= 2) || (input.use && [1, 2].includes(promptFor(g)?.slot));
  if (!h.charge && !h.action && !h.dash && h.hurt < 0.16 && (h.queue > 0 || repeat)) {
    begin(g, h.queue > 0 ? h.waiting : input);
  }
  h.queue = max(0, h.queue - dt);
  const a = h.action;
  if (a) {
    const was = a.t;
    const rate=a.tool===0 ? attackRate(h)*rageRate(g)*gloveRate(h) :
      (a.target?.type==='ore' ? oreRate(g) : 1)*(a.rate??1);
    a.t += dt*rate;
    if (a.tool === 0 && was < 0.12 && a.t >= 0.12) {
      if(!a.down)a.sweep=fx(g, 'slash', h.x, h.y + 5, h.face);
      sound(g, 'swing');
    }
    // The PixelFX crescent reaches contact at .06, the blade at .18.
    // Follow the attack clock through fatigue, frenzy and hit stop.
    if(a.sweep){
      a.sweep.t=a.t-.12;
      if(was<.26){
        a.sweep.x=h.x;
        a.sweep.y=h.y+5;
        a.sweep.dir=h.face;
      }
    }
    // Place on the upswing: the feet have cleared the cell before the
    // jump carries the hero beyond the reach of a normal pick strike.
    const key = a.block?.place ? 0.12 : contact[a.tool];
    if (a.mining) {
      const target=blockTarget(g,a.block);
      if (!target?.ok || target.material!==a.mining.material || h.tool!==1 || activeTool(g)!==a.seriesTool) {
        h.action=null;
      } else {
        const cycle=actionTime[1];
        a.mining.progress=((a.mining.second ? cycle : 0)+a.t)/(cycle+key);
        if (was < key && a.t >= key) {
          if (a.mining.second) {
            interact(g,h,a);
            h.action=null;
          } else {
            fx(g,'chip',target.x+CELL/2,target.y+CELL/2,h.face);
            sound(g,'mine');
          }
        }
        if (a.t>=cycle) {
          a.t-=cycle;
          a.mining.second=true;
        }
      }
    } else if (was < key && a.t >= key) interact(g, h, a);
    if (a.t >= (a.tool===0 ? swingDuration(a) : a.tool===placementTool ? 0.55 : actionTime[a.tool])) {
      if(a.tool===0) h.comboLeft=.8;
      h.action = null;
    }
  }
  if (h.dash > 0) h.vx = h.face * dashSpeed * min(1,h.dash/dt);
  else {
    const accel = !h.grounded ? 602 : !dir && (icyFloor(g) || lakeFloor(g,h,h.y)===h.y) ? 160 : 960;
    let speed = 0;
    if (dir) {
      const waterRate = fluidAt(g,h.x,h.y-6)==='honey' ? .45 : submerged(g,h) ? .48 : swimming ? .62 : 1;
      const running = !a && h.grounded && !h.guarding && !h.sneaking && !h.climbing && !h.dash &&
        waterRate===1 && !fluidAt(g,h.x,h.y-1) && !icyFloor(g) && lakeFloor(g,h,h.y)!==h.y;
      speed = dir * (h.guarding || h.sneaking ? .5 : 1) * waterRate * movementRate(h) * (a ? (a.tool === 0 ? 78 : 39) : runSpeed*walkingRate(h,h.grounded)*foxSpeed(g)*(running?practiceRate(g.professions,'athletics'):1));
    }
    h.vx += limit(speed - h.vx, -accel * dt, accel * dt);
    if (h.hurt > 0.14) h.vx = 0;
  }
  let nx = limit(h.x + (h.vx + h.knock) * dt + catSkills.extraTravel(h,dt), g.map.west + 12, g.map.east - 12);
  h.knock *= Math.exp(-dt * 9.5);
  const freeX = walkGround(g, h, nx);
  h.wall=catSkills.holdWall(h,wall,dir,input,dt,jumped,freeX);
  if (freeX !== nx) {
    if (h.species==='cat' && !h.grounded && !h.dash && dir===sign(nx-h.x) && h.vy>=0 && !input.down)
      h.wall=dir;
    nx = freeX;
    h.vx = 0;
    h.knock = 0;
  }
  const prevX = h.x;
  h.x = nx;
  followBridge(g,prevX,blocked);
  if (swimming) {
    h.stride += Math.hypot(h.x-prevX,h.vy*dt)/strideLength;
  } else if (h.grounded) {
    const last = Math.floor(h.stride * 2);
    h.stride += (abs(h.vx) * dt) / strideLength;
    if (!h.sneaking && last !== Math.floor(h.stride * 2)) {
      chips(g, h.x - h.face * 4, h.y - 1, ['fbdb96', 'bfb13b'], 3, 24);
      sound(g, 'step');
      if (dir && !a && !h.dash && h.x !== prevX) alertMobs(g, h.x, h.y);
    }
  }
  if(h.dash>0) {
    h.dash=max(0,h.dash-dt);
    if(h.dash<1e-9) { h.dash=0; h.vx=0; }
  }
  if (h.climbing && !ladderAtHero(g, h, true)) h.climbing = false;
  h.vy = h.climbing ? climbDirection * 76 : h.wall ? 0 : swimming ? min(54,h.vy+390*dt*rabbitGravity(g)) : h.vy+696*dt*rabbitGravity(g);
  let old = h.y;
  const nextY = old + h.vy * dt;
  let bottom = vertical(g, h, nextY, 6, 32, g.drop > 0);
  if(h.vy>=0)bottom=min(bottom,lakeFloor(g,h,nextY));
  if (g.drop <= 0 && h.vy >= 0 && old < 0) bottom = min(bottom,cloudFloor(g,h,nextY));
  if (g.drop<=0 && h.vy>=0) bottom=min(bottom,transportFloor(g,h,nextY),landOnBridge(g,nextY));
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
      rabbitQuake(g);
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
    if (Math.hypot(x - m.x, y - (m.y - hop(m))) <= hearingCells(g,m) * CELL)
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
const restingDrops = new WeakMap();

function moveDrop(g, drop, dt, revision) {
  const prior = drop.vy === 0 && restingDrops.get(drop);
  if (prior && prior.revision === revision && prior.map === g.map &&
      prior.x === drop.x && prior.y === drop.y) return;
  const y = drop.y;
  // A block placed over a drop should leave it on the new surface.
  while (drop.y >= g.map.top + CELL + 8 && blocked(g,drop.x,drop.y,4,8))
    drop.y = Math.floor((drop.y - 1) / CELL) * CELL;
  drop.vy = min(320, drop.vy + 600 * dt);
  const next = drop.y + drop.vy * dt;
  const floor = vertical(g,drop,next,4,8);
  drop.y = min(next,floor);
  if (drop.y === floor) drop.vy = 0;
  // Wait for a stationary step so a landing inside a block still gets corrected.
  if (drop.y === floor && drop.y === y)
    restingDrops.set(drop, {revision, map:g.map, x:drop.x, y});
}

function tickDrops(g, dt) {
  if (!g.coinDrops.length) return;
  const h = g.h, revision = gridRevision(g.grid);
  g.coinDrops = g.coinDrops.filter(drop => {
    if (dt) moveDrop(g,drop,dt,revision);
    if (g.noclip || g.respawn > 0 || h.hp <= 0) return true;
    const dx=abs(h.x-drop.x), dy=abs(h.y-16-(drop.y-4));
    if (dx>18 || dy>20) {
      const extra=h.jewels?.magnet;
      if (!extra || dx>18+extra || dy>20+extra || !mobLineOfSight(g,h.x,h.y-16,drop.x,drop.y-4)) return true;
    }
    if (drop.coin !== false && g.coins < Number.MAX_SAFE_INTEGER) {
      drop.coin = false;
      const paid=enemyCoins(g,drop.amount??1);
      delete drop.amount;
      number(g,drop.x,drop.y - 25,paid===1?'+1 монета':'+'+paid+' мон.','ffcb62');
      sound(g,'loot');
    }
    if (drop.spark && stockRoom(g, 'spark') && gain(g, 'spark', drop.x, drop.y)) delete drop.spark;
    if(drop.fang) {
      const slot=g.pack.cells.indexOf(null);
      if(slot>=0 && canReceiveStack(g,drop.fang) &&
          !g.chests.some(chest=>chest.slots.some(c=>c?.instanceId===drop.fang.instanceId))) {
        g.pack.cells[slot]=drop.fang;
        number(g,drop.x,drop.y-37,'+1 '+itemName(drop.treasure));
        sound(g,'loot');
        fx(g,'loot',drop.x,drop.y+8);
        delete drop.fang;
        delete drop.treasure;
      }
    } else if(drop.treasure && stockRoom(g,drop.treasure) && gain(g,drop.treasure,drop.x,drop.y)) delete drop.treasure;
    if (drop.loot) {
      let line=0;
      drop.loot=drop.loot.filter(stack=>{
        const moved=addStock(g,stack.item,stack.count);
        if (!moved) return true;
        const rare=stack.item.startsWith('trophy-');
        number(g,drop.x,drop.y-49-line++*12,'+'+moved+' '+itemName(stack.item),rare?'ffbe73':'a4e6cc');
        if (rare) tell(g,'Редкая добыча · '+itemName(stack.item),3);
        stack.count-=moved;
        return stack.count>0;
      });
      if (line) {
        sound(g,'loot');
        fx(g,'loot',drop.x,drop.y+8);
      }
      if (!drop.loot.length) {
        delete drop.loot;
        delete drop.source;
      }
    }
    return drop.coin !== false || drop.spark === true || !!drop.treasure || !!drop.loot;
  });
}

// Check sight from the top of the jumping slime, above a single step.
function slimeSight(g,m) {
  return mobLineOfSight(g,m.x,m.y-hop(m)-slimeHeight,g.h.x,g.h.y-slimeHeight);
}

// Effects expire in real simulation time, even while the target moves slowly.
function enemyStep(g,m,elapsed) {
  const chilled=m.chill>0 ? m.chillRate??.6 : 1;
  const dt=elapsed*Math.min(chilled,threadSlows(g,m) ? .6 : 1);
  if(m.chill>0)m.chill=countdown(m.chill,elapsed);
  if(m.hp>0 && m.arrowPoison>0) {
    m.arrowPoison=countdown(m.arrowPoison,elapsed);
    if(!m.arrowPoison) {
      const shooter=poisonOwner.get(m);
      if(!shooter || g.guests?.has(shooter))damageMob(shooter??g,m,m.y-hop(m),1,1,null,m.x,'poison');
      poisonOwner.delete(m);
    }
  }
  return dt;
}

function tickMobs(g, elapsed, night) {
  // The pack and individual attacks share a target snapshot only while a
  // decoy exists. Otherwise all enemies use the real hero directly.
  const targets=g.guests?.size ? new Map() : null;
  const views = (targets || g.decoys.length) ? new Map() : null;
  if (views) for (const m of g.slimes)
    if (m.hp>0 && !(m.respawn>0)) {
      let target=g;
      if (targets) {
        const distance=p=>p.h.hp<=0 ? Infinity : (p.h.x-m.x)**2+(p.h.y-m.y)**2;
        for (const guest of g.guests) {
          if (guest.h.grab?.mob===m) { target=guest; break; }
          if (g.h.grab?.mob!==m && distance(guest)<distance(target))target=guest;
        }
        targets.set(m,target);
      }
      views.set(m,lureView(target,m,night));
    }
  coordinatePack(g,night,elapsed,views);
  for (let m of g.slimes) {
    if (m.respawn > 0) {
      m.respawn = countdown(m.respawn, elapsed);
      if (m.respawn === 0) {
        Object.assign(m, { x: m.home, damagedAt:undefined, lastCombatAt:undefined, hp: enemyHealth(g,health('slime')), hurt: 0, knock: 0, freeze: 0,chill:0,arrowPoison:0,swordRemainder:0 });
        settleSlime(g, m);
      }
      continue;
    }
    const dt=enemyStep(g,m,elapsed);
    if (m.hp<=0) continue;
    const targetGame=targets?.get(m) ?? g, h=targetGame.h;
    if (h.grab?.mob===m) {
      m.knock=0;
      m.hurt=max(0,m.hurt-dt);
      continue;
    }
    const beforeHeal=m.hp;
    const stunned=m.freeze>0 || m.stun>0;
    const view=views?.get(m) ?? g;
    if (m.id && m.id!=='slime') {
      const attack=tickMob(view,m,dt,night);
      if(m.hp>beforeHeal)combatNumber(g,m.x,m.y-mobBarOffset(m)-16,m.hp-beforeHeal,'heal');
      updateSporeBoost(g,m);
      if (!stunned && !m.ai?.buried) hitHero(targetGame,m,view===targetGame && attack);
      continue;
    }
    const previousPhase = m.phase;
    if(!stunned) m.splat=max(0,(m.splat||0)-dt);
    const body = { x: m.x, y: m.y - hop(m) };
    m.freeze=max(0,m.freeze-dt);
    m.hurt = max(0, m.hurt - dt);
    const dx = view.h.x - m.x;
    const sense = m.packSense ?? updateMobPerception(view,m,dt,night,{lineOfSight:slimeSight,feetY:body.y});
    const awake = sense.visible;
    // Night shortens preparation only. The physical jump keeps its duration.
    const preparing = awake && m.grounded && m.phase <= takeoff;
    const tempo=preparing ? (m.hp<(m.maxHp??health('slime')) ? 1.35 : 1)*eliteTempo(m)/sense.reaction : 1;
    if (!stunned) m.phase = mod(m.phase + dt*tempo, 1.8);
    const repelled = g.lit && abs(m.x - BEACON) < 82;
    if (repelled || awake) m.heard = null;
    healMobOutOfCombat(m,dt,m.maxHp??health('slime'));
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
      awake ? sign(planHop(dx,view.h.vx)) : abs(target-m.x)>7 ? sign(target-m.x) : 0;
    if (m.grounded && previousPhase <= takeoff) {
      m.hopVx=awake && !holding ? planHop(dx,view.h.vx) : direction*36;
      m.hopVx*=eliteSpeed(m);
      if(awake && !holding && eliteDodge(m,view.h,g.t)) m.hopVx=(Math.sign(m.x-view.h.x)||1)*110;
      const reach = abs(m.hopVx)*flight;
      const landing = { x:body.x + direction*(reach-slimeWidth), y:body.y };
      m.waiting = !repelled && (wallAhead(g,body,direction) ||
        (direction!==0 && dropAhead(g,landing,direction)));
      if (patrol && m.waiting) m.patrolDir*=-1;
    }
    if (awake && (m.waiting || abs(dx)<8 && view.h.y<body.y-34))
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
    if (!stunned) hitHero(targetGame,m,attack);
  }
  separatePack(g,views);
}

// Resolve one source once. Only the attack consumes its per-swing hit marker.
// Touching a live body remains dangerous between swings and during recoil.
function hitHero(g,m,attack) {
  const h=g.h;
  if (g.noclip || h.shadow>0 || h.inv>0 || dashProtected(h) || h.hp<=0 ||
      mobProtected(g,h.x) || mobProtected(g,m.x)) return;
  if (m.parriedUntil>g.t+1e-9) return;
  const dx=h.x-m.x, feet=m.y-hop(m);
  if (!attack && (abs(dx)>=6+slimeWidth*eliteSize(m) || h.y<=feet-slimeHeight*eliteSize(m) || h.y-32>=feet)) return;
  if(!mobLineOfSight(g,m.x,feet-8,h.x,h.y-16)) return;
  applyHit(g,m,attack,dx,ordinaryPower(m.id??'slime'));
}

// A launched projectile is independent of its source, including after death or concealment.
function shotHit(g,p) {
  const h=g.h;
  if (h.inv>0 || dashProtected(h) || mobProtected(g,h.x)) return;
  if (p.kind==='feather') applyCondition(h,'frost');
  if (p.kind==='mud') applyCondition(h,'slow');
  if (p.kind==='venom' || p.kind==='venomArc') applyCondition(h,'poison');
  const power=p.kind==='ball'?mobStats.scarab.damage:p.kind==='rock'?mobStats.golem.damage:1;
  applyHit(g,null,true,p.vx,shotPower(p.kind)*power*(p.eliteDamage??1));
}

// Keep HP integral while splitting odd hits evenly over the barrier lifetime.

function applyHit(g,m,attack,dx,base=heartHP) {
  const h=g.h;
  const stats=mobStats[m?.id];
  const heavySting=attack && m?.id==='scorpion' && m.ai?.venomMove==='sting' && m.ai.venomHeavy;
  const enragedBite=attack && m?.id==='mimic' && m.hp<(m.maxHp??health('mimic'))*.3 && m.ai?.mimicMove==='bite';
  const damage=(stats?.damage ?? 1)*base*eliteDamage(g,m)*sporeRate(m)*(heavySting || enragedBite?1.5:1);
  if(h.charge) {h.charge=0;h.chargeBlocked=true;}
  const staminaBefore=h.stamina;
  const loss=defend(g,m,stats,attack,dx,(attack?damage:damage/2)*bloodMoonPower(g));
  if(!loss) {
    if(m && h.parrySpark && g.knowsSpark) {
      h.parrySpark=false;
      castSpark(g,{x:m.x,y:m.y-hop(m)-10},false,{record:true});
    }
    return;
  }
  // A parry returned above. A failed guard spends less than the full cost.
  const blockedWithShield=h.seriesShield && staminaBefore-h.stamina===guardCost;
  const taken=foxGuard(g,shielded(h,loss));
  h.hp=max(0,h.hp-taken);
  if(taken>0) {
    heroNumber(g,taken);
    g.heroHitAt=g.t;
    if(heavySting || (attack && stats?.heavy))g.shake=.13;
  }
  if (attack) {
    if (m) m.didHit=true;
    if (m?.id==='bat' && m.ai?.frostAirMove==='wave') applyCondition(h,'slow');
    if (m && ((m.id==='scorpion' && m.ai?.venomMove==='sting') ||
        (m.id==='centipede' && m.ai?.hunterMove==='jaws'))) applyCondition(h,'poison');
    if(m && (m.id!=='boar' || !m.ai?.move || m.ai.move==='charge') &&
       (m.id!=='doll' || m.ai?.move==='overhead')) stunHero(h,stats);
    h.hurt=0.27;
    if(!h.action?.heavy) h.action=null;
  }
  // Integrated with the existing drag and gravity at 120 Hz: 17 or 40 px, 6.5 px up.
  const push=blockedWithShield ? (9-h.seriesShield.tier)/10 : 1;
  h.knock=(sign(dx) || -h.face)*(heavySting || (attack && stats?.heavy) ? 365 : 155)*push;
  h.vy=attack && m?.id==='boar' && m.ai?.move==='uppercut' ? -220 : -98;
  if(attack && m?.id==='ibex' && m.ai?.heavyMove==='horn') h.vy=-190;
  h.grounded=false;
  h.inv=0.7;
  if (attack && (m?.id==='leech' || m?.ai?.move==='grab') && h.hp>0 && beginGrab(g,m)) {
    m.warning=m.attacking=false;
    m.ai.state='recover';
    m.ai.time=0;
    tell(g,'Захват · Два прыжка или два удара',2);
  }
  sound(g, 'hurt');
  chips(g, h.x, h.y - 19, ['ffae8b', 'ff6d67', 'fff9e0'], 8);
  resolveDefeat(g);
}
function drainHero(g,m) {
  const h=g.h;
  const loss=min(h.hp,shielded(h,incomingDamage(h,enemyDamage(g,1))));
  h.hp-=loss;
  if(loss>0)g.heroHitAt=g.t;
  heroNumber(g,loss,'periodic');
  const gain=min(loss,(m.maxHp??enemyHealth(g,health(m.id)))-m.hp);
  if (gain>0) {
    m.hp+=gain;
    combatNumber(g,m.x,m.y-mobBarOffset(m)-16,gain,'heal');
  }
  resolveDefeat(g);
}
function resolveDefeat(g) {
  const h=g.h;
  const result=resolveDeath(g);
  if (!result) return;
  releaseGrab(g);
  if (result==='fox') {
    fx(g,'falseTrail',h.x,h.y-16);
    tell(g,'Возрождение · Лисий огонь');
  } else if (result==='cat') {
    tell(g,'Девять жизней · Осталось '+g.lives);
  } else {
    h.conditions=null;
    for (const enemy of g.slimes) enemy.observation=null;
    g.spirit=null;
    g.decoys.length=0;
    delete g.ancient;
    g.expedition=null;
    g.noclip=null;
    delete g.openTailor;
    h.vx=0;
    tell(g,g.fallen?'Герой погиб навсегда':'Возвращение домой',1.25);
  }
}
const finales={fox:foxFinal,wolf:wolfFinal,raccoon:raccoonFinal,cat:catSkills.ultimate,rabbit:rabbitFinal};
export function tick(g, dt, input = {}) {
  const j=g.fallen ? null : g.journey;
  const previous=g.expedition;
  if (j) {
    if (g.noclip || dt!==STEP) j.assisted=true;
    if (dt===STEP) j[j.activity]++;
  }
  const alive=g.h.hp>0;
  simulate(g,dt,input);
  if(alive && g.h.hp<=0)guideEvent(g,'death');
  tickGuide(g,dt);
  followTrails(g);
  expireYardQuote(g);
  if (j) noteJourney(g,previous);
}

function finishPlayerStep(g,hpBefore) {
  if(g.h.hp<hpBefore)wolfHurt(g,hpBefore-g.h.hp);
  if(g.pendingCharm && addStock(g,'catCharm',1)) {
    g.pendingCharm=false;
    tell(g,'Кошачий оберег в рюкзаке');
  }
}

function simulate(g, dt, input) {
  if (g.fallen) return;
  if (g.h.hp<=0 && g.respawn<=0) {
    resolveDefeat(g);
    if (g.h.hp<=0) return;
  }
  if (g.stop<=0 && g.ultimateCooldown>0) {
    g.ultimateCooldown-=dt;
    if (g.ultimateCooldown<1e-8) g.ultimateCooldown=0;
  }
  if (!input.use) g.miniUseRefused=false;
  if (!g.miniUseRefused && g.h.hp>0 && !g.expedition && g.stop<=0 && !(g.h.stun>0) &&
      !g.h.action && !g.h.dash && input.press && input.use) {
    if (enterPortal(g)) return;
    const summon=summonMini(g);
    if (summon===true) return;
    const chest=!summon && nearbyTreasure(g);
    if(chest){
      openTreasure(g,chest.id);
      input={...input,press:false,use:false};
    }
    if (summon) {
      tell(g,summon,3);
      g.miniUseRefused=true;
    }
  }
  // Holding E after an unsuccessful summon must not activate a different target.
  if (g.miniUseRefused)
    input={...input,use:false,press:input.press && (input.attack || input.slash)};
  if (g.stop<=0 && g.respawn<=0) tickStun(g.h,dt);
  if (g.h.stun>0 && !g.noclip) input={};
  if (g.stop<=0 && g.h.species==='cat') catSkills.tickCat(g,dt);
  if (g.stop<=0 && g.h.shadowCooldown>0) {
    g.h.shadowCooldown-=dt;
    if(g.h.shadowCooldown<1e-8) g.h.shadowCooldown=0;
  }
  if (g.h.shadow>0 && g.stop<=0) {
    g.h.shadow-=dt;
    if (g.h.shadow<1e-8) { g.h.shadow=0; g.h.ambush=false; }
  }
  if (!g.noclip && input.ability && g.h.species==='cat' && g.h.hp>0 && g.respawn<=0 &&
      !g.h.shadowCooldown && !g.h.shadow && !g.h.action && !g.h.dash && g.h.hurt<=0) {
    g.h.shadow=catSkills.shadowDuration(g.h);
    g.h.shadowCooldown=12;
    g.h.ambush=true;
    g.used=true;
    tell(g,'Теневая походка');
  }
  if(g.stop<=0)tickFang(g.h,dt);
  if(g.stop<=0) tickRaccoon(g,dt);
  if(g.stop<=0 && g.h.barrier>0) g.h.barrier=g.h.barrier<=dt+1e-9?0:g.h.barrier-dt;
  if(g.expedition) {
    g.fishing=null;
    const h=g.h;
    tickSoup(h,dt);
    recoverMana(h,dt);
    recoverStamina(h,dt);
    h.inv=max(0,h.inv-dt);
    h.hurt=max(0,h.hurt-dt);
    const s=g.expedition;
    if(s.combatTexts?.length)s.combatTexts=advanceTexts(s.combatTexts,dt);
    const loss=shielded(h,tickConditions(h,dt));
    h.hp=max(0,h.hp-loss);
    if(loss>0) {
      heroNumber(g,loss,'periodic');
      g.heroHitAt=g.t;
    }
    if(h.hp>0)tickExpedition(g,input,dt);
    if(h.hp<=0) resolveDefeat(g);
    return;
  }
  if (!g.noclip && input.cast && g.h.hp > 0 && g.respawn <= 0 &&
      !(g.h.charge && (input.cast.kind==='arrow' || input.cast.kind==='poisonArrow'))) castSpark(g,input.cast,false,{record:true});
  if (g.stop > 0) {
    if (!g.noclip && input.dash) queueAction(g.h, input);
    g.stop -= dt;
    return;
  }
  if (!g.guest) g.t += dt;
  if(g.spikes && (g.spikes.remaining-=dt)<1e-8) g.spikes=null;
  if (input.special || input.guard || input.ability || input.block || input.left || input.right || input.jump || input.press || input.use || input.attack || input.slash || input.dash)
    g.used = true;
  if (!g.guest) advanceEnvironment(g,dt);
  g.toastTime -= dt;
  if (g.recipeNotice > 0) g.recipeNotice -= dt;
  if (!g.guest) g.win = max(0, g.win - dt);
  g.shake = max(0, g.shake - dt);
  if (g.respawn > 0) {
    g.fishing=null;
    g.respawn = countdown(g.respawn, dt);
    if (g.respawn === 0) {
      clearEffects(g.h);
      Object.assign(g.h, makeHero(g.h.species), { inv:respawnProtection, charge:0, chargeBlocked:false,
        contactDelay:0, contactType:null, combo:0, comboLeft:0, waiting:null });
      restoreVitals(g.h);
      resetSelection(g);
      const spawn=g.bed && landing(g,g.bed);
      if (spawn) g.h.x=spawn.x;
      settleHero(g,spawn?.y);
      g.cam = spawn ? limit(spawn.x-W/2,g.map.west,g.map.east-W) : 0;
      g.camY = cameraDepth(g, g.h.y);
      fx(g, 'poof', g.h.x, g.h.y);
      sound(g, 'eat');
    }
    return;
  }
  tickSoup(g.h, dt);
  recoverMana(g.h,rareManaTime(g,dt));
  updateGuard(g.h,g.noclip?{}:input,dt);
  if(input.special && g.h.counterUntil>=g.t-1e-9 && !onDisplay(g,'sword'))g.h.guarding=false;
  recoverStamina(g.h,dt);
  const hpBefore=g.h.hp;
  tickGrab(g,dt,drainHero);
  if (g.h.hp<=0) return;
  if (!g.guest) for (const m of g.slimes) if (m.respawn<=0) tickPoise(m,dt,g.t);
  if (g.h.species==='rabbit') tickRabbit(g,dt,damageMob,fx);
  if (g.respawn>0) return;
  if (g.noclip) {
    g.fishing=null;
    fly(g,dt,input);
  }
  else {
    if (input.ultimate && g.h.choices[30] && g.h.hp>0) {
      if (g.ultimateCooldown>0) tell(g,'До готовности '+remainingSeconds(g.ultimateCooldown)+' с');
      else if (finales[g.h.species](g)) {
        g.ultimateCooldown=30;
        g.used=true;
      } else if (g.h.species==='rabbit') tell(g,'Сначала выполни Сейсмический удар');
      else if (g.h.species==='cat' && g.h.choices[30]==='a') tell(g,'Нужна Теневая походка и свободный путь');
      else if (g.h.species==='raccoon') tell(g,g.h.choices[30]==='a'
        ? 'Нужна недавняя победа над слизнем' : 'Проверь личный сундук и стопки в рюкзаке');
    }
    tickPlayer(g,dt,fishingInput(g,dt,input,message=>tell(g,message,2)));
    if(g.h.hp>0 && g.map.biomeAt) award(g,'biome',g.map.biomeAt(g.h.x,g.h.y-1));
    tickDecoys(g,dt);
    tickFoxTalents(g,dt,damageMob);
    tickBreath(g,dt);
    const damage = shielded(g.h,contactFluid(g,dt) + tickConditions(g.h, dt));
    if (damage) {
      g.h.hp = max(0, g.h.hp - damage);
      g.heroHitAt=g.t;
      heroNumber(g,damage,'periodic');
      resolveDefeat(g);
      if (g.h.hp<=0) return;
    }
  }
  tickWolves(g,dt,input.ability,damageMob);
  tickSpirit(g,dt,damageMob);
  tickAncientCombat(g,damageMob,echoStrike);
  if (g.guest) {
    finishPlayerStep(g,hpBefore);
    tickDrops(g,0);
    followCamera(g,dt);
    return;
  }
  tickSparkLights(g,dt);
  if (g.sparks.length) tickSparks(g, dt);
  // Encounter and perception systems apply their own depth rules to the night flag.
  const night = eclipseActive(g) || dark(g) >= 0.5;
  tickTrail(g,dt);
  tickSpores(g,dt);
  if (g.enemyShots.length) tickShots(g,dt,shotHit);
  if (g.h.hp<=0) return;
  if (g.balls.length) tickBalls(g,dt,shotHit);
  if (g.h.hp<=0) return;
  tickCaveLife(g,dt);
  tickMobs(g, dt, night);
  if (g.h.hp<=0) return;
  for(const m of g.slimes) {
    if(Number.isFinite(m.damagedAt) && (m.perception?.engaged || m.attacking || m.warning))m.lastCombatAt=g.t;
  }
  resumeNearby(g);
  const boss=g.miniBoss;
  const bossStep=boss && enemyStep(g,boss,dt);
  let opponent=g;
  if (boss?.hp>0 && g.guests?.size) {
    const distance=p=>p.h.hp>0 && inMiniArena(boss,p.h) ? Math.hypot(p.h.x-boss.x,p.h.y-boss.y) : Infinity;
    for(const guest of g.guests)if(distance(guest)<distance(opponent))opponent=guest;
  }
  if(boss?.hp>0 && tickMiniBoss(opponent,bossStep) && opponent.h.inv<=0 && !dashProtected(opponent.h) && !mobProtected(opponent,opponent.h.x)) {
    const melee=boss.attack?.kind==='native' ? ['valley','jungle','sky'].includes(boss.biome) : boss.attack?.melee;
    applyHit(opponent,melee?boss:null,true,opponent.h.x-boss.x);
  }
  if (g.h.hp<=0) return;
  finishPlayerStep(g,hpBefore);
  tickDrops(g, dt);
  tickRareShower(g,gain);
  if (g.particles.length) {
    for (let p of g.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 290 * dt;
    }
    g.particles = g.particles.filter((p) => p.life > 0);
  }
  if (g.texts.length) g.texts = advanceTexts(g.texts, dt);
  followCamera(g,dt);
  tickCircuit(g,dt);
  tickEncounters(g,dt,night);
}

function advanceEnvironment(g,dt) {
  if (g.used) advanceClock(g,dt);
  updateAutumnPatch(g);
  tickMaterials(g,dt);
  flow(g,dt);
  if (g.decor.length) tickPumps(g,dt);

  for (const site of g.workshopSites) if (site.cooldown>0) site.cooldown = countdown(site.cooldown, dt);
  if (g.effects.length) {
    for (const a of g.effects) a.t += dt;
    g.effects = g.effects.filter((a) => a.t < 1.7);
  }
  for (const n of g.nodes) {
    if (n.respawn > 0) {
      n.respawn = countdown(n.respawn, dt);
      if (n.respawn === 0) {
        n.hp = harvestHealth(n.kind);
      }
    }
    if (n.bump > 0) n.bump = max(0, n.bump - dt);
  }
  growPlots(g,dt);
  for (let i = 0; i < 3; i++) if (g.crops[i] >= 0) {
    const next=g.crops[i]+dt*practiceRate(g.professions,'farming'), ripe=growTime(g,i);
    g.crops[i]=next>=ripe-1e-9?ripe:next;
  }
}

function followCamera(g,dt) {
  const center = limit(g.h.x - W / 2, g.map.west, g.map.east - W);
  const follow = 1 - Math.exp(-dt * 7.2);
  g.cam += (center - g.cam) * follow;
  const depth = cameraDepth(g, g.h.y);
  // A long fall must not outrun the camera.
  g.camY = limit(g.camY + (depth - g.camY) * follow,
    limit(g.h.y - 214, g.map.top, g.map.bottom - H), min(g.map.bottom - H, g.h.y - 32));
}
