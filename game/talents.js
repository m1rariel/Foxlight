import { level, points } from './level.js';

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

const availableHeroes = new Set(['wolf', 'rabbit', 'fox', 'raccoon']);

export function choose(g,rank,side) {
  if (!availableHeroes.has(g.h.species) || !ranks.includes(rank) || level(g)<rank || g.h.choices[rank] ||
      (side!=='a' && side!=='b')) return false;
  g.h.choices[rank]=side;
  return true;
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
