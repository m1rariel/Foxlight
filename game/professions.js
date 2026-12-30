// Professions are the ten practice tracks from the spec (Q14, story 17).
export const MAX_LEVEL = 10;

// Experience required to reach each level, indexed from level 1. A simple
// linear scale: it is a tuning parameter, not a new mechanic.
export const LEVEL_THRESHOLDS = Object.freeze([0, 10, 20, 30, 40, 50, 60, 70, 80, 90]);
export const MAX_XP = LEVEL_THRESHOLDS[MAX_LEVEL - 1];

export const PROFESSION_IDS = Object.freeze([
  'mining',
  'woodcutting',
  'farming',
  'fishing',
  'smithing',
  'alchemy',
  'cooking',
  'athletics',
  'combat',
  'magic',
]);

const batchCrafting = Object.freeze([Object.freeze({level:5, maxBatch:5})]);

export function batchLimit(profs, id) {
  const reward = PROFESSIONS[id]?.unlocks[0];
  return reward?.maxBatch && levelFor(profs?.[id]?.xp) >= reward.level ? reward.maxBatch : 1;
}

export const PROFESSIONS = Object.freeze({
  mining: Object.freeze({ name: 'Горное дело', unlocks: Object.freeze([Object.freeze({level:5,oreRate:1.25})]) }),
  woodcutting: Object.freeze({ name: 'Лесорубство', unlocks: Object.freeze([Object.freeze({level:5,rate:1.25})]) }),
  farming: Object.freeze({ name: 'Земледелие', unlocks: Object.freeze([Object.freeze({level:5,rate:1.2})]) }),
  fishing: Object.freeze({ name: 'Рыбалка', unlocks: Object.freeze([]) }),
  smithing: Object.freeze({ name: 'Кузнечное дело', unlocks: batchCrafting }),
  alchemy: Object.freeze({ name: 'Алхимия', unlocks: batchCrafting }),
  cooking: Object.freeze({ name: 'Кулинария', unlocks: batchCrafting }),
  athletics: Object.freeze({ name: 'Атлетика', unlocks: Object.freeze([Object.freeze({level:5,rate:1.1})]) }),
  combat: Object.freeze({ name: 'Боевые навыки', unlocks: Object.freeze([Object.freeze({level:5,counterSeconds:1})]) }),
  magic: Object.freeze({ name: 'Магия', unlocks: Object.freeze([Object.freeze({level:5,every:3,mana:1})]) }),
});

// Practice rates are tuning parameters. Movement is time based, so a small
// fractional remainder is kept between calls instead of dropping sub-points.
export const ATHLETICS_XP_PER_SECOND = 4;
export const JUMP_XP = 2;
export const MINING_XP = 5;
export const WOODCUT_XP = 5;
export const HARVEST_XP = 5;
export const FISHING_XP = 5;
export const SMITHING_XP = 5;
export const ALCHEMY_XP = 5;
export const COOKING_XP = 5;

const maxStep = 1;
const maxHarvestKeys = 512;
const maxKeyLength = 64;

const sane = (x, a, b) => typeof x === 'number' && Number.isFinite(x) && x >= a && x <= b;
const fraction = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x < 1;

export function practiceRate(profs,id) {
  const reward=PROFESSIONS[id].unlocks[0];
  return reward?.rate && levelFor(profs?.[id]?.xp)>=reward.level ? reward.rate : 1;
}

export function miningRate(profs) {
  const reward=PROFESSIONS.mining.unlocks[0];
  return levelFor(profs.mining.xp)>=reward.level?reward.oreRate:1;
}

export function levelFor(xp) {
  const value = Number.isFinite(xp) ? xp : 0;
  let level = 1;
  for (let i = 1; i < LEVEL_THRESHOLDS.length; i++)
    if (value >= LEVEL_THRESHOLDS[i]) level = i + 1;
  return level;
}

export function createProfessions() {
  const profs = { harvested: [] };
  for (const id of PROFESSION_IDS) profs[id] = { xp: 0, carry: 0 };
  return profs;
}

function addExperience(profs, id, amount) {
  const prof = profs && profs[id];
  if (!prof || !Number.isFinite(amount) || amount <= 0) return 0;
  if (!Number.isInteger(prof.xp) || !sane(prof.xp, 0, MAX_XP)) prof.xp = 0;
  if (!fraction(prof.carry)) prof.carry = 0;
  const gained = Math.min(Math.floor(amount), MAX_XP - prof.xp);
  if (gained <= 0) return 0;
  prof.xp += gained;
  if (prof.xp >= MAX_XP) prof.carry = 0;
  return gained;
}

