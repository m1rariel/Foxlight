import { limit, lerp, mod, pal, surface } from './art.js';
import { hash } from './strata.js';

const CHUNK = 256, TOP = -136, BOTTOM = 288, FADE = 224;
const CACHE_LIMIT = 12;
const bounds = new WeakMap();
// Only the latest mountain backdrop is cached. Its terrain can be collected
// as soon as the player leaves, even if the next world never visits the snow.
let backdrop = new WeakMap();

// The profiles are hand-shaped from left saddle to right saddle. The shoulders,
// gaps and changes of grade carry through the snow and the exposed rock.
const peaks = [
  [0,0, 13,23, 25,25, 34,66, 39,68, 46,98, 51,88, 59,47, 70,51, 79,22, 100,0],
  [0,0, 11,17, 26,55, 37,72, 43,59, 52,80, 57,100, 64,79, 74,35, 91,16, 100,0],
  [0,0, 12,13, 30,42, 43,47, 54,80, 61,96, 68,92, 75,85, 83,49, 88,25, 100,0],
  [0,0, 9,24, 21,31, 33,82, 38,93, 47,57, 55,81, 64,69, 75,83, 87,29, 100,0],
  [0,0, 10,17, 28,24, 41,39, 52,75, 58,71, 66,97, 72,55, 82,52, 94,13, 100,0],
  [0,0, 17,20, 28,43, 40,51, 49,49, 56,68, 62,62, 70,34, 79,37, 89,11, 100,0],
];
const glaciers = [
  [0,0, 12,10, 23,23, 37,52, 49,86, 56,93, 62,70, 71,67, 83,25, 100,0],
  [0,0, 14,25, 26,62, 34,72, 42,46, 57,38, 69,46, 80,56, 90,33, 100,0],
  [0,0, 9,18, 19,56, 27,75, 36,64, 42,65, 50,87, 56,80, 67,33, 83,13, 100,0],
  [0,0, 16,44, 26,50, 37,74, 47,57, 57,41, 65,39, 82,19, 100,0],
];
const layers = [
  {
    profiles: peaks, span: 384, base: -49, rise: 108, salt: 0x726f,
    rock: pal('77769a 8988ac 9c9cbb acaac7'), snow: pal('a5aac6 b6bdd5 c7cbdf e4dfeb'),
    mist: pal('9a97b6 a4a2bd b2aec5 bcb9cf'), fault: 51, lean: .47, lift: 1,
  },
  {
    profiles: peaks, span: 325, base: -18, rise: 84, salt: 0x7349,
    rock: pal('435873 556a88 677f9d 7a90ad'), snow: pal('819bb6 9ab0c7 b5c9d8 d7dfe7'),
    mist: pal('7389a0 8196ab 8ca1b5 9aaebf'), fault: 35, lean: -.54, lift: .5,
  },
  {
    profiles: glaciers, span: 278, base: 12, rise: 53, salt: 0x6da1,
    rock: pal('38556f 466982 527991 62889d'), snow: pal('597f9c 7099b2 86aabd a2bdca'),
    mist: pal('59768b 648194 6e899b 7d96a6'), fault: 25, lean: .64, lift: .12,
  },
];

function frostBounds(map) {
  if (!bounds.has(map)) {
    const west = Math.ceil(map.west);
    let left = west, right = Math.ceil(map.east);
    // The generator has one surface frost interval, at the western end.
    while (left < right) {
      const mid = Math.floor((left + right) / 2);
      if (map.biomeAt(mid, 0) === 'frost') left = mid + 1;
      else right = mid;
    }
    bounds.set(map, [west, right]);
  }
  return bounds.get(map);
}

function meanElevation(map, x) {
  const left = Math.floor(x / 48) * 48;
  const a = map.ground(left - 144) + map.ground(left - 48) + map.ground(left + 48) + map.ground(left + 144);
  const b = map.ground(left - 96) + map.ground(left) + map.ground(left + 96) + map.ground(left + 192);
  return lerp(a, b, (x - left) / 48) / 4;
}

function ridgeColumns(layer, seed, left, horizon) {
  const columns = [];
  const right = left + horizon.length;
  const phase = hash(seed, layer.salt, 3) % layer.span;
  const knot = i => i * layer.span + phase + hash(seed, i, 9) % 97 - 48;
  const height = i => hash(seed, i, 21) % 24 - 12;
  let i = Math.floor((left - phase) / layer.span) - 1;
  for (let start = knot(i); start < right; start = knot(++i)) {
    const end = knot(i + 1);
    if (end <= left) continue;
    const n = hash(seed, i, 4);
    const profile = layer.profiles[2 * (n % (layer.profiles.length / 2)) + mod(i, 2)];
    const mirror = n & 0x200;
    const amplitude = layer.rise * (.73 + (n >>> 12) % 67 / 100);
    const a = height(i), b = height(i + 1);
    for (let x = Math.max(start, left); x < Math.min(end, right); x++) {
      const t = (x - start) / (end - start);
      const u = (mirror ? 1 - t : t) * 100;
      let j = 0;
      while (u > profile[j + 2]) j += 2;
      const slope = (profile[j + 3] - profile[j + 1]) / (profile[j + 2] - profile[j]);
      const rise = (profile[j + 1] + (u - profile[j]) * slope) * amplitude / 100;
      const grain = Math.sin(x * .19) * 1.7 + Math.sin(x * .57) * .9;
      const elevation = horizon[x - left];
      // Lower the far crests on high terrain so their snowy heads stay in
      // view as the player climbs, while the near glacier remains prominent.
      const shift = 54 + Math.min(0, elevation - 144) * .46 + Math.max(0, elevation - 208) * .8;
      const y = Math.round(42 + elevation * .26 + shift * layer.lift + layer.base + lerp(a, b, t) - rise + grain);
      // Snow settles more deeply on broad shoulders, with wind-cut gaps down
      // the exposed faces. The light stays on the same side of each range.
      const light = (mirror ? -slope : slope) > .3;
      const snow = Math.max(0, rise * .49 - Math.abs(slope) * 3.2 + grain * 2 + Math.sin(x * .088) * 6);
      columns.push({ y, snow, light });
    }
  }
  return columns;
}

