import { H, surface } from './art.js';
import { CELL, CHUNK_CELLS, materialAt } from './grid.js';
import { drawBiomes } from './biome-surface.js';
import { paintStrata, finishStrata } from './cave-art.js';
import { WEST, EAST, shrub } from './valley.js';
import { paintVein } from './workshop-art.js';
import { materialTile } from './material-art.js';
import { houseTile } from './house-art.js';

// Small immutable tiles keep painting proportional to the viewport, including
// when the saved delta contains changes in distant parts of the valley.
const tiles = new Map();
const colors = {
  dirt: {
    front: ['673846', '512e40', '874745', 'b96247'],
    back: ['302338', '291e31', '3b293d', '483044'],
    light: 'c67849',
  },
  stone: {
    front: ['494052', '352c43', '605367', '7b687b'],
    back: ['272333', '201d2d', '312a3e', '3c3348'],
    light: '978092',
  },
};

// These are visual palettes only: collision and drops still use grid materials.
const biomeColors = {
  mushroom: ['554064', '33283f', '76547d', 'a3759a'],
  desert: ['b58a59', '856044', 'd4a970', 'efd392'],
  frost: ['6895ac', '3b627e', '91bdcf', 'd0e9e9'],
  jungle: ['475542', '293c36', '65754b', '91a16a'],
  crystal: ['50496a', '302c4b', '73618b', 'a18bb5'],
  depths: ['49383e', '2b2834', '725048', 'ae6a4c'],
  sky: ['74718a', '48465f', '9691a8', 'c5bfcf'],
};
function paletteFor(material, biome) {
  const ramp = biomeColors[biome];
  if (!ramp) return colors[material] || colors.stone;
  return { front: ramp, back: [ramp[1], '211e32', ramp[0], ramp[2]], light: ramp[3] };
}

function tile(material, layer, variant, biome = '') {
  const key = `${material}/${layer}/${variant}/${biome}`;
  if (tiles.has(key)) return tiles.get(key);
  const palette = paletteFor(material, biome);
  const [base, dark, mid, light] = palette[layer];
  const image = surface(CELL, CELL, b => {
    b.r(0, 0, CELL, CELL, base);
    // The texture stops inside each cell; only exposed edges get an outline.
    // Neighbouring full blocks therefore form continuous soil and rock.
    if (material === 'dirt') {
      for (let i = 0; i < 5; i++) {
        const x = 1 + (i * 7 + variant * 3) % 12;
        const y = 2 + (i * 5 + variant * 7) % 12;
        b.r(x, y, 3, 2, i % 2 ? dark : mid);
        if (i % 2 === 0) b.r(x, y, 2, 1, light);
      }
    } else {
      const shift = variant % 3;
      b.r(2, 3 + shift, 8, 4, dark);
      b.r(3, 2 + shift, 7, 3, mid);
      b.r(3, 2 + shift, 4, 1, light);
      b.r(8, 10 - shift, 6, 4, dark);
      b.r(9, 9 - shift, 5, 3, mid);
      b.r(9, 9 - shift, 3, 1, light);
      b.p(3 + shift, 12, mid);
      if (layer === 'front') paintVein(b, 0, 0, material, !!(variant & 1));
      if (material === 'ore' || material === 'rareOre') {
        for (const [x, y] of [[3, 8 + shift], [7, 5 + shift], [11, 3 + shift]]) {
          b.r(x - 1, y, 5, 4, '242138');
          b.r(x, y - 1, 3, 4, material === 'rareOre' ? 'a45a91' : '337c99');
          b.r(x, y, 2, 2, material === 'rareOre' ? 'efb968' : '58dcd1');
          b.r(x + 1, y - 1, 2, 1, material === 'rareOre' ? 'fff2b0' : 'dbfff0');
        }
      }
    }
  });
  image.freezeLayer();
  tiles.set(key, image);
  return image;
}

function woodland(b, g, cam) {
  if (-b.offsetY > 360) return;
  for (let i = Math.floor((cam - 128) / 96); i * 96 < cam + b.w + 128; i++) {
    const hash = Math.imul(i ^ g.mapSpec.seed, 0x9e3779b9) >>> 0;
    const x = i * 96 + hash % 53;
    if (x >= WEST && x < EAST) continue;
    const y = g.map.ground(x);
    shrub(b, x - cam, y, 10 + hash % 12, hash, true);
  }
}

