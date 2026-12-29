import { horizontal } from './terrain.js';
import { mobLineOfSight, mobProtected } from './mob-perception.js';

const duration = 3, protection = 3;
const pullSpeed = 96, gripDistance = 12, linkDistance = 128;
const elapsed = (remaining, dt) => remaining <= dt + 1e-9 ? 0 : remaining - dt;

function linked(g, m) {
  const h = g.h;
  return (m?.id === 'leech' || (['crab','mimic'].includes(m?.id) && m.ai?.move === 'grab')) && g.slimes.includes(m) && m.hp > 0 && !(m.respawn > 0) &&
    !(m.stun > 0) && !(m.freeze > 0) && h.hp > 0 && !g.noclip && !(g.respawn > 0) &&
    !mobProtected(g, h.x) && !mobProtected(g, m.x) &&
    Math.hypot(h.x - m.x, h.y - m.y) <= linkDistance &&
    mobLineOfSight(g, m.x, m.y - 8.5, h.x, h.y - 16);
}

// Called only after a successful grabbing lunge has damaged the hero.
export function beginGrab(g, m) {
  const h = g.h;
  if (h.grab || h.grabGuard > 0 || !linked(g, m)) return false;
  h.grab = { mob: m, remaining: duration, jumps: 0, hits: 0 };
  h.knock = 0;
  return true;
}

export function releaseGrab(g) {
  if (!g.h.grab) return false;
  g.h.grab = null;
  g.h.grabGuard = protection;
  return true;
}

export function tickGrab(g, dt, drain) {
  const h = g.h;
  h.grabGuard = elapsed(h.grabGuard || 0, dt);
  const grab = h.grab;
  if (!grab) return;
  if (!linked(g, grab.mob)) { releaseGrab(g); return; }
  const active = Math.min(dt, grab.remaining);
  const dx = grab.mob.x - h.x;
  const distance = Math.min(Math.max(0, Math.abs(dx) - gripDistance), pullSpeed * active);
  const next = h.x + Math.sign(dx) * distance;
  const free = horizontal(g, h, next);
  if (mobProtected(g, free)) { releaseGrab(g); return; }
  h.x = free;
  if (free !== next) { releaseGrab(g); return; }
  const before = grab.remaining;
  grab.remaining = elapsed(before, dt);
  if (drain && grab.mob.id === 'leech') {
    for (const mark of [2, 1, 0]) {
      if (before > mark + 1e-9 && grab.remaining <= mark + 1e-9) drain(g, grab.mob);
      if (h.grab !== grab) return;
    }
  }
  if (grab.remaining === 0) {
    releaseGrab(g);
    // Protection starts at the instant of release, including oversized steps.
    h.grabGuard = elapsed(h.grabGuard, dt - active);
  }
}

// Input alone is insufficient: the caller reports only a completed takeoff.
export function jumpGrab(g) {
  const grab = g.h.grab;
  return !!grab && ++grab.jumps >= 2 && releaseGrab(g);
}

// Only a successful hit on the holding creature contributes to escape.
export function hitGrab(g, m) {
  const grab = g.h.grab;
  if (!grab || grab.mob !== m) return false;
  if (m.hp <= 0 || m.stun > 0 || m.freeze > 0) return releaseGrab(g);
  return ++grab.hits >= 2 && releaseGrab(g);
}
