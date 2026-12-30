import { footing } from './landmarks.js';
import { smooth } from 'pixelfx';
import { round, floor, sin, mod, mix } from './art.js';
import { ground, tree, BEACON } from './valley.js';
import { effect } from './effects.js';
import { growth, ledges, beds, ready } from './world.js';
import { BEACON_ITEMS, itemCount } from './catalog.js';
import { growthFor, kindFor } from './seeds.js';
import { flower } from './breeding-art.js';
import { waveArrival } from './magic-art.js';

const outline = '271d38';
export function apple(b, x, y) {
  b.oval(x - 3, y, 5, 6, outline);
  b.oval(x + 3, y, 5, 6, outline);
  b.oval(x - 2, y, 5, 5, 'b12439');
  b.oval(x + 2, y, 5, 5, 'd42b39');
  b.oval(x - 3, y - 1, 4, 4, 'fb5241');
  b.oval(x + 3, y - 2, 3, 3, 'ff6c39');
  b.r(x - 5, y - 3, 3, 2, 'ffedac');
  b.p(x - 6, y - 1, 'ffd188');
  b.line(x, y - 4, x - 2, y - 9, '773338', 2);
  b.oval(x + 3, y - 8, 4, 2, outline);
  b.r(x + 1, y - 9, 6, 2, '74b72e');
  b.r(x + 2, y - 9, 4, 1, 'c4f444');
}
export function sprout(b, x, y, s = 1) {
  const n = round(s * 4);
  b.line(x, y + 5, x - 1, y - 4, outline, 3);
  b.line(x, y + 4, x - 1, y - 3, 'c3e247');
  for (const z of [-1, 1]) {
    let v = y - (z === 1 ? 4 : 1);
    b.oval(x + z * n, v, n + 1, n - 1, outline);
    b.oval(x + z * n, v, n, n - 2, '51983e');
    b.line(x + z, v, x + z * n * 1.6, v - 2, 'abda27', 2);
    b.p(x + z * n, v - 2, 'f6ec69');
  }
}
const gardenBox = [
  '..##################..',
  '.#hwddddddddddddddwh#.',
  '#ghdrwdrwddwrdwdrddwg#',
  '#wrdrrddrrrddrrddrdrw#',
  '#gyhhhhhhwhhhhhhhhhyb#',
  '#g#wwrrwwwwrrwwwwrr#b#',
  '#b#rrrddddrrrddddrr#b#',
  '######################',
];
// Keep both rims visible when custom plots touch.
const fieldBox=gardenBox.map(row=>row.slice(0,8)+row.slice(-8));
const gardenColors = {
  '#':outline, d:'532637', r:'8a4333', w:'bf6936', h:'f9ac53', y:'ffe39c', g:'d18b42', b:'90533b',
};
function garden(b, x, y, age, t, kind, field=false) {
  if (x < -11 || x >= b.w + 11 || y+b.offsetY < -5 || y+b.offsetY > b.h+25) return;
  b.stamp(x - (field?8:11), y - 3, field?fieldBox:gardenBox, gardenColors);
  if (age < 0) return;
  const sway = round(0.8 * sin(t * 2.2));
  if (kindFor(kind)?.parents) {
    const progress=age/growthFor(kind);
    flower(b,x,y,kind,progress,sway);
    if(progress>=1)b.star(x+5,y-23,2+round(sin(t*4)),'fffacd');
    return;
  }
  if (kind==='mint') {
    const pairs = 1 + floor(age / 4);
    b.line(x, y - 1, x + sway, y - 4 * pairs - 2, '285041', 2);
    for (let i = 0; i < pairs; i++) {
      const stem = x + round(sway * (i + 1) / pairs);
      for (const side of [-1, 1]) {
        const u = stem + side * (4 - i * 0.5), v = y - 4 - 4 * i;
        b.oval(u, v, 4, 2, outline);
        b.oval(u, v - 1, 3, 2, side < 0 ? '50b98a' : '79db9b');
        b.line(stem, v + 1, u + side, v - 2, 'bee8ab');
        b.p(u + side, v - 1, '337968');
      }
    }
    if (age >= growthFor('mint')) b.star(x + 6, y - 21, 2 + round(sin(t * 4)), 'fffacd');
    return;
  }
  if (age < 3) {
    b.line(x, y - 1, x + sway, y - 6, '35563a', 2);
    b.r(x - 3 + sway, y - 6, 3, 2, 'a4c631');
    b.r(x + 1 + sway, y - 7, 3, 2, 'cbe92b');
    b.p(x + 3 + sway, y - 7, 'ffed7d');
    return;
  }
  sprout(b, x + sway, y - (age >= 6 ? 10 : 7), age >= 6 ? 1 : 0.7);
  if (age >= 6) {
    b.oval(x, y - 4, 5, 4, outline);
    b.oval(x, y - 4, 4, 3, age >= growth ? 'c54829' : '98704b');
    b.oval(x - 1, y - 5, 3, 2, age >= growth ? 'fc8531' : 'e7cc88');
    b.r(x - 2, y - 6, 3, 1, 'ffee98');
    b.p(x + 3, y - 4, 'fbad44');
  }
  if (age >= growth) b.star(x + 6, y - 19, 2 + round(sin(t * 4)), 'fffacd');
}
export function ore(b, x, y, sm = false) {
  if (sm) {
    b.poly(outline, x - 6, y + 4, x - 5, y - 2, x, y - 5, x + 5, y - 2, x + 7, y + 4);
    b.poly('778ca7', x - 5, y + 2, x - 3, y - 2, x, y - 4, x + 4, y - 2, x + 5, y + 3);
    b.r(x - 2, y - 2, 4, 2, 'b0d7dc');
    b.p(x, y - 2, 'fcffff');
    return;
  }
  b.poly(
    outline,
    x - 19,
    y,
    x - 17,
    y - 11,
    x - 8,
    y - 18,
    x + 3,
    y - 21,
    x + 13,
    y - 13,
    x + 18,
    y - 2,
    x + 17,
    y + 2,
    x - 15,
    y + 2,
  );
  b.poly('4c4361', x - 17, y, x - 15, y - 10, x - 7, y - 16, x + 3, y - 19, x + 12, y - 11, x + 16, y);
  b.poly(
    '746789',
    x - 17,
    y - 1,
    x - 15,
    y - 10,
    x - 7,
    y - 16,
    x + 2,
    y - 19,
    x + 7,
    y - 11,
    x + 1,
    y - 3,
  );
  b.poly('a591aa', x - 14, y - 10, x - 7, y - 16, x + 2, y - 19, x + 4, y - 15, x - 6, y - 9);
  for (let [u, v] of [
    [-11, -9],
    [-6, -13],
    [-4, -7],
    [6, -10],
    [2, -15],
    [12, -5],
  ]) {
    b.oval(x + u, y + v, 3, 3, '414466');
    b.r(x + u - 2, y + v - 2, 4, 4, '1684ab');
    b.r(x + u - 1, y + v - 2, 3, 3, '23dace');
    b.r(x + u - 1, y + v - 2, 2, 1, 'd4fffc');
  }
  b.r(x - 8, y, 22, 1, '483751');
}
const trees = new Map();
export const bumpOffset = (n) => n.bump > 0 ? round(2 * sin(n.bump * 63)) : 0;
export function paintGrove(b,g,cam) {
  for (const n of g.nodes) {
    if (!n.style || n.style==='jungle' || n.style==='mushroom' || n.respawn>0) continue;
    const x=n.x-cam;
    if (x < -176 || x > b.w+176) continue;
    const legacy=n.style==='woodland', shaded=n.style==='shade';
    const base=legacy ? footing(g.map,n.x,24) : n.y;
    // The tree canvas extends three pixels below its footing and has 16 pixels of padding.
    const height=legacy ? 78+n.variant*12 : n.variant;
    if(base+b.offsetY < -3 || base+b.offsetY > b.h+height+16) continue;
    const key=legacy?'woodland/'+n.variant:'valley/'+n.x;
    if (!trees.has(key)) {
      const image=legacy ? tree(430+n.variant,height,false,true)
        : tree(n.x+(shaded?67:111),n.variant,n.style==='maple',shaded);
      image.freezeLayer();
      trees.set(key,image);
    }
    const image=trees.get(key);
    b.blit(image,x-floor(image.w/2)+bumpOffset(n),base-image.h+3);
  }
}

