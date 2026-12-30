import {
  W,
  H,
  round,
  abs,
  floor,
  sqrt,
  cos,
  sin,
  TAU,
  max,
  min,
  random,
  mix,
  mod,
  limit,
  surface,
  pal,
  c,
} from './art.js';

import { CELL } from './grid.js';

export const GROUND = 208,
  WEST = -660,
  EAST = 1660,
  SPAWN = 256,
  BEACON = 823;
// Continuous height field, with small stone steps along the path and jumpable banks.
const heights = [
  [-700, 163],
  [-560, 179],
  [-463, 194],
  [-380, 209],
  [-270, 197],
  [-220, 186],
  [-122, 194],
  [-65, 209],
  [395, 202],
  [420, 195],
  [493, 202],
  [516, 209],
  [615, 192],
  [638, 175],
  [705, 193],
  [745, 182],
  [760, 171],
  [786, 160],
  [889, 169],
  [927, 187],
  [961, 198],
  [1030, 210],
  [1120, 195],
  [1250, 178],
  [1312, 201],
  [1442, 196],
  [1530, 180],
];
export const fires = [-511, 311, 1031, 1466];
export const beds = [179, 201, 223];

export function ground(x) {
  x = floor(x / CELL) * CELL + CELL / 2;
  let y = GROUND;
  for (const [a, b] of heights) {
    if (x < a) break;
    y = b;
  }
  return round(y / CELL) * CELL;
}

