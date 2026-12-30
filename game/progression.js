import { xp, level, points } from './level.js';
export { xp, level, points };
import { names } from './biomes.js';
import { rates } from './encounter-rates.js';
import { bossNames } from './gates.js';
import { workshopRecipes } from './workshop.js';
import { readableTalents } from './talents.js';

const rewards = { beacon:100, biome:60, enemy:15, room:60, mini:80, boss:150, recipe:10 };
const cap = 2900;
// Sandstone is scenery inside the crystal biome.
const regions = new Set(Object.keys(names).filter(id => id !== 'sandstone'));
const enemies = new Set(Object.values(rates).flatMap(row => Object.keys(row.weights)));
// craft.js calls award itself. Keep its nine base recipes in sync via the catalog test.
const recipes = new Set([
  'R001','R002','R003','R004','R030','R035','R150','R153','R157',
  ...workshopRecipes.map(r => r.id),
]);

function valid(kind, id) {
  switch (kind) {
    case 'beacon': return id === undefined;
    case 'biome': return id !== 'valley' && regions.has(id);
    case 'enemy': return enemies.has(id);
    case 'room': return Number.isInteger(id) && id >= 126 && id <= 137;
    case 'mini': return regions.has(id);
    case 'boss': return typeof id === 'string' && Object.hasOwn(bossNames, id);
    case 'recipe': return recipes.has(id);
    default: return false;
  }
}

// Return actual XP credited, including a partial final reward.
export function award(g, kind, id) {
  if (!valid(kind, id) || xp(g) >= cap) return 0;
  const p = g.progression ??= { xp:0, points:0, events:[] };
  let recipes = 0;
  for (const event of p.events) {
    if (event[0] !== kind) continue;
    if (event[1] === id) return 0;
    if (kind === 'recipe' && ++recipes >= 30) return 0;
  }
  const before = level(g);
  const gain = Math.min(rewards[kind], cap - p.xp);
  p.events.push(kind === 'beacon' ? [kind] : [kind, id]);
  p.xp += gain;
  p.points += level(g) - before;
  return gain;
}

export function progressDelta(g) {
  const p = g.progression;
  if (!p?.events.length) return {};
  return { progression:{ xp:p.xp, points:p.points, events:p.events.map(event => [...event]) } };
}

function eventShape(event) {
  return Array.isArray(event) && event.length === (event[0] === 'beacon' ? 1 : 2);
}

// Unlike the tolerant restore below, a writable world must account for every
// event and every point. Replay also checks duplicates, caps and partial gains.
export function readableProgression(save) {
  const data = save.progression;
  if (data === undefined) return save.talents === undefined;
  if (!Array.isArray(data?.events) || !Number.isSafeInteger(data.points) || data.points < 0) return false;
  const replay = {};
  for (const event of data.events) {
    if (!eventShape(event) || !award(replay, event[0], event[1])) return false;
  }
  return data.xp === xp(replay) && readableTalents(save, level(replay), points(replay) - data.points);
}

export function loadProgress(g, save) {
  g.progression = { xp:0, points:0, events:[] };
  const data = save?.progression;
  if (data == null) {
    // Legacy worlds retain only these irreversible milestones. Use validated
    // wins after restoreMiniSites/restorePortal, never infer crafts from unlocks.
    if (save?.lit === true) award(g, 'beacon');
    if (save) {
      for (const id of g.miniWins ?? []) award(g, 'mini', id);
      for (const id of g.bossWins ?? []) award(g, 'boss', id);
    }
    return;
  }
  // Rebuild XP from unique events so a forged total cannot grant levels.
  if (!Array.isArray(data.events)) return;
  for (const event of data.events) {
    if (!eventShape(event)) continue;
    award(g, event[0], event[1]);
    if (xp(g) === cap) break;
  }
  if (Number.isSafeInteger(data.points) && data.points >= 0)
    g.progression.points = Math.min(points(g), data.points);
}
