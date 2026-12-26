import { CELL } from './grid.js';
import { lerp, limit } from './art.js';

const rest = [[-14, -15], [-21, -19], [-24, -26], [-24, -34], [-22, -42], [-17, -48], [-10, -49], [-3, -39]];
const raised = [[-15, -16], [-21, -24], [-21, -34], [-15, -43], [-4, -48], [7, -47], [17, -41], [24, -31]];
const loaded = [[-14, -16], [-24, -22], [-29, -32], [-29, -44], [-21, -54], [-9, -58], [3, -56], [12, -46]];
const cast = [[-16, -15], [-23, -20], [-27, -27], [-24, -35], [-16, -38], [-9, -33], [-7, -24], [0, -14]];
const reach = 5 * CELL;
const strike = [[-9, -18], [2, -23], [16, -25], [30, -26], [44, -24], [58, -21], [reach - 9, -17], [reach, -12]];
const pinned = [[-9, -18], [3, -22], [17, -24], [31, -23], [45, -20], [59, -16], [reach - 6, -10], [reach, 0]];
const ease = (t) => {
  t = limit(t);
  return t * t * (3 - 2 * t);
};
const tween = (from, to, t) => from.map(([x, y], i) => [lerp(x, to[i][0], t), lerp(y, to[i][1], t)]);
export function articulated(m) {
  const a = m.ai;
  return m.id === "scorpion" && m.hp > 0 && !m.respawn && !m.stun && !m.freeze && !!a && !a.hiddenSand && (a.venomMove === "sting" || a.venomMove === "arc") && (m.warning || m.attacking || a.state === "recover" && a.tailReleased && (a.stuck || a.time < 0.36));
}
function pose(a) {
  const arc = a.venomMove === "arc", wind = a.venomHeavy ? loaded : raised;
  if (a.state === "warning") {
    const t = limit(a.time / a.windup);
    const lift = tween(rest, wind, ease(t / 0.74));
    if (arc) return tween(lift, cast, ease((t - 0.72) / 0.28));
    return tween(lift, strike, 0.7 * ease((t - 0.9) / 0.1));
  }
  if (a.state === "attack") {
    const t = limit(a.time / a.duration);
    if (arc) return tween(cast, raised, ease(t));
    return a.venomHeavy ? tween(strike, pinned, ease((t - 0.6) / 0.4)) : strike;
  }
  if (a.stuck) {
    const delay = a.comboPending ? 0.6 : 1.3;
    return tween(pinned, rest, ease((a.time - delay + 0.18) / 0.18));
  }
  if (arc) return tween(raised, rest, ease(a.time / 0.36));
  return a.time < 0.18 ? tween(strike, raised, ease(a.time / 0.18)) : tween(raised, rest, ease((a.time - 0.18) / 0.18));
}
const ink = "21182f";
export function drawTail(b, m, x, feet) {
  const a = m.ai, dir = a.dir || m.dir || 1;
  const joints = pose(a).map(([u, v]) => [x + dir * Math.round(u), feet + Math.round(v)]);
  const [tx, ty] = joints.pop();
  let px = x - dir * 12, py = feet - 13;
  for (const [u, v] of joints) {
    b.line(px, py, u, v, ink, 7);
    b.line(px, py, u, v, "73344a", 4);
    px = u;
    py = v;
  }
  for (const [u, v] of joints) {
    b.oval(u, v, 5, 5, ink);
    b.oval(u, v, 4, 4, "73344a");
    b.oval(u, v - 1, 4, 3, "bc5543");
    b.r(u - 3, v - 3, 6, 1, "f18d54");
    b.r(u - 2, v - 4, 3, 1, "ffd685");
    b.r(u - 1, v - 1, 2, 3, "ffcb58");
  }
  b.oval(px, py, 6, 5, ink);
  b.oval(px, py, 5, 4, "167270");
  b.oval(px + dir, py - 1, 3, 2, "4fb994");
  b.r(px - 1, py - 3, 3, 1, "d5ff99");
  const bend = ty - py > 6 ? 1 : 0;
  const bx = tx - dir * (bend ? 1 : 4), by = py + (bend ? 3 : 0);
  b.poly("18364b", px, py - 4, bx + dir * 3, by - 1, tx, ty, px, py + 3);
  b.line(px + dir * 2, py - 1, bx, by, "8ee950", 3);
  b.line(bx, by, tx, ty, "bcfa63", 2);
  b.r(tx, ty, 1, 1, "fff6d8");
  if (a.venomMove === "arc" && m.warning) {
    const size = Math.round(4 * ease(a.time / a.windup));
    if (size) {
      b.oval(tx, ty, size, size, "35422a");
      b.oval(tx, ty, size - 1, size - 1, "b4ea39");
      b.r(tx - 1, ty - 1, 2, 1, "ffffb2");
    }
  }
  if (a.stuck && a.state === "recover" && ty >= feet - 1) {
    for (const side of [-1, 1]) {
      b.r(tx + side * 4 - 1, feet - 2, 3, 2, "cf8a49");
      b.r(tx + side * 6, feet - 3, 2, 1, "ffd685");
    }
  }
}