function cloud(seed, w, h) {
  const rand = random(seed);
  return surface(w + 16, h + 10, (b) => {
    const pale = pal('ffeab4 ffdca6 ffb694 f69794 c084ae');
    const lobes = [];
    for (let i = 0; i < 20; i++) {
      const x = rand(8, w - 5),
        z = Math.sin((Math.PI * x) / w);
      const r = rand(0.2, 0.52) * h * (z + 0.2);
      lobes.push([x, round(h - r * 0.24), r * 1.6, r]);
    }
    for (let i = 0; i < 4; i++) {
      for (let [x, y, a, r] of lobes) {
        b.oval(x + 2 * i, y + i * 2, a, r, pale[i]);
      }
    }
    for (let y = h - 1; y < h + 10; y++) {
      b.r(0, y, b.w, 1, 0);
      if (y < h + 5) b.r(rand(0, 14), y, w - rand(0, 21), 1, pale[y > h + 1 ? 1 : 2]);
    }
    for (let i = 0; i < 15; i++)
      b.r(rand(0, w - 25), h + rand(-6, 8), rand(4, 26), rand(1, 2), pale[floor(rand(1, 4))]);
  });
}
function pine(b, x, y, h, s, col, light, rng) {
  b.r(x - s * 0.02, y - h, 1 + floor(h / 48), h, col);
  for (let n = 0; n < 11; n++) {
    const u = n / 11,
      hw = s * (0.1 + 0.9 * u) * rng(0.68, 1.08),
      py = y - h + h * (u * 0.81);
    b.poly(
      col,
      x,
      py - 2,
      x - hw,
      py + h * 0.23,
      x - 1,
      py + 0.18 * h,
      x + hw,
      py + 0.22 * h,
      x + 2,
      py + h * 0.11,
    );
    if (light) b.poly(light, x, py, x - hw * 0.7, py + 0.18 * h, x - 2, py + 0.13 * h);
    for (let j = 0; j < hw * 0.8; j++) {
      const a = rng(-1, 1);
      const ix = x + hw * a,
        iy = py + h * (0.12 + abs(a) * 0.09);
      b.r(ix, iy, 1, rng(1, h * 0.054), col);
    }
  }
}
function peaks(seed, depth) {
  const b = surface(880, 170),
    rng = random(seed);
  const ramp = [
    pal('efa6ac d88fa9 c482a4 b87ba8 ffe1b4 ffbda2'),
    pal('bc88b1 9581ae 8a70a3 826498 ffb599 e99695'),
    pal('8076a0 68699a 5a5b88 525888 d28ca0 a77797'),
  ][depth];
  let edges = [[-51, 111]];
  if (depth === 0)
    edges = [
      [0, 116],
      [67, 65],
      [116, 100],
      [183, 55],
      [260, 125],
      [277, 116],
      [308, 136],
      [371, 85],
      [423, 108],
      [498, 49],
      [545, 106],
      [632, 89],
      [696, 120],
      [752, 51],
      [880, 103],
    ];
  if (depth === 1)
    edges = [
      [0, 128],
      [29, 93],
      [66, 108],
      [123, 68],
      [182, 132],
      [230, 102],
      [274, 142],
      [307, 150],
      [350, 125],
      [397, 73],
      [439, 110],
      [505, 69],
      [592, 151],
      [682, 80],
      [767, 125],
      [860, 66],
      [880, 75],
    ];
  if (depth === 2)
    edges = [
      [0, 80],
      [100, 143],
      [139, 120],
      [206, 146],
      [248, 135],
      [319, 161],
      [400, 131],
      [466, 96],
      [552, 138],
      [630, 156],
      [780, 109],
      [880, 145],
    ];
  for (let i = 1; i < edges.length; i++) {
    let [x1, y1] = edges[i - 1],
      [x2, y2] = edges[i];
    let n = 0;
    const sunlit = x1 < 300 === y2 > y1;
    for (let x = x1; x < x2; x++) {
      n = limit(n * 0.85 + rng(-1.9, 1.9), -6, 6);
      const y = round(y1 + ((y2 - y1) * (x - x1)) / (x2 - x1) + n + sin(x * 0.26) * 2);
      const sw = sin(x * 0.4) + 1.4 * sin(x * 0.21) + sin(x * 0.9);
      let k = y < (depth === 0 ? 91 : 94);
      let snow = round(limit((93 - y) * 0.34 + sw * 2 + rng(-1.5, 2.4), 0, 17));
      b.r(x, y, 1, 172 - y, ramp[sunlit ? 1 : 2]);
      let d = Math.max(0, round(10 + sw * 7 + rng(-2, 3)));
      b.r(x, y, 1, d, ramp[sunlit ? 0 : 3]);
      if (k && depth < 2) b.r(x, y, 1, snow, ramp[sunlit ? 4 : 5]);
      else if (sunlit && depth < 2) b.r(x, y, 1, rng(1, 4), ramp[5]);
      if (rng() < 0.3 && y < 130)
        b.line(x, y + snow, x + (sunlit ? -6 : 6), y + snow + rng(4, 21), ramp[sunlit ? 5 : 1]);
    }
  }
  for (let y = 116; y < 170; y++) {
    let k = limit((y - 116) / 54) * 0.6;
    for (let x = 0; x < b.w; x++)
      if (b.data[y * b.w + x]) b.p(x, y, mix(b.data[y * b.w + x], depth < 2 ? 'ffb79f' : 'b595b4', k));
  }
  return b;
}
function forest(seed, front) {
  const b = surface(1500, front ? 336 : 225),
    rng = random(seed);
  const cols = front ? pal('244b5a 275866 35646b 418578') : pal('465781 566691 676e93 9081a0');
  for (let n = 0; n < 2; n++) {
    for (let x = 0; x < b.w; x += rng(2, 7)) {
      const a = x - 370,
        f = abs(a - 272),
        rise = (1 - cos(a * 0.02 + 1.1)) * 10;
      let y = front ? 213 - min(9, f * 0.057) - rise * 0.44 : 181 - rise + sin(a * 0.035) * 3;
      y += n * 8;
      const h = front ? min(91, 7 + f * 0.13 + rise * 0.6) * rng(0.43, 1.2) : rng(10, 36);
      b.r(x - 4, y - 4, 9, 230 - y, cols[2 - n]);
      pine(b, x, y, h, h * rng(0.16, 0.27), cols[1 - n], cols[2 - n], rng);
    }
  }
  if (front) {
    // Deeper seeded valleys expose the shaded forest below the old skyline.
    for (let y = 225; y < b.h; y++) b.r(0, y, b.w, 1, mix('275866', '17263c', (y - 225) / 111));
    for (let x = 0; x < b.w; x += rng(5, 14)) {
      const y = rng(250, 333);
      b.r(x, y, 14, b.h - y, '1c3547');
      pine(b, x, y, rng(18, 59), rng(6, 12), '1c3547', '295263', rng);
    }
  }
  return b;
}
function starry(seed) {
  const R = random(seed);
  return Array.from({ length: 104 }, () => [R(0, W), R(1, 135), R(0, 6)]);
}
function repeatScenery(b, layer, x) {
  x = round(x);
  for (let i = floor(-x / layer.w), left = x + i * layer.w; left < b.w; i++, left += layer.w)
    b.blit(layer, left, 0, mod(i, 2) === 1);
}
export function makeSky() {
  const clouds = [
    [242, 46, 99, 15],
    [4, 46, 130, 35],
    [114, 66, 100, 21],
    [358, 41, 131, 32],
    [422, 79, 145, 23],
    [248, 103, 112, 7],
    [37, 93, 152, 11],
    [308, 72, 76, 6],
  ].map(([x, y, w, h], j) => [x, y, cloud(50 + j, w, h)]);
  const ridges = [peaks(301, 0), peaks(404, 1), peaks(606, 2)],
    pines = [forest(28, false), forest(543, true)],
    stars = starry(113);
  const sky = surface(W, 205),
    base = pal('5756aa 937dd7 db8dbc ffaba0 ffd885 ffe6ac');
  for (let i = 0; i < 160; i++) {
    const a = limit(i / 153) * 4.999;
    sky.r(0, i, W, 1, mix(base[floor(a)], base[floor(a) + 1], a % 1));
  }
  const rng = random(0x1213);
  const ripples = Array.from({ length: 325 }, () => {
    const x = rng(0, W), y = rng(159, 205);
    return [x, y, rng(0.1, 6), rng(1, 10), round(y)];
  });
  for (const layer of [sky, ...ridges, ...pines]) layer.freezeLayer();
  return function skyDraw(b, cam, t, night, islands = false, showOrb = true) {
    // Only the near pines extend below the distant forest.
    if (-b.offsetY >= pines[0].h) {
      if (-b.offsetY < pines[1].h) repeatScenery(b, pines[1], -370 - cam * 0.47);
      return;
    }
    const sx = round(295 - cam * 0.037),
      sy = 87 + round(sin(t * 0.011) * 7);
    for (let y = -b.offsetY; y < Math.min(0,b.h-b.offsetY); y++)
      b.r(0, y, b.w, 1, mix('383775', base[0], limit(1 + y / 135)));
    if (islands && b.offsetY > 0) {
      // High-altitude cloud banks and starlight above the valley skyline.
      for (let i = 0; i < 10; i++) {
        const y = -62 - i * 64;
        if (y + b.offsetY < -48 || y + b.offsetY > b.h) continue;
        const shift = cam * 0.18 + t * 1.8;
        for (let x = mod(i * 189 - shift + 160, 570) - 160; x < b.w; x += 570)
          b.blit(clouds[i % clouds.length][2], round(x), y);
        for (let x = mod(i * 87 - cam * 0.06, 193); x < b.w; x += 193) {
          b.star(round(x), y + 16, i % 3 ? 1 : 2, 'aaa6d9');
          b.p(round(x) + 71, y - 9, '8e8ec3');
        }
      }
    }
    for (let x = 0; x < b.w; x += W) b.blit(sky, x);
    if(showOrb)b.glow(sx, sy, 97, 'ffb437', 0.52);
    for (let [x, y, a] of clouds) {
      let dx = mod(x - t * 0.78 - cam * 0.076 + 160, 730) - 160;
      for (let x = dx; x < b.w; x += 730) b.blit(a, x, y);
    }
    for (let i = 0; i < 14; i++) {
      let x = mod(192 + i * 74 - t * 0.7 - cam * 0.1, 562) - 22,
        y = 93 + round(23 * sin(i * 8));
      for (; x < b.w; x += 562) b.r(x, y, 8 + (i % 6) * 4, 1, 'ffd59a');
    }
    if(showOrb) {
      b.glow(sx, sy, 49, 'ffc132', 0.68);
      b.oval(sx, sy, 20, 20, 'fff9cd');
      for (let i = 0; i < 4; i++)
        b.r(sx - 28 + i * 3, sy + 7 + i * 4, 46 + 5 * cos(i), i === 3 ? 2 : 1, 'ffe2a1');
    }
    if (night > 0) {
      b.shade(0, -b.offsetY, b.w, 157 + b.offsetY, '181848', night * 0.89);
      for (let [x, y, p] of stars) {
        const k = night * (0.66 + 0.34 * sin(t * 1.6 + p * 7));
        const col = mix('544880', 'fffbe3', k);
        for (; x < b.w + 2; x += W) {
          for (let v = y; v >= -b.offsetY - 2; v -= 144) {
            if (k > 0.88 && p < 1.6) b.star(x, v, 2, col);
            else b.p(x, v, col);
          }
        }
      }
      if(showOrb) {
        b.oval(sx, sy, 18, 18, mix('f8d489', 'fff6cb', night));
        if (night > 0.45)
          b.oval(sx + 7, sy - 5, 16, 16, mix('f2ce88', '362853', limit((night - 0.45) / 0.55)));
      }
    }
    for (let i = 0; i < 3; i++) repeatScenery(b, ridges[i], -cam * (0.063 + 0.046 * i));
    repeatScenery(b, pines[0], -370 - cam * 0.235);
    for (let i = 0; i < 5; i++) {
      let x = mod(217 + i * 11 + sin(i * 9) * 7 - t * 9 - cam * 0.18, W);
      const y = 81 + round(sin(t * 0.74 + i * 0.3) * 4) + i * 3;
      const h = round(sin(t * 4.8 + i * 7) * 1.5);
      for (; x < b.w + 3; x += W) {
        b.line(x, y, x - 3, y - 2 + h, '573963');
        b.line(x, y, x + 3, y - 2 + h, '573963');
      }
    }
    // The distant lake is below the camera during the climb to the islands.
    if (158 + b.offsetY < b.h) {
      for (let y = Math.max(158, Math.ceil(-b.offsetY)); y < Math.min(210, b.h-b.offsetY); y++)
        b.r(0, y, b.w, 1, mix('e4a6ad', '429ba9', limit((y - 158) / 34)));
      for (const ripple of ripples) {
        const y = ripple[1], row = ripple[4] + b.offsetY;
        if (row < 0 || row >= b.h) continue;
        const x = ripple[0], p = ripple[2], l = ripple[3];
        for (let u = mod(x + sin(t * 0.9 + p) * 4 - cam * 0.251, W); u < b.w; u += W) {
          const warm = abs(u - sx) < 8 + (y - 155) * 0.52 + 9 * sin(t * 1.2 + p * 4);
          const color = warm ? (p > 2 ? 'ffea9c' : 'ffbd7e') : p > 4 ? '89c7c7' : p < 2 ? 'bfa4c5' : '7799b5';
          b.r(u, ripple[4], l, 1, color);
        }
      }
    }
    if (night > 0) {
      for (let y = 42; y < 112; y++) b.shade(0, y, b.w, 1, '261840', night * ((y - 42) / 70) * 0.46);
      b.shade(0, 112, b.w, 46, '261840', night * 0.46);
      b.shade(0, 158, b.w, 53, '17123e', night * 0.58);
    }
    repeatScenery(b, pines[1], -370 - cam * 0.47);
  };
}