export function noteMovement(profs, { moved = false, jumped = false, dt = 0 } = {}) {
  if (!moved && !jumped) return 0;
  const prof = profs && profs.athletics;
  if (!prof || levelFor(prof.xp) >= MAX_LEVEL) return 0;
  if (!Number.isInteger(prof.xp) || !sane(prof.xp, 0, MAX_XP)) prof.xp = 0;
  if (!fraction(prof.carry)) prof.carry = 0;
  let whole = jumped ? JUMP_XP : 0;
  if (moved) {
    const step = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), maxStep) : 0;
    prof.carry += step * ATHLETICS_XP_PER_SECOND;
    const earned = Math.floor(prof.carry + 1e-8);
    prof.carry -= earned;
    whole += earned;
  }
  return addExperience(profs, 'athletics', whole);
}

export function noteCombat(profs) {
  return addExperience(profs,'combat',1);
}

export function counterWindow(profs) {
  const reward=PROFESSIONS.combat.unlocks[0];
  return levelFor(profs?.combat?.xp)>=reward.level?reward.counterSeconds:0;
}

export function noteMagic(profs) {
  return addExperience(profs,'magic',1);
}

export function noteMining(profs) {
  return addExperience(profs, 'mining', MINING_XP);
}

export function noteSmithing(profs) {
  return addExperience(profs, 'smithing', SMITHING_XP);
}

export function noteAlchemy(profs) {
  return addExperience(profs, 'alchemy', ALCHEMY_XP);
}

export function noteCooking(profs) {
  return addExperience(profs, 'cooking', COOKING_XP);
}

export function noteWoodcut(profs) {
  return addExperience(profs, 'woodcutting', WOODCUT_XP);
}

export function noteCatch(profs) {
  return addExperience(profs, 'fishing', FISHING_XP);
}

export function noteHarvest(profs, cropKey) {
  if (!profs || !Array.isArray(profs.harvested)) return 0;
  const key = typeof cropKey === 'number' && Number.isInteger(cropKey) ? String(cropKey) : cropKey;
  if (typeof key !== 'string' || !key || key.length > maxKeyLength) return 0;
  if (profs.harvested.includes(key)) return 0;
  profs.harvested.push(key);
  if (profs.harvested.length > maxHarvestKeys) profs.harvested.shift();
  return addExperience(profs, 'farming', HARVEST_XP);
}

export function serialize(profs) {
  const out = { version: 1, professions: {}, harvested: [] };
  for (const id of PROFESSION_IDS) {
    const prof = profs && profs[id];
    out.professions[id] = {
      xp: prof && Number.isInteger(prof.xp) && sane(prof.xp, 0, MAX_XP) ? prof.xp : 0,
      carry: prof && fraction(prof.carry) ? prof.carry : 0,
    };
    if (out.professions[id].xp >= MAX_XP) out.professions[id].carry = 0;
  }
  if (Array.isArray(profs && profs.harvested))
    out.harvested = profs.harvested
      .filter((key) => typeof key === 'string' && key && key.length <= maxKeyLength)
      .slice(0, maxHarvestKeys);
  return out;
}

// A world save must not silently replace an unreadable practice record with
// a new one. Legacy worlds can omit the whole section or individual tracks.
export function readableProfessions(data) {
  if (data === undefined) return true;
  if (!data || typeof data !== 'object' || Array.isArray(data) ||
      (data.version !== undefined && data.version !== 1)) return false;
  const { professions, harvested } = data;
  if (!professions || typeof professions !== 'object' || Array.isArray(professions)) return false;
  for (const id of Object.keys(professions)) {
    const prof = professions[id];
    if (!PROFESSION_IDS.includes(id) || !Number.isInteger(prof?.xp) || !sane(prof.xp, 0, MAX_XP) ||
        (prof.carry !== undefined && !fraction(prof.carry))) return false;
  }
  if (harvested === undefined) return true;
  if (!Array.isArray(harvested) || harvested.length > maxHarvestKeys) return false;
  const seen = new Set();
  for (const key of harvested) {
    if (typeof key !== 'string' || !key || key.length > maxKeyLength || seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}

export function restore(data) {
  const profs = createProfessions();
  if (!data || typeof data !== 'object') return profs;
  const saved = data.professions;
  if (saved && typeof saved === 'object') {
    for (const id of PROFESSION_IDS) {
      const prof = saved[id];
      if (!prof || typeof prof !== 'object') continue;
      if (Number.isInteger(prof.xp) && sane(prof.xp, 0, MAX_XP)) profs[id].xp = prof.xp;
      if (profs[id].xp < MAX_XP && fraction(prof.carry)) profs[id].carry = prof.carry;
    }
  }
  if (Array.isArray(data.harvested)) {
    const seen = data.harvested.length > 16 ? new Set() : null;
    for (const key of data.harvested) {
      if (typeof key !== 'string' || !key || key.length > maxKeyLength) continue;
      if (seen ? seen.has(key) : profs.harvested.includes(key)) continue;
      if (profs.harvested.length >= maxHarvestKeys) break;
      seen?.add(key);
      profs.harvested.push(key);
    }
  }
  return profs;
}