export function paintObjects(b, g, cam) {
  for (const [l, r, y] of ledges) {
    if (r < cam || l > cam + b.w || y+b.offsetY < -17 || y+b.offsetY > b.h+1) continue;
    for (let i = l; i < r; i += 12) {
      const x = i - cam;
      b.r(x, y, 13, 9, outline);
      b.r(x + 1, y + 2, 11, 5, '9f5039');
      b.r(x + 1, y + 2, 11, 2, 'eea24d');
      b.p(x + 3, y + 4, '55344b');
      b.r(x, y, 12, 2, '75ac3a');
      b.r(x + 2, y - 1, 6, 2, 'e0da4c');
    }
    for (let x of [l - cam + 8, r - cam - 5]) {
      b.r(x - 3, y + 7, 7, 10, outline);
      b.r(x - 2, y + 7, 5, 8, '8f4641');
      b.r(x, y + 8, 1, 6, 'ffa950');
      b.r(x - 1, y + 8, 3, 2, 'f5dd82');
    }
  }
  for (const n of g.nodes) {
    const x = round(n.x - cam),
      y = n.y;
    if (x < -118 || x > b.w + 118) continue;
    // The tallest original tree uses 127 pixels plus its canvas padding.
    if (y+b.offsetY < -4 || y+b.offsetY > b.h+143) continue;
    const dx = bumpOffset(n);
    if (n.kind === 'tree') {
      if (n.respawn <= 0 && !n.style) {
        if (!trees.has(n.x))
          trees.set(n.x, tree(n.x + 341, n.x === 447 ? 112 : 109 + round(sin(n.x) * 18), n.x % 3 === 0));
        const spr = trees.get(n.x);
        b.blit(spr, x - floor(spr.w / 2) + dx, y - spr.h + 4);
      } else if (n.respawn > 0) {
        b.r(x - 8, y - 10, 16, 11, outline);
        b.r(x - 7, y - 9, 14, 9, '81413d');
        b.r(x - 5, y - 9, 3, 8, 'ae5539');
        b.oval(x, y - 10, 9, 3, outline);
        b.oval(x, y - 10, 8, 2, 'e59954');
        b.oval(x, y - 10, 4, 1, 'b2593e');
      }
    } else if (n.respawn <= 0) {
      ore(b, x + dx, y);
      if (mod(g.t * 1.7, 3) < 0.66)
        b.star(x + 1, y - 16, round(3 * sin(mod(g.t * 1.7, 3) * 4.7)), 'ffffff');
    } else b.oval(x, y, 9, 2, '534251');
    if (n.respawn <= 0 && n.hp < (n.kind === 'tree' ? 3 : 2)) {
      b.r(x - 10, y - 31, 20, 4, outline);
      b.r(x - 9, y - 30, n.hp * (n.kind === 'tree' ? 6 : 9), 2, 'ffe17b');
    }
  }
  for(const p of g.plots??[])garden(b,p.x-cam,p.y,p.age,g.t+p.x,p.kind,true);
  for (const [i, bed] of beds.entries()) {
    garden(b, bed - cam, ground(bed), g.crops[i], g.t + i, g.cropKinds?.[i]);
  }
}