// Paint foliage in clusters. The same seeded branches are used for collisions, scenery and stumps.
const verdant = pal('182c42 193b46 1d5152 22665a 328653 59a950 94c844 cde55e fff28a');
const maple = pal('38253e 58324b 873849 a94143 d55336 ea7237 fa9c3d ffc961 ffe884');
const shaded = pal('19293e 1b3043 223f50 275261 28646b 327670 418578 63a984 93cd92');
export function tuft(b, x, y, w, h, cols, k, rng) {
  let parts = [];
  for (let i = 0; i < 19; i++) {
    let a = i * 2.39,
      d = i < 3 ? 0.2 : rng(0.36, 0.9);
    parts.push([x + w * d * cos(a), y + h * d * sin(a), rng(0.24, 0.56) * w, rng(0.3, 0.57) * h]);
  }
  for (let j = 0; j < 4; j++) {
    const color = cols[k + j];
    for (let [u, v, r, s] of parts) {
      const a = u + j * 0.12 * w,
        d = v - j * 0.15 * h;
      if (j === 3 && rng() < 0.34) continue;
      b.oval(a, d, r * (1 - j * 0.1), s * (1 - j * 0.12), color);
      for (let m = 0; m < 8; m++) {
        let e = rng(-3.2, 0),
          px = a + cos(e) * r,
          py = d + sin(e) * s;
        b.r(px, py, rng(1, 5), rng(1, 3), color);
      }
    }
  }
  for (let i = 0; i < w * 3; i++) {
    let a = rng(-Math.PI, 0),
      r = sqrt(rng());
    const u = x + cos(a) * r * w * 1.35 + 0.25 * w,
      v = y + sin(a) * r * h * 1.2 - 0.15 * h;
    let color = cols[k + (rng() < 0.22 ? 5 : rng() < 0.56 ? 2 : 4)];
    b.r(u, v, rng(1, 4), 2, color);
    b.r(u + 2, v - 1, rng(1, 3), 1, color);
  }
}
export function tendril(b, x, y, h, rng, cols = verdant) {
  for (let i = 0; i < h; i++) {
    let dx = round(sin(i * 0.3) * 1.5);
    b.p(x + dx, y + i, cols[2]);
    if (i % 4 === 0) {
      const s = i % 8 === 0 ? -1 : 1;
      b.r(x + dx + s * 2 - 1, y + i, 3, 2, cols[4]);
      b.r(x + dx + s * 3 - 1, y + i + 2, 2, 1, cols[3]);
      b.p(x + dx + s * 3, y + i, cols[6]);
      if (rng() < 0.23) b.p(x + dx + s, y + i + 3, 'ffe369');
    }
  }
}
export function tree(seed, h = 112, fall = false, back = false) {
  const rng = random(seed),
    colors = back ? shaded : fall ? maple : verdant;
  const w = 2 * round(h * 0.84) + 1,
    X = floor(w / 2),
    Y = h + 12,
    scale = h / 128,
    b = surface(w, h + 16);
  const wood = back ? pal('182f46 193749 214050 2c5060 3e6470') : pal('282035 38253b 603446 84434a bc6546');
  const sway = rng(-12, 10);
  for (let i = 0; i < 5; i++) {
    const x = X + rng(-21, 22);
    b.line(X, Y - 14, x, Y - 2, wood[0], 6);
    b.line(X + 1, Y - 13, x, Y - 2, wood[2], 4);
    b.line(X, Y - 11, x, Y - 3, wood[4], 1);
  }
  for (let i = 0; i < h * 0.69; i++) {
    const x = X + sin(i * 0.055) * 3 + (i / h) * sway;
    const r = (10 - (i / h) * 8 + max(0, 12 - i) * 0.51) * scale;
    b.r(x - r - 2, Y - i, r * 2 + 4, 1, wood[0]);
    b.r(x - r, Y - i, 2 * r, 1, wood[1]);
    for (let j = 0; j < 6; j++) {
      const v = x + (0.2 + j * 0.25 - 0.6) * r + sin(i * 0.12 + j) * 1.5;
      b.r(v, Y - i, (j % 2) + 1, 1, wood[j % 2 === 0 ? 2 : j > 3 ? 4 : 3]);
    }
    if (i % 15 < 3) b.r(x, Y - i, 5, 1, wood[1]);
  }
  for (let j = 0; j < 8; j++) {
    let s = j % 2 === 0 ? -1 : 1,
      xx = X + s * rng(28, 52) * scale,
      yy = Y - h * rng(0.48, 0.78);
    const xo = X + s * rng(15, 26) * scale,
      yo = Y - h * rng(0.32, 0.54);
    for (let i = 0; i < 3; i++) {
      b.line(X + 3, Y - 0.28 * h, xo, yo, wood[i], 9 - i * 3);
      b.line(xo, yo, xx, yy, wood[i], 6 - i * 2);
    }
    b.line(xo, yo - 3, xx, yy, wood[3], 2);
    if (!back && j % 3 === 0) tendril(b, xo, yo - 3, rng(13, 28), rng);
  }
  for (let s of [-1, 1]) {
    for (let j = 0; j < 5; j++)
      tendril(b, X + s * rng(14, 48) * scale, Y - rng(0.38, 0.56) * h, rng(9, h * 0.24), rng, colors);
    tuft(b, X + s * 37 * scale, Y - h * 0.52, 22 * scale, 16 * scale, colors, 0, rng);
    tuft(b, X + s * 46 * scale, Y - h * 0.66, 18 * scale, 16 * scale, colors, 1, rng);
  }
  tuft(b, X, Y - 0.59 * h, 31 * scale, 19 * scale, colors, 1, rng);
  for (let s of [-1, 1]) tuft(b, X + s * 25 * scale, Y - h * 0.76, 27 * scale, 15 * scale, colors, 2, rng);
  tuft(b, X + 5 * scale, Y - h * 0.88, 29 * scale, 14 * scale, colors, 3, rng);
  return b;
}
export function shrub(b, x, y, size, seed, cold = false) {
  const rng = random(seed);
  tuft(b, x, y - 4, size, size * 0.6, cold ? shaded : verdant, cold ? 0 : 1, rng);
  for (let i = 0; i < size * 1.5; i++) {
    const u = x + rng(-size, size),
      v = y + rng(-size * 0.6, 2);
    b.r(u, v, 3, 1, verdant[1]);
    b.r(u + 1, v + 1, 2, 1, verdant[2]);
  }
}

