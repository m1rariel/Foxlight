import { level, points } from './level.js';
import { characterFor } from './characters.js';

export const talents = {
  breath: ['Передышка', 'После рывка отдых 0,65 с вместо 0,8'],
  reach: ['Широкий замах', 'Третий удар меча на полблока дальше'],
  build: ['Верная рука', 'Установка блоков на блок дальше'],
  glow: ['Догорающий след', 'Искра освещает место попадания 2 с'],
};
export const ranks = [10,20,30];
export const hasTalent = (h,id) => h.talents?.includes(id) === true;
export const chosen = (h,rank,side) => h.choices?.[rank] === side;

export function buyTalent(g,id) {
  if (!Object.hasOwn(talents,id) || hasTalent(g.h,id) || !points(g) ||
      (id==='glow' && !g.knowsSpark)) return false;
  g.h.talents.push(id);
  g.progression.points--;
  return true;
}

export function choose(g,rank,side) {
  if (!ranks.includes(rank) || level(g)<rank || g.h.choices[rank] ||
      (side!=='a' && side!=='b')) return false;
  g.h.choices[rank]=side;
  return true;
}

export function readableTalents(save, heroLevel, spent) {
  const data = save.talents;
  if (data === undefined) return spent === 0;
  if (!data || data.species !== save.species || data.species !== characterFor(save.species).id) return false;
  const { learned, choices, cooldown } = data;
  if (!Array.isArray(learned) || learned.length !== spent || new Set(learned).size !== spent) return false;
  for (const id of learned) {
    if (typeof id !== 'string' || !Object.hasOwn(talents,id) ||
        (id === 'glow' && !(save.lit === true && save.knowsSpark === true))) return false;
  }
  if (!choices || typeof choices !== 'object' || Array.isArray(choices)) return false;
  for (const [key, side] of Object.entries(choices)) {
    if (!ranks.some(rank => key === String(rank) && heroLevel >= rank) ||
        (side !== 'a' && side !== 'b')) return false;
  }
  return Number.isFinite(cooldown) && cooldown >= 0 && cooldown <= 30 && (cooldown === 0 || !!choices[30]);
}

export function loadTalents(g,save) {
  const h=g.h, data=save?.talents;
  h.talents=[];
  h.choices={};
  g.ultimateCooldown=0;
  if (!data) return;
  // Only restore purchases backed by spent points and known abilities.
  if (Array.isArray(data.learned)) {
    const spent=level(g)-1-points(g);
    for (const id of Object.keys(talents)) {
      if (h.talents.length>=spent) break;
      if (data.learned.includes(id) && (id!=='glow' || g.knowsSpark)) h.talents.push(id);
    }
  }
  if (data.species!==h.species) return;
  for (const rank of ranks) choose(g,rank,data.choices?.[rank]);
  if (h.choices[30] && Number.isFinite(data.cooldown))
    g.ultimateCooldown=Math.max(0,Math.min(30,data.cooldown));
}

export function talentDelta(g) {
  const h=g.h;
  if (!h.talents.length && !Object.keys(h.choices).length) return {};
  return {talents:{species:h.species, learned:[...h.talents], choices:{...h.choices}, cooldown:g.ultimateCooldown}};
}