export function drawTerrain(b, g, cam) {
  if (g.map.biomeAt) { drawBiomeTerrain(b, g, cam); return; }
  if (g.mapSpec) woodland(b, g, cam);
  const grid = g.grid;
  const { west, east, bottom: worldBottom, baseAt } = g.map;
  const left = Math.max(Math.floor(west / CELL) * CELL, Math.floor(cam / CELL) * CELL);
  const right = Math.min(Math.ceil(east / CELL) * CELL, cam + b.w);
  const top = Math.floor(-b.offsetY / CELL) * CELL;
  const bottom = Math.min(worldBottom, b.h - b.offsetY);
  for (let x = left; x < right; x += CELL) {
    const outside = g.mapSpec && (x < Math.ceil(WEST / CELL) * CELL || x + CELL > EAST);
    const surface = g.map.ground(x);
    const cx = Math.floor(x / CELL);
    const chunk = grid.chunks[Math.floor(cx / CHUNK_CELLS)];
    for (let y = top; y < bottom; y += CELL) {
      const cy = Math.floor(y / CELL);
      // makeLand already contains the original artwork above H. Preserve it
      // until a player edits this cell; deeper ground has no baked artwork.
      if ((!outside && y < H || outside && y < surface) && !chunk?.[`${cx},${cy}`]) continue;
      const sx = x - cam;
      const front = materialAt(grid, x, y, 'front', baseAt);
      const back = materialAt(grid, x, y, 'back', baseAt);
      const variant = (Math.imul(cx, 17) ^ Math.imul(cy, 31)) & 3;
      const construction = houseTile(front) ?? materialTile(front);
      if (construction || !front) {
        // Never reveal the old makeLand soil through a mined foreground cell.
        if (back) b.blit(back==='wall' ? houseTile('wall') : tile(back, 'back', variant), sx, y);
        else if (y >= surface) b.r(sx, y, CELL, CELL, '181827');
        if (construction) b.blit(construction, sx, y);
        continue;
      }
      b.blit(tile(front, 'front', variant), sx, y);
      const palette = colors[front] || colors.stone;
      if (!materialAt(grid, x, y - CELL, 'front', baseAt)) {
        if (outside && y === surface && front === 'dirt') {
          b.r(sx, y, CELL, 5, '345943');
          b.r(sx, y, CELL, 3, '77a640');
          b.r(sx, y, CELL, 1, 'c9dc61');
          for (let i = 0; i < 3; i++) {
            const bx = sx + (i * 5 + variant) % 14;
            b.r(bx, y - 1 - variant, 1, 2 + variant, 'a8c94b');
            b.r(bx + 1, y - 1, 1, 2, '83b844');
          }
        } else {
          b.r(sx, y, CELL, 1, palette.light);
          b.r(sx + 1, y + 1, CELL - 2, 1, palette.front[2]);
        }
      }
      if (!materialAt(grid, x - CELL, y, 'front', baseAt))
        b.r(sx, y + 1, 1, CELL - 1, palette.front[2]);
      if (!materialAt(grid, x + CELL, y, 'front', baseAt))
        b.r(sx + CELL - 1, y + 1, 1, CELL - 1, palette.front[1]);
      if (!materialAt(grid, x, y + CELL, 'front', baseAt))
        b.r(sx, y + CELL - 1, CELL, 1, palette.front[1]);
    }
  }
}