const ink = '2b2034';
function windowPane(b, x, y, w, h) {
  b.r(x - 3, y - 3, w + 6, h + 7, ink);
  b.r(x - 1, y - 1, w + 2, h + 2, '914444');
  for (let i = 0; i < h; i++) b.r(x, y + i, w, 1, mix('f37c32', 'fff58b', i / h));
  b.r(x + w / 2 - 1, y, 2, h, '763435');
  b.r(x, y + h / 2 - 1, w, 2, '693338');
  b.r(x - 3, y + h + 1, w + 6, 2, 'e58a47');
  b.r(x - 4, y + h + 3, w + 8, 1, ink);
  b.glow(x + w / 2, y + h / 2, 24, 'ff811d', 0.29);
}
function cabin(b, x, y) {
  const rng = random(661),
    timber = pal('302034 48263a 713340 a0483e bc603e d68748 ebb766');
  const tile = pal('402036 6d253e 962b3e c9403d ed623e ff9250 ffc16e');
  // Stone footing and walls.
  b.r(x - 51, y - 60, 108, 61, ink);
  for (let i = 0; i < 8; i++) {
    const v = y - 54 + i * 6;
    b.r(x - 49, v, 103, 5, timber[3]);
    b.r(x - 48, v + 1, 101, 2, timber[4]);
    b.r(x - 46, v + 1, 68, 1, timber[5]);
    for (let n = 0; n < 11; n++)
      b.r(x + rng(-45, 40), v + rng(1, 4), rng(1, 8), 1, timber[rng() < 0.5 ? 2 : 5]);
  }
  for (let i = 0; i < 12; i++) {
    const u = x - 50 + i * 9;
    b.r(u, y - 7, 8, 6, '59404e');
    b.r(u, y - 7, 8, 2, '96605c');
    b.p(u + 2, y - 4, 'ae7a65');
  }
  for (let dx of [-50, -14, 15, 51]) {
    b.r(x + dx, y - 54, 6, 49, timber[0]);
    b.r(x + dx + 1, y - 51, 3, 44, timber[2]);
    b.r(x + dx + 4, y - 42, 1, 32, timber[5]);
  }
  b.r(x - 11, y - 36, 26, 34, ink);
  b.oval(x + 1, y - 34, 12, 8, ink);
  for (let i = 0; i < 5; i++) {
    const v = round(36 + 4 * sin((i * Math.PI) / 4));
    b.r(x - 8 + i * 4, y - v, 3, v - 4, timber[3]);
    b.r(x - 8 + i * 4, y - v, 1, v - 4, timber[4]);
  }
  b.oval(x + 1, y - 30, 7, 7, ink);
  b.oval(x + 1, y - 30, 5, 5, 'ffd460');
  b.r(x, y - 35, 2, 11, '973c2c');
  b.r(x - 4, y - 30, 11, 1, '973c2c');
  b.r(x - 7, y - 14, 17, 2, timber[2]);
  b.r(x + 6, y - 19, 4, 4, ink);
  b.r(x + 6, y - 19, 3, 2, 'ffe371');
  for (let i = 0; i < 3; i++) {
    b.r(x - 12 - i * 3, y - 6 + i * 2, 27 + i * 6, 3, ink);
    b.r(x - 11 - i * 3, y - 6 + i * 2, 25 + i * 6, 1, timber[5]);
  }
  for (let dx of [-38, 25]) {
    windowPane(b, x + dx, y - 37, 16, 19);
    b.r(x + dx - 2, y - 13, 21, 5, '562d3e');
    b.r(x + dx - 1, y - 12, 19, 2, 'a8543e');
    for (let i = 0; i < 12; i++) {
      const u = x + dx + rng(-2, 17),
        v = y + rng(-18, -14);
      b.r(u, v, 3, 3, '4c9a4c');
      b.r(u + 1, v - 1, 2, 2, rng() < 0.5 ? 'ffdb59' : 'ff6d77');
    }
  }
  // Chimney and overlapping terracotta shingles.
  b.r(x + 26, y - 105, 17, 45, ink);
  for (let j = 0; j < 9; j++)
    for (let i = 0; i < 2; i++) {
      const u = x + 28 + i * 7,
        v = y - 103 + j * 5;
      b.r(u, v, 6, 4, i ? 'a8645c' : '734357');
      b.r(u + 1, v, 5, 1, i ? 'dd9370' : 'a36564');
    }
  b.r(x + 23, y - 107, 23, 7, ink);
  b.r(x + 24, y - 105, 21, 3, 'ac625b');
  b.r(x + 25, y - 106, 19, 2, 'eb9566');
  b.r(x - 60, y - 55, 124, 10, timber[0]);
  for (let j = 0; j < 8; j++) {
    const v = y - 90 + j * 5,
      l = x - 39 - j * 3,
      w = 83 + j * 6;
    b.r(l - 2, v - 1, w + 4, 9, tile[0]);
    b.r(l, v, w, 6, tile[2]);
    for (let u = l + 1; u < l + w - 2; u += 8) {
      const k = rng() < 0.31 ? 3 : 2;
      b.r(u, v + 1, 7, 6, tile[1]);
      b.r(u, v, 7, 5, tile[k]);
      b.r(u + 1, v, 5, 3, tile[k + 1]);
      b.r(u + 1, v, 4, 1, tile[k + 2]);
    }
  }
  for (let j = 0; j < 2; j++) b.r(x - 42 - j, y - 94 + 3 * j, 88 + j * 2, 3, tile[j ? 3 : 5]);
  b.poly(timber[0], x - 40, y - 45, x, y - 109, x + 42, y - 45);
  for (let i = 0; i < 11; i++) {
    let w = round(i * 3.1) + 3;
    b.r(x - w, y - 98 + i * 5, w * 2 + 1, 4, timber[i % 3 === 0 ? 2 : 3]);
    b.r(x - w, y - 95 + i * 5, w * 2, 1, timber[4]);
  }
  for (let s of [-1, 1]) {
    b.line(x, y - 105, x + 40 * s, y - 48, ink, 8);
    b.line(x, y - 105, x + 40 * s, y - 48, timber[5], 4);
    b.line(x, y - 109, x + 41 * s, y - 52, tile[1], 5);
    for (let i = 0; i < 11; i++) {
      const u = x + round(i * 3.95) * s,
        v = y - 109 + round(i * 5.5);
      b.r(u - 3, v - 1, 7, 4, tile[4]);
      b.r(u - 3, v - 2, 7, 2, tile[5]);
    }
    b.line(x + s * 30, y - 50, x + s * 14, y - 34, timber[1], 5);
    b.line(x + s * 30, y - 50, x + s * 14, y - 34, timber[5], 2);
  }
  b.oval(x, y - 70, 14, 14, ink);
  b.oval(x, y - 70, 12, 12, timber[5]);
  b.oval(x, y - 70, 10, 10, timber[1]);
  b.oval(x, y - 70, 8, 8, 'ffcf56');
  b.r(x - 1, y - 79, 3, 19, timber[2]);
  b.r(x - 8, y - 71, 17, 2, timber[2]);
  b.glow(x, y - 70, 26, 'ff7b12', 0.42);
  for (let dx of [-59, -48, 42, 55]) {
    for (let j = 0; j < 5; j++) tendril(b, x + dx + rng(-4, 6), y - 53, rng(6, 23), rng);
    tuft(b, x + dx, y - 52, 6, 3, verdant, 1, rng);
  }
}
export function lamp(b, x, y, t) {
  b.r(x, y - 14, 1, 11, ink);
  b.r(x - 4, y - 6, 9, 10, ink);
  b.r(x - 2, y - 8, 5, 13, ink);
  b.r(x - 3, y - 5, 7, 7, 'ee6c25');
  b.r(x - 2, y - 4, 5, 6, 'ffbe36');
  b.r(x - 1, y - 3, 3, 4, 'fffbb1');
  b.r(x - 4, y - 7, 9, 1, 'c9754e');
  b.p(x, y + 5, 'ffcd58');
  b.glow(x, y - 1, 29, 'ff871c', 0.48 + 0.08 * sin(t * 5 + x));
  b.glow(x, y - 1, 11, 'ffbb20', 0.39);
}

