import { footing } from './landmarks.js';
import { smooth } from 'pixelfx';
import { round, floor, sin, mod, mix } from './art.js';
import { ground, tree, BEACON } from './valley.js';
import { effect } from './effects.js';
import { growth, ledges, beds, ready } from './world.js';
import { BEACON_ITEMS, itemCount } from './catalog.js';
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
function garden(b, x, y, age, t, mint) {
  b.r(x - 11, y - 1, 22, 6, outline);
  b.r(x - 10, y - 2, 21, 5, '8a4333');
  b.r(x - 10, y - 2, 20, 1, 'e08844');
  b.r(x - 11, y + 2, 21, 2, 'b76137');
  for (let i = 0; i < 4; i++) {
    b.r(x - 8 + i * 5, y - 1, 2, 2, '532637');
    b.p(x - 7 + i * 5, y - 2, 'ffd779');
  }
  if (age < 0) return;
  if(mint){
    const pairs=1+floor(age/4);
    b.r(x-1,y-4*pairs-2,2,4*pairs,'357557');
    for(let i=0;i<pairs;i++)for(const side of [-1,1]){
      const u=x+side*(4-i*.5),v=y-4-4*i;
      b.oval(u,v,4,2,outline);
      b.oval(u,v-1,3,2,side<0?'50b98a':'79db9b');
      b.line(x,v+1,u+side,v-2,'bee8ab');
    }
    if(age>=12)b.star(x+6,y-21,round(1.7+sin(t*5)),'fffacd');
    return;
  }
  if (age < 3) {
    b.r(x, y - 6, 1, 5, '83832d');
    b.r(x - 3, y - 6, 3, 2, 'a4c631');
    b.r(x + 1, y - 7, 3, 2, 'cbe92b');
    return;
  }
  sprout(b, x, y - (age >= 6 ? 10 : 7), age >= 6 ? 1 : 0.7);
  if (age >= 6) {
    b.oval(x, y - 4, 5, 4, outline);
    b.oval(x, y - 4, 4, 3, age >= growth ? 'fc7833' : 'e7cc88');
    b.r(x - 2, y - 6, 4, 2, 'ffee98');
  }
  if (age >= growth) b.star(x + 6, y - 19, round(1.7 + sin(t * 5)), 'fffacd');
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
    const key=legacy?'woodland/'+n.variant:'valley/'+n.x;
    if (!trees.has(key)) {
      const image=legacy ? tree(430+n.variant,78+n.variant*12,false,true)
        : tree(n.x+(shaded?67:111),n.variant,n.style==='maple',shaded);
      image.freezeLayer();
      trees.set(key,image);
    }
    const image=trees.get(key);
    const base=legacy ? footing(g.map,n.x,24) : n.y;
    b.blit(image,x-floor(image.w/2)+bumpOffset(n),base-image.h+3);
  }
}

export function paintObjects(b, g, cam) {
  for (const [l, r, y] of ledges) {
    if (r < cam || l > cam + b.w) continue;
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
  for (let i = 0; i < 3; i++) garden(b, beds[i] - cam, ground(beds[i]), g.crops[i], g.t, g.cropKinds?.[i]==='mint');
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

export function beacon(b, g, cam) {
  const x = BEACON - cam,
    y = ground(BEACON);
  if (x < -78 || x > b.w + 78) return;
  for (let i = 0; i < 8; i++) {
    const w = i < 2 ? 26 - i * 6 : 15;
    b.r(x - w, y - 7 - i * 7, w * 2, 8, outline);
    b.r(x - w + 1, y - 6 - i * 7, w * 2 - 2, 6, '555074');
    b.r(x - w + 2, y - 6 - i * 7, 8, 6, '877494');
    b.r(x - w + 2, y - 6 - i * 7, w * 2 - 7, 1, 'bea4ab');
  }
  b.r(x - 21, y - 62, 42, 10, outline);
  b.r(x - 20, y - 61, 40, 5, 'c26c42');
  b.r(x - 17, y - 57, 34, 2, 'f7c362');
  for (const [i, id] of BEACON_ITEMS.entries()) {
    const u = x + ((i % 2) * 13 - 6),
      v = y - 38 + floor(i / 2) * 14;
    const filled = g.lit || itemCount(g.bag, id) >= 1;
    b.oval(u, v, 6, 6, '252544');
    b.oval(u, v, 4, 4, filled ? ['ddeb47', '83eff2', 'f69738', 'e994ff'][i] : '504664');
    if (filled) b.star(u, v, 2, 'fffed5');
  }
  if (g.lit) {
    effect(b, 'torch', x, y - 61, g.t);
    b.glow(x, y - 78, 76, 'ff961c', 0.48);
  } else {
    b.oval(x, y - 61, 16, 3, outline);
    if (ready(g)) b.star(x, y - 76, 4 + round(sin(g.t * 6)), 'ffeba9');
  }
}