// Paint every visible v3 cell, including islands and player edits at negative Y.
// Only the original valley artwork is retained, and never over a grid delta.
function drawBiomeTerrain(b, g, cam) {
  drawBiomes(b, g, cam);
  const { grid, map } = g;
  // Include offscreen glow sources and composite after the last solid tile.
  const lights = [], posts = [];
  const pad = g.mapSpec.generatorVersion >= 4 && b.h - b.offsetY >= 21 * CELL ? 5 * CELL : 0;
  const left = Math.max(Math.floor(map.west / CELL) * CELL, Math.floor((cam - pad) / CELL) * CELL);
  const right = Math.min(map.east, cam + b.w + pad);
  const top = Math.floor((-b.offsetY - pad) / CELL) * CELL;
  // A tuft on the first hidden row can extend five pixels into the viewport.
  const bottom = Math.min(map.bottom, b.h - b.offsetY + Math.max(pad,5));
  const at = (x, y) => materialAt(grid, x, y, 'front', map.baseAt);
  for (let x = left; x < right; x += CELL) {
    const cx = Math.floor(x / CELL);
    const ground = map.ground(x);
    const chunk = grid.chunks[Math.floor(cx / CHUNK_CELLS)];
    for (let y = top; y < bottom; y += CELL) {
      const cy = Math.floor(y / CELL);
      const biome = map.biomeAt(x, y);
      const original = biome === 'valley' && x >= WEST && x + CELL <= EAST && y >= 0 && y < H && !chunk?.[`${cx},${cy}`];
      const textured = g.mapSpec.generatorVersion >= 4 && y >= 0;
      // Fade the painted valley into the generated soil on both banks and below.
      const cover = original ? Math.min(1, (x-WEST-80)/96, (EAST-x-96)/96, (H-y-16)/64) : 0;
      if (original && (!textured || y < ground)) continue;
      const sx = x - cam;
      const front = at(x, y);
      const back = materialAt(grid, x, y, 'back', map.baseAt);
      const construction = houseTile(front) ?? materialTile(front);
      if (construction || (!front && back==='wall')) {
        if (back==='wall') b.blit(houseTile('wall'), sx, y);
        else if (textured && (back || y >= ground))
          paintStrata(b, g, biome, sx, x, y, null, back, at, lights, posts, Math.max(0, cover));
        else if (back) b.blit(tile(back, 'back', (Math.imul(cx, 17) ^ Math.imul(cy, 31)) & 3, biome), sx, y);
        else if (y >= ground) b.r(sx, y, CELL, CELL, '181827');
        if (construction) b.blit(construction, sx, y);
        continue;
      }
      if (textured && (front || back || y >= ground)) {
        // A shallow seam can sit entirely inside the prepainted valley.
        if (cover < 1) paintStrata(b, g, biome, sx, x, y, front, back, at, lights, posts, Math.max(0,cover));
        if (front) paintVein(b, sx, y, front, !!((cx ^ cy) & 1));
        continue;
      }
      const variant = (Math.imul(cx, 17) ^ Math.imul(cy, 31)) & 3;
      if (!front) {
        if (back) b.blit(tile(back, 'back', variant, biome), sx, y);
        // Empty sky stays transparent; it must never acquire underground fill.
        else if (y >= ground) b.r(sx, y, CELL, CELL, '181827');
        if (map.secretAt?.(x, y)) {
          b.line(sx + 3, y + 8, sx + 8, y + 2, '62979f');
          b.line(sx + 8, y + 2, sx + 13, y + 8, '62979f');
          b.line(sx + 13, y + 8, sx + 8, y + 14, '62979f');
          b.line(sx + 8, y + 14, sx + 3, y + 8, '62979f');
          for (const [dx, dy] of [[3, 8], [8, 2], [13, 8], [8, 14], [8, 8]]) {
            b.r(sx + dx - 1, y + dy - 1, 3, 3, 'a8d7ce');
            b.p(sx + dx, y + dy, 'fff3c8');
          }
        }
        continue;
      }
      b.blit(tile(front, 'front', variant, biome), sx, y);
      const palette = paletteFor(front, biome);
      const above = !at(x, y - CELL), below = !at(x, y + CELL);
      const west = !at(x - CELL, y), east = !at(x + CELL, y);
      if (above) {
        b.r(sx, y, CELL, 1, palette.light);
        b.r(sx + 1, y + 1, CELL - 2, 1, palette.front[2]);
        if (front === 'dirt') {
          const turf = biome === 'desert' ? ['efcf8b', 'dcb473']
            : biome === 'frost' ? ['eff8f2', 'b9dbe0']
            : biome === 'mushroom' ? ['bc81b8', '785e96']
            : biome === 'jungle' ? ['9dba57', '557a45']
            : ['c9dc84', '6c9953'];
          b.r(sx, y, CELL, 3, turf[1]);
          b.r(sx, y, CELL, 1, turf[0]);
          if (!['desert', 'frost'].includes(biome)) for (let i = 0; i < 3; i++) {
            b.r(sx + (i * 5 + variant) % 14, y - 2, 1, 3, turf[0]);
          }
        }
      }
      if (west) b.r(sx, y + 1, 1, CELL - 1, palette.front[2]);
      if (east) b.r(sx + CELL - 1, y + 1, 1, CELL - 1, palette.front[1]);
      if (below) b.r(sx, y + CELL - 1, CELL, 1, palette.front[1]);
      // Minerals and ice belong to the remaining rock, so mining removes them.
      if ((above || below || west || east) && front === 'stone') {
        if (biome === 'crystal') {
          b.line(sx + 5, y + 12, sx + 8, y + 3, '776ec0', 3);
          b.line(sx + 8, y + 3, sx + 10, y + 11, 'b1b5ee', 2);
          b.line(sx + 8, y + 4, sx + 7, y + 9, 'e2f8f2');
          b.r(sx + 11, y + 10, 3, 3, '76b8b8');
        } else if (biome === 'frost') {
          b.r(sx + 3, y + 3, 9, 2, 'abdae5');
          b.line(sx + 4, y + 4, sx + 9, y + 12, 'd5f3ed');
          b.line(sx + 11, y + 5, sx + 8, y + 9, '76bfd6');
          if (below) b.r(sx + 6, y + 12, 2, 4, 'c9edf1');
        } else if (biome === 'depths') {
          b.line(sx + 2, y + 9, sx + 7, y + 6, '9b443d');
          b.line(sx + 7, y + 6, sx + 10, y + 11, 'e07b4c');
          b.p(sx + 6, y + 7, 'ffc576');
          if (above) b.r(sx, y, CELL, 1, 'd38859');
        }
      }
    }
  }
  finishStrata(b, lights, posts, at, cam);
}

export function drawTarget(b, cam, target, progress) {
  if (!target) return;
  const x = target.x - cam, y = target.y;
  if (x + CELL < 0 || x >= b.w || y + CELL < -b.offsetY || y >= b.h - b.offsetY) return;
  const color = target.ok ? 'd5f39a' : 'ff8a72';
  if (progress && target.ok) {
    b.r(x+1,y+10,14,4,'211b30');
    b.r(x+2,y+11,Math.ceil(12*progress),2,color);
  }
  for (const dx of [0, CELL - 1]) for (const dy of [0, CELL - 1]) {
    const px = x + dx, py = y + dy;
    const hx = px - (dx ? 4 : 0), vy = py - (dy ? 4 : 0);
    b.r(hx - 1, py - 1, 7, 3, '211b30');
    b.r(px - 1, vy - 1, 3, 7, '211b30');
    b.r(hx, py, 5, 1, color);
    b.r(px, vy, 1, 5, color);
  }
}