function fence(b, x, n) {
  const y = ground(x + WEST);
  for (let i = 0; i < 2; i++) {
    const v = y - 19 + 9 * i;
    b.r(x, v, n * 19 + 2, 6, '492638');
    b.r(x, v + 1, n * 19 + 2, 3, 'a5553f');
    b.r(x, v + 1, n * 19 + 2, 1, 'e29456');
  }
  for (let i = 0; i <= n; i++) {
    let u = x + i * 19;
    b.r(u - 3, y - 24, 7, 24, ink);
    b.r(u - 2, y - 22, 5, 21, '84413c');
    b.r(u - 2, y - 23, 2, 22, 'c27746');
    b.r(u - 2, y - 24, 5, 2, 'ffc170');
    b.p(u, y - 18, '5d3d4d');
    b.p(u, y - 19, 'ffc966');
  }
}
function mill(b, x, y, t) {
  for (let j = 0; j < 4; j++) {
    const a = (TAU * j) / 4 + t * 0.58,
      dx = cos(a),
      dy = sin(a);
    const pt = (d, q) => [x + d * dx + q * dy, y + d * dy - q * dx];
    b.line(x, y, ...pt(28, 0), '6b4760', 2);
    b.poly('e49c87', ...pt(9, 0), ...pt(26, 0), ...pt(26, 6), ...pt(9, 3));
    b.line(...pt(9, 1), ...pt(26, 1), 'ffe0a2', 2);
    for (let i = 11; i < 27; i += 4) b.line(...pt(i, 1), ...pt(i, i / 5), 'af6b67');
  }
  b.oval(x, y, 3, 3, '724451');
  b.oval(x, y, 2, 2, 'ffbe61');
}
function props(b, X) {
  const rng = random(90),
    x = 109 - X,
    y = GROUND;
  fence(b, x - 88, 3);
  fence(b, x + 44, 4);
  cabin(b, x, y);
  for (let i = 0; i < 6; i++) {
    let u = x - 60 + (i % 3) * 8,
      v = y - 6 - floor(i / 3) * 8;
    b.oval(u, v, 6, 6, ink);
    b.oval(u, v, 4, 4, 'cf7a42');
    b.oval(u, v, 2, 2, '884638');
    b.p(u, v, 'ffbe69');
  }
  b.r(x + 50, y - 35, 3, 35, ink);
  b.r(x + 50, y - 33, 1, 30, 'db9056');
  b.r(x + 43, y - 38, 17, 13, ink);
  b.r(x + 44, y - 37, 15, 10, 'bd3a39');
  b.oval(x + 55, y - 34, 4, 4, 'f05644');
  b.r(x + 51, y - 34, 9, 7, '722f3a');
  b.r(x + 52, y - 34, 6, 2, 'ffac60');
  b.r(x + 44, y - 44, 2, 15, 'e69739');
  b.r(x + 45, y - 44, 6, 4, 'fe5652');
  for (let u of [-412, 489, 980, 1482]) {
    let v = ground(u),
      xx = u - X;
    b.r(xx - 2, v - 33, 5, 33, ink);
    b.r(xx - 1, v - 33, 2, 31, 'cf7747');
    b.poly(ink, xx - 12, v - 33, xx + 9, v - 33, xx + 16, v - 26, xx + 9, v - 20, xx - 12, v - 20);
    b.r(xx - 11, v - 31, 20, 9, 'ad533b');
    b.r(xx - 10, v - 31, 18, 1, 'ed9651');
    b.line(xx - 5, v - 27, xx + 7, v - 27, 'ffe481', 2);
    b.line(xx + 3, v - 30, xx + 7, v - 27, 'ffe481', 2);
    b.line(xx + 3, v - 24, xx + 7, v - 27, 'ffe481', 2);
  }
  for (let u of [-595, -580, -565, 800, 837, 849, 1368]) {
    const v = ground(u),
      xx = u - X,
      h = u < 0 ? 27 : 18;
    b.r(xx - 2, v - h, 5, h, ink);
    b.r(xx - 1, v - h + 1, 2, h - 2, 'b3785b');
    for (let i = 0; i < 6; i++) b.r(xx + rng(-6, 6), v - rng(3, h), 2, 3, '789a38');
  }
  for (let u of [-300, 1113, 1495]) {
    const v = ground(u) - 56,
      xx = u - X;
    b.poly('794459', xx - 18, v + 58, xx - 9, v, xx + 9, v, xx + 18, v + 58);
    b.poly('da8760', xx - 18, v + 58, xx - 9, v, xx + 4, v, xx + 6, v + 58);
    b.poly('813348', xx - 16, v, xx, v - 18, xx + 16, v);
    windowPane(b, xx - 4, v + 22, 8, 11);
  }
}
function meadow(x, y, w, b, rng, flowers) {
  for (let i = 0; i < w * 0.78; i++) {
    const u = x + rng(0, w),
      vv = y || ground(u + WEST);
    let h = rng(2, 7);
    b.line(u, vv, u + rng(-4, 3), vv - h, verdant[floor(rng(1, 6))], rng() < 0.28 ? 2 : 1);
    if (flowers && rng() < 0.075) {
      let tint = ['ffa355', 'ffe689', 'ff7f9d', 'f2f4d0', 'bb97ec'][floor(rng(0, 5))];
      let v = vv - h - rng(2, 6);
      b.line(u, vv, u, v, '3a7752');
      b.r(u - 2, v - 1, 5, 2, tint);
      b.r(u - 1, v - 2, 3, 4, tint);
      b.r(u, v - 1, 2, 2, 'ffdc4d');
    }
  }
}
function soil(b, x, y, rng) {
  const cols = pal('3a263a 512e40 673846 874745 b96247 c67849 e79049');
  b.r(x, y, 1, H - y, '362338');
  const g = 6 + round(2 * sin(x * 0.31) + 2 * cos(x * 0.09) + rng(-1, 1));
  for (let i = 0; i < 4; i++) b.r(x, y, 1, round(56 - 12 * i + sin(x * 0.06) * 4 + rng(0, 4)), cols[i + 1]);
  b.r(x, y, 1, g + 9, cols[2]);
  b.r(x, y, 1, g + 6, cols[3]);
  b.r(x, y, 1, g + 4, cols[5]);
  b.r(x, y, 1, g + 3, verdant[1]);
  b.r(x, y, 1, g, verdant[3]);
  b.r(x, y, 1, g - 2, verdant[5]);
  b.r(x, y, 1, rng(1, 3), 'c5da4d');
  b.p(x, y, rng() < 0.5 ? 'eada57' : 'f9f384');
}