const runes = [
  ['...1...', '..1.1..', '.1...1.', '..1.1..', '...1...', '..111..', '...1...'],
  ['.1...1.', '..1.1..', '...1...', '..111..', '...1...', '...1...', '.11111.'],
  ['...1...', '..1.1..', '.1...1.', '.1.1.1.', '.1...1.', '..111..', '...1...'],
];

export function paintRunes(b, g, cam, age) {
  if (!g.lit) return;
  for (const n of g.nodes) {
    if (n.kind !== 'ore' || n.respawn > 0 || n.x < cam - 24 || n.x > cam + b.w + 24) continue;
    const elapsed = age - waveArrival(n.x);
    if (elapsed < 0) continue;
    const reveal = smooth(0, 0.28, elapsed);
    const flare = reveal * (1 - smooth(0.35, 1.4, elapsed));
    const x = round(n.x - cam) + bumpOffset(n), y = n.y - 10;
    const glyph = runes[mod(n.x, runes.length)].slice(0, round(reveal * 7));
    const light = mix('ae94ef', 'fff3cc', flare);
    b.glow(x, y + 3, 10 + round(11 * flare), 'c8a9ff', 0.17 + 0.55 * flare);
    b.stamp(x - 3, y, glyph, { 1: '382e63' });
    b.stamp(x - 4, y - 1, glyph, { 1: light });
    if (flare > 0.7) b.star(x - 8, y - 5, 2, 'ffe9dd');
  }
}

const finial = [
  '.##.........',
  '.#y#........',
  '.#hg#.......',
  '.#hbg#......',
  '.#gbdg#.....',
  '..#gdmg#....',
  '..#hdatg#...',
  '...#gbatg#..',
  '...#ybdatt##',
  '....#ghbdaat',
  '.....#ghbbdd',
  '......##ggbh',
  '........####',
];
const bronze = {
  '#':outline, y:'fff0ab', h:'ffc863', g:'d7893e', b:'a3543a', d:'603044',
  a:'26324a', m:'48647a', t:'51b8b0',
};
const jewels = ['ddeb47', '83eff2', 'f69738', 'e994ff'];

