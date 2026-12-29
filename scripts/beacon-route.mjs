import { STEP, tick, createGame } from '../game/world.js';
import { abs } from '../game/art.js';
import { itemCount } from '../game/catalog.js';

// A recording of intentions, not positions. Each waypoint uses ordinary game inputs.
// The live world is retained by the caller while the replay runs on a separate save.
const track = [
  ['Взмах мечом', 0.38, {}],
  ['Взмах мечом', 0.66, { slash: true }],
  ['Бег и прыжок', 1.45, { go: 199, jump: true }],
  ['Посадка', 0.7, { use: true }],
  ['Бег', 0.94, { go: 302 }],
  ['Бой', 5, { slash: true, foe: 2 }],
  ['Добыча камня', 1.3, { go: 366 }],
  ['Добыча камня', 1.8, { use: true, item: 'stone' }],
  ['Рубка дерева', 1.1, { go: 424 }],
  ['Рубка дерева', 2.2, { use: true, item: 'wood' }],
  ['Возвращение', 1.0, { go: 333 }],
  ['Прыжок', 1.75, { go: 202, jump: true }],
  ['Сбор урожая', 3.3, { ripen: true }],
  ['Сбор урожая', 0.8, { use: true }],
  ['К перевалу', 1.2, { go: 300 }],
  ['К перевалу', 2.1, { go: 523, jump: true }],
  ['По мосткам', 1.75, { go: 632, jump: true }],
  ['На перевал', 1.5, { go: 737, jump: true }],
  ['К маяку', 1.45, { go: 799, jump: true }],
  ['Лисий огонь', 0.7, { use: true }],
  ['Лисий огонь', 2.9, {}],
];
export function newBeaconRoute() {
  return { world: createGame(), index: 0, elapsed: 0, done: false, frames: 0, title: track[0][0] };
}
export function stepBeaconRoute(d) {
  if (d.done) return;
  const g = d.world,
    h = g.h;
  let [title, len, plan] = track[d.index],
    input = {};
  d.title = title;
  const first = d.elapsed === 0;
  if (plan.go) {
    const dist = plan.go - h.x - (h.vx * abs(h.vx)) / (2 * (h.grounded ? 960 : 602));
    if (abs(dist) > 1.3) {
      input.left = dist < 0;
      input.right = dist > 0;
    }
  }
  if (plan.jump && first) input.jump = true;
  if (plan.slash) {
    input.slash = plan.foe != null || first;
    if (plan.foe != null) {
      const dx = g.slimes[plan.foe].x - h.x;
      input.aim = h.x + dx;
      input.right = dx > 48;
      input.left = dx < -48;
    }
  }
  if (plan.use) input.use = first || plan.item != null;
  if (first && (plan.slash || plan.use)) input.press = true;
  tick(g, STEP, input);
  d.frames++;
  d.elapsed += STEP;
  if (
    d.elapsed + 1e-8 >= len ||
    (plan.foe != null && g.slimes[plan.foe].respawn > 0 && !h.action && g.stop <= 0) ||
    (plan.go && !h.action && d.elapsed > 0.18 && abs(h.x - plan.go) < 3 && abs(h.vx) < 8 && h.grounded) ||
    (plan.item != null && itemCount(g.bag, plan.item) > 0 && !h.action) ||
    (plan.ripen && g.crops[1] >= 9 && !h.action)
  ) {
    d.index++;
    d.elapsed = 0;
    d.done = d.index >= track.length;
  }
}