export function makeLand() {
  const rng = random(0x1dfa),
    w = EAST - WEST,
    // The generated map continues past both edges of the original artwork.
    margin = 176,
    back = surface(w + 2 * margin, H),
    b = surface(w, H);
  for (let i = 15; i < w; i += rng(13, 40)) {
    const x = i + WEST;
    if (x > 205 && x < 340) continue;
    shrub(back, i + margin, ground(x), rng(8, 21), i * 2, rng() < 0.5);
  }
  props(back, WEST - margin);
  for (let i = 0; i < w; i++) {
    const y = ground(i + WEST);
    soil(b, i, y, rng);
    meadow(
      i + margin,
      y,
      i + WEST > 165 && i + WEST < 342 ? 0.8 : 1.2,
      back,
      rng,
      !(i + WEST > 165 && i + WEST < 260),
    );
  }
  for (let n = 0; n < w * 1.3; n++) {
    const x = round(rng(0, w)),
      h = rng(14, 101),
      y = ground(x + WEST) + h;
    if (y >= H) continue;
    const r = round(rng(1, 5) + h * 0.041),
      z = round(r * 0.65);
    const cols =
      h < 26
        ? ['643441', '914642', 'b45940', 'd47b44']
        : h < 45
          ? ['412637', '613443', '824047', 'a85546']
          : ['2b2136', '382437', '49293e', '603042'];
    b.oval(x, y, r, z, cols[0]);
    b.oval(x, y - 1, r - 1, z - 1, cols[1]);
    b.r(x - r * 0.44, y - z, r, 1, cols[2]);
    b.r(x - r * 0.6, y - z + 1, r * 0.48, 1, cols[3]);
  }
  for (let n = 0; n < w * 6; n++) {
    const x = rng(1, w),
      h = rng(2, 89),
      y = ground(x + WEST) + h;
    if (h < 9) b.r(x, y, 2, 1, verdant[floor(rng(2, 7))]);
    else
      b.r(
        x,
        y,
        rng(1, 3),
        rng(1, 2),
        h < 21 ? '994640' : rng() < 0.66 ? '392337' : h < 47 ? 'b45d43' : '69334a',
      );
  }
  for (let i = 0; i < w; i += rng(14, 50)) {
    let y = ground(i + WEST);
    for (let n = 0; n < 3; n++) tendril(b, i + rng(0, 8), y + 3, rng(5, 22), rng);
  }
  for (let x of [-530, -172, 42, 387, 585, 713, 1026, 1292, 1506]) {
    for (let i = 0; i < 8; i++) {
      const u = x - WEST + rng(-15, 15),
        v = ground(x) + rng(30, 53);
      b.oval(u, v, 4, 4, '261c35');
      b.r(u - 2, v - 2, 5, 4, '5e4d96');
      b.r(u - 1, v - 2, 4, 2, '5eb4ce');
      b.r(u - 1, v - 2, 2, 1, 'b9f4f3');
    }
  }
  const land = b;
  const deep = surface(256, 96, tile => {
    const rng = random(0xb491);
    tile.r(0, 0, tile.w, tile.h, '362338');
    for (let i = 0; i < 280; i++) {
      const x = rng(0, tile.w), y = rng(2, tile.h - 2);
      const color = rng() < 0.65 ? '3c273a' : '302036';
      tile.oval(x, y, rng(1, 5), rng(1, 2), color);
    }
  });
  for (const layer of [land, back, deep]) layer.freezeLayer();
  return function world(b, t, cam, generated = false) {
    if (generated && -b.offsetY >= H) return;
    const off = WEST - cam;
    b.blit(back, off - margin, 0);
    for (const u of [-300, 1113, 1495])
      if (abs(u - cam - b.w / 2) < b.w / 2 + 54) mill(b, u - cam, ground(u) - 56, t);
    if (cam < 187 && cam + b.w > 92) {
      for (let j = 0; j < 10; j++) {
        const a = mod(j * 0.1 + t * 0.18, 1);
        let x = 143 - cam + a * 25 + sin(a * 9 + t * 1.6) * 4,
          y = GROUND - 112 - a * 51;
        const sampleX = round(x);
        const col = sampleX >= 0 && sampleX < b.w && b.data[sampleX + (round(y) + b.offsetY) * b.w];
        if (col) b.oval(x, y, 2 + a * 6, 2 + a * 4, mix(col, 'ffe7cc', 0.43 * (1 - a)));
      }
      lamp(b, 89 - cam, GROUND - 34, t);
      lamp(b, 131 - cam, GROUND - 34, t);
    }
    if (generated) b.blit(land, off);
    else repeatScenery(b, land, off);
    if (generated) return;
    for (let y = H + max(0, floor((-b.offsetY - H) / deep.h)) * deep.h; y < b.h - b.offsetY; y += deep.h)
      for (let x = 0; x < b.w; x += deep.w) b.blit(deep, x, y);
  };
}
