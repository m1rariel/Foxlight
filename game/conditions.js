// Hero conditions use simulation time. Only an actual attack can supply an effect.
const rules = {
  poison: { duration: 4, interval: 1, damage: 3 },
  bleed: { duration: 3, interval: 1, damage: 4 },
  burn: { duration: 3, interval: 0.5, damage: 3 },
  slow: { duration: 2 },
  fatigue: { duration: 2 },
  blind: { duration: 1.5 },
  vulnerable: { duration: 3 },
  frost: { duration: 3 },
};
const epsilon = 1e-8;

export function applyCondition(h, id) {
  if (h.hp <= 0 || !Object.hasOwn(rules, id)) return;
  const { duration, interval } = rules[id];
  const effects = h.conditions ??= {};
  const previous = effects[id];
  const effect = effects[id] = { remaining: duration };
  // Refreshing even faster than the interval must not postpone damage.
  if (interval) effect.next = previous?.next ?? interval;
  if (id === 'frost') effect.level = Math.min(3, (previous?.level ?? 0) + 1);
}

export function copyConditions(source) {
  if (!source) return null;
  const valid = (n, max) => Number.isFinite(n) && n > 0 && n <= max;
  const effects = {};
  for (const [id, rule] of Object.entries(rules)) {
    const value = source[id];
    if (!valid(value?.remaining, rule.duration)) continue;
    const effect = { remaining: value.remaining };
    if (rule.interval) {
      if (!valid(value.next, rule.interval)) continue;
      effect.next = value.next;
    }
    if (id === 'frost') {
      if (!Number.isInteger(value.level) || !valid(value.level, 3)) continue;
      effect.level = value.level;
    }
    effects[id] = effect;
  }
  return Object.keys(effects).length ? effects : null;
}

export const movementRate = h => h.conditions?.slow ? 0.7 : 1 - 0.1 * (h.conditions?.frost?.level ?? 0);
export const attackRate = h => h.conditions?.fatigue || h.conditions?.frost?.level === 3 ? 0.7 : 1;
export const vulnerableDamage = (h, power) => h.conditions?.vulnerable ? power * 1.2 : power;
export const incomingDamage = (h, power) => Math.round(vulnerableDamage(h,power));

export function tickConditions(h, dt) {
  if (!h.conditions) return 0;
  let damage = 0;
  const vulnerable = h.conditions.vulnerable?.remaining ?? 0;
  for (const [id, effect] of Object.entries(h.conditions)) {
    const rule = rules[id];
    if (rule.interval) {
      // Include the pulse exactly on expiry, even when a step crosses the boundary.
      while (effect.next <= Math.min(dt, effect.remaining) + epsilon) {
        const pulse=effect.next <= vulnerable + epsilon ? Math.round(rule.damage * 1.2) : rule.damage;
        damage += id==='poison' ? Math.max(0,pulse-(h.jewels?.venom??0)) : pulse;
        effect.next += rule.interval;
      }
      // Roundoff on a pulse boundary must not invalidate the next save.
      effect.next = Math.min(rule.interval, effect.next - dt);
    }
    const recovery=id==='slow' ? h.jewels?.mud :
      ['frost','blind','fatigue'].includes(id) ? h.jewels?.[id] : 0;
    // Two distinct jewels promising half duration each leave one quarter.
    effect.remaining -= dt*(recovery ? 2**(recovery/100) : 1);
    if (id === 'frost') {
      while (effect.remaining <= epsilon && effect.level > 1) {
        effect.level--;
        effect.remaining = Math.min(rule.duration, effect.remaining + rule.duration);
      }
    }
    if (effect.remaining <= epsilon) delete h.conditions[id];
  }
  if (!Object.keys(h.conditions).length) h.conditions = null;
  return damage;
}
