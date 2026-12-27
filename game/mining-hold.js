import { preciseTool } from './series-tools.js';
import { CELL } from './grid.js';
import { blockTarget } from './terrain.js';

// Cursor direction forms a 90-degree sector around the hero's centre.
// Eligibility (including sight, reserves and furniture) stays in blockTarget.
export function miningTargets(g, cursor) {
  if (g.h.tool !== 1 || preciseTool(g) || !Number.isFinite(cursor?.x) || !Number.isFinite(cursor?.y)) return [];
  const sx = g.h.x, sy = g.h.y - CELL;
  const dx = cursor.x - sx, dy = cursor.y - sy;
  const length = Math.hypot(dx, dy);
  if (length < 1e-6) return [];
  const candidates = [];
  for (let x = Math.floor((sx - 3 * CELL) / CELL) * CELL; x <= sx + 3 * CELL; x += CELL)
    for (let y = Math.floor((sy - 3 * CELL) / CELL) * CELL; y <= sy + 3 * CELL; y += CELL) {
      const vx = x + CELL / 2 - sx, vy = y + CELL / 2 - sy;
      const distance = Math.hypot(vx, vy);
      if (!distance) continue;
      const alignment = (vx * dx + vy * dy) / (distance * length);
      if (alignment + 1e-12 < Math.SQRT1_2) continue;
      const target = blockTarget(g, { x, y, automatic:true });
      if (target?.ok) candidates.push({ x, y, distance, alignment });
    }
  return candidates.sort((a, b) => a.distance - b.distance || b.alignment - a.alignment || a.x - b.x || a.y - b.y)
    .slice(0, 2).map(({ x, y }) => ({ x, y }));
}

export function miningHold() {
  let active = null;
  function stop(id) {
    if (id === undefined || active?.id === id) active = null;
  }
  return {
    active: () => !!active && active.delay <= 0,
    start(id, slot) { active = { id, slot, delay: 0.3, pair: [], signature: '' }; },
    stop,
    next(g, cursor, dt) {
      if (!active) return null;
      if (g.h.tool !== 1 || preciseTool(g) || g.quickSlot !== active.slot) { stop(); return null; }
      active.delay -= dt;
      if (active.delay > 0 || g.h.action || g.h.queue > 0 || g.h.dash || g.h.hurt >= 0.16) return null;
      const dx = cursor.x - g.h.x, dy = cursor.y - (g.h.y - CELL);
      const length = Math.hypot(dx, dy);
      const signature = [g.h.x, g.h.y, dx / length, dy / length].join(':');
      if (signature !== active.signature || !active.pair.length) {
        active.signature = signature;
        active.pair = miningTargets(g, cursor);
      }
      // Never send an invalid queued target to the action buffer.
      while (active.pair.length) {
        const target = active.pair.shift();
        if (blockTarget(g, { ...target, automatic:true })?.ok) return target;
      }
      return null;
    },
  };
}