// A bevel catching light from the upper left. Separate joints keep the
// stone plinth distinct from the two bronze bands on the brazier.
function plinth(b, x, y, halfWidth, height) {
  const left = x - halfWidth;
  b.r(left, y, halfWidth * 2 + 1, height, outline);
  b.r(left + 1, y + 1, halfWidth * 2 - 1, height - 2, '474061');
  b.r(left + 2, y + 1, halfWidth * 2 - 8, height - 3, '6d6280');
  b.r(left + 2, y + 1, 7, height - 3, '988499');
  b.r(left + 2, y + 1, halfWidth * 2 - 5, 1, 'cfb3a9');
  for (const dx of [-halfWidth + 8, halfWidth - 8]) {
    b.r(x + dx, y + 1, 1, height - 2, '393150');
    b.r(x + dx + 1, y + 2, 1, height - 4, 'a693a5');
  }
}

export function beacon(b, g, cam) {
  const x = BEACON - cam, y = ground(BEACON);
  if (x < -78 || x > b.w + 78) return;
  plinth(b, x, y - 7, 26, 8);
  plinth(b, x, y - 13, 21, 7);
  b.r(x - 18, y - 51, 37, 39, outline);
  b.r(x - 14, y - 49, 29, 34, '403452');
  b.r(x - 13, y - 47, 27, 31, '182339');
  b.r(x - 12, y - 46, 25, 29, '243a49');
  for (const side of [-1, 1]) {
    const u = x + side * 16;
    b.r(u - 1, y - 49, 3, 34, side < 0 ? '8e7a95' : '554c70');
    b.r(u - 1, y - 47, 1, 32, side < 0 ? 'c4acb7' : '928099');
    for (const v of [y - 50, y - 18]) {
      b.r(u - 3, v, 7, 6, outline);
      b.r(u - 2, v + 1, 5, 4, bronze.b);
      b.r(u - 2, v + 1, 5, 1, bronze.h);
      b.r(u - 1, v + 2, 2, 2, bronze.g);
    }
  }
  for (const [i, id] of BEACON_ITEMS.entries()) {
    const u = x + (i % 2) * 13 - 6, v = y - 38 + floor(i / 2) * 14;
    const filled = g.lit || itemCount(g.bag, id) >= 1;
    b.oval(u, v, 6, 6, outline);
    b.oval(u, v, 5, 5, filled ? bronze.g : '675873');
    b.oval(u, v, 4, 4, '1e1a33');
    if (filled) {
      b.oval(u, v, 3, 3, jewels[i]);
      b.r(u - 1, v + 2, 3, 1, mix(jewels[i], outline, 0.4));
      b.star(u, v, 2, 'fffed5');
      b.p(u - 2, v - 2, 'ffffff');
    } else {
      b.oval(u, v + 1, 3, 2, '403651');
      b.r(u - 1, v + 3, 3, 1, '756682');
    }
  }

  // Bronze bowl, dark empty basin and two swept wings above the sockets.
  b.poly(outline, x - 21, y - 62, x + 21, y - 62, x + 14, y - 48, x - 14, y - 48);
  b.poly(bronze.b, x - 19, y - 61, x + 19, y - 61, x + 13, y - 50, x - 13, y - 50);
  b.r(x - 15, y - 56, 31, 3, bronze.d);
  b.r(x - 13, y - 52, 27, 1, bronze.h);
  b.oval(x, y - 61, 20, 4, outline);
  b.oval(x, y - 61, 19, 3, bronze.g);
  b.oval(x, y - 62, 17, 2, outline);
  b.r(x - 13, y - 59, 16, 1, bronze.y);
  b.stamp(x - 24, y - 68, finial, bronze);
  b.stamp(x + 13, y - 68, finial, bronze, true);
  b.stamp(x - 4, y - 57, [
    '....#....', '...#y#...', '..#yhg#..', '.#yhdbg#.', '#yhdadbg#',
    '.#ghdbg#.', '..#gbg#..', '...#b#...', '....#....',
  ], bronze);
  if (g.lit) {
    effect(b, 'torch', x, y - 61, g.t);
    b.glow(x, y - 78, 76, 'ff961c', 0.48);
  } else if (ready(g)) {
    b.star(x, y - 76, 4 + round(sin(g.t * 6)), 'ffeba9');
  }
}