function paintColumn(image, x, worldX, ridge, stop, layer, seed, depth, alpha) {
  const { y: crest, snow, light } = ridge;
  const wideFold = Math.sin(worldX * .024 + depth * 2) * 7;
  const thinFold = Math.sin(worldX * .13) * 2;
  const drift = Math.sin(worldX * .021 + depth * 3) * 4 + Math.sin(worldX * .009) * 7;
  const h = Math.sin(worldX * .015 + seed % 127 * .1 + depth * 2);
  for (let y = Math.max(TOP, crest); y < stop; y++) {
    const drop = y - crest;
    // Skewed faces create runnels and blue shadow cracks. Their spacing and
    // curvature vary along the face rather than tracing horizontal tile rows.
    const fold = worldX + y * layer.lean + wideFold + thinFold + drop * drop * .0011;
    const band = Math.floor(fold / layer.fault);
    const n = hash(seed, band, depth);
    const edge = fold - band * layer.fault;
    const cleft = edge - (6 + n % (layer.fault - 12));
    const face = (cleft < 0 ? (n >>> 5) & 1 : (n >>> 7) & 1) + 1;
    let grade = drop < 12 && light ? Math.min(3, face + 1) : face;
    const split = drop > 6 && drop < 95 && (n >>> 4) % 3 > 0;
    if (split && cleft > -2 && cleft < 0) grade = 0;
    if (split && cleft >= 0 && cleft < 2) grade = Math.min(3, grade + 1);
    const ice = depth === 2 && edge > 2 && edge < (n >>> 10) % 18 + 4;
    const powder = drop < snow + (split ? cleft * .2 : 0);
    const color = powder || ice ? layer.snow[grade] : layer.rock[grade];
    const rime = (y + drift + h * 2) % 61;
    const mist = drop > 19 && h > .18 && rime > 37 && rime < 39 + h * 4;
    image.data[(y - TOP) * image.w + x] = ((mist ? layer.mist[grade] : color) & 0xffffff) | alpha;
  }
}

function makeChunk(map, seed, left, right, edge) {
  const image = surface(right - left, BOTTOM - TOP);
  const horizon = Array.from({ length: image.w }, (_, x) => meanElevation(map, left + x));
  const ranges = layers.map(layer => ridgeColumns(layer, seed ^ layer.salt, left, horizon));
  for (let x = 0; x < image.w; x++) {
    const worldX = left + x;
    const t = limit((edge - 1 - worldX) / FADE);
    const alpha = Math.round(255 * t * t * (3 - 2 * t)) << 24;
    if (!alpha) continue;
    let stop = BOTTOM;
    for (let depth = layers.length - 1; depth >= 0; depth--) {
      const ridge = ranges[depth][x];
      paintColumn(image, x, worldX, ridge, stop, layers[depth], seed, depth, alpha);
      stop = Math.min(stop, ridge.y);
    }
  }
  return image;
}

export function drawFrost(b, g, cam) {
  if (b.offsetY + TOP >= b.h || b.offsetY + BOTTOM <= 0) return;
  const { map, mapSpec: { seed } } = g;
  const [west, edge] = frostBounds(map);
  const left = Math.max(west, cam), right = Math.min(edge, cam + b.w);
  if (left >= right) return;
  let cache = backdrop.get(map);
  if (!cache || cache.seed !== seed) {
    cache = { seed, chunks: new Map() };
    backdrop = new WeakMap([[map, cache]]);
  }
  const { chunks } = cache;
  for (let i = Math.floor(left / CHUNK); i * CHUNK < right; i++) {
    const start = Math.max(west, i * CHUNK);
    let image = chunks.get(i);
    if (image) chunks.delete(i);
    else image = makeChunk(map, seed, start, Math.min(edge, (i + 1) * CHUNK), edge);
    // The native compositor retains uploaded planes for the context lifetime.
    // Keep these generated chunks in the bounded JS cache instead.
    chunks.set(i, image);
    if (chunks.size > CACHE_LIMIT) chunks.delete(chunks.keys().next().value);
    b.blit(image, start - cam, TOP);
  }
}
