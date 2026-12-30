import { heldRegalia } from './regalia-art.js';
import { battleHelm, battleCloak, battleCoat, battleGlove, battleBoots, battleGreaves } from './regalia-worn.js';
import { activeWeapon } from './series.js';
import { packItem } from './item-art.js';
import { heldMaterial } from './inventory.js';
import { placementTool } from './placement.js';
import { scarfPalette } from './tailor.js';
import { surface, round, abs, floor, cos, sin, TAU, max, min, mod, limit, lerp } from './art.js';
import { characterFor } from './characters.js';
import { activeAncient } from './ancient-items.js';
import { drawAncientWeapon } from './ancient-weapon-art.js';
import { drawBow } from './arrow-art.js';
import { submerged, tintUnderwater } from './breath.js';

const fur = {
  '#': '241a34',
  b: '7e4551',
  r: 'c46342',
  o: 'ef914c',
  i: 'ffd083',
  s: 'e6ae79',
  l: 'ffdf9f',
  w: 'fff4cc',
  f: '3a263a',
  t: '785052',
  d: '1d1b32',
  m: '2a233e',
  e: '40ecda',
  g: 'fffcef',
  h: 'b66348',
  c: 'b9e8d0',
  a: 'efad51',
  p: 'f97252',
};
const hood = [
  '...##...............##..',
  '..#wl#.............#lw#.',
  '..#wwl##.........##lww#.',
  '..#wosl##########lliri#.',
  '..#lorilwwwwwwwwlliorb#.',
  '..#lrillwwwwwwwwwliorb#.',
  '..#lilllwwwwwwwwwwllob#.',
  '..#slllwwwwwwwwwwwwllb#.',
  '..#sllwwwwwllwwwwwlll#..',
  '.#sllwwwllssllwwllslll#.',
  '.#slwwllb###bslssb##sl#.',
  '.#slllbb#ddd######dd#l#.',
  '.#slll#ddmmmmddddmmdd##.',
  '.#bllb#dmmmmmmmmmmmmmd#.',
  '.#bslb#dmmmmmmmmmmmmmd#.',
  '.#bsll#dmmmmmmmmmmmmmd#.',
  '..#bslb#dmmmmmmmmmmmd#..',
  '.#llbslb#dddddmmdmdd#l#.',
  '.#sllbssb###########bs#.',
  '..##bsllssbbbbbbbbblb#..',
  '....##bssllllllllls##...',
  '......#############.....',
];
const dark = '241a34',
  red = 'd92f39',
  lightRed = 'ff6b41';
const heads = [];
function head(blink, ears) {
  const k = +blink + 2 * Number(ears);
  if (heads[k]) return heads[k];
  return (heads[k] = surface(25, 23, (b) => {
    b.stamp(0, 0, hood, fur);
    if (ears) {
      b.r(0, 0, 9, 3, 0);
      b.line(0, 1, 7, 3, dark, 2);
      b.line(0, 2, 4, 6, dark, 2);
      b.line(2, 2, 6, 3, 'fff3be', 2);
    }
    for (let x of [11, 19]) {
      if (blink) b.r(x - 1, 15, 4, 1, '98efce');
      else {
        b.r(x, 13, 2, 4, '5ee7d6');
        b.r(x, 13, 2, 2, 'ffffd8');
        b.p(x + 1, 16, '4d99bd');
      }
    }
    b.r(15, 16, 2, 1, 'f7a868');
    b.p(16, 17, 'e57949');
    b.r(5, 14, 2, 3, dark);
    b.r(4, 14, 4, 2, 'bd6339');
    b.r(5, 13, 2, 3, 'ffcf4f');
    b.p(5, 14, 'fff5bc');
  }));
}
function frame(keys, time) {
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1],
      b = keys[i];
    if (time <= b[0]) return a.map((v, k) => lerp(v, b[k], limit((time - a[0]) / (b[0] - a[0]))));
  }
  return keys.at(-1);
}
// Poses specify the hand, tool angle, spine offset, knee bend, and step.
// The forward slash lands at 0.18 seconds, in sync with the PixelFX sweep.
const swing = [
  [0, 8, -14, -0.43, 0, 0, 0],
  [0.075, -4, -27, -2.61, -4, 3, 2],
  [0.116, -6, -30, -2.77, -4, 4, 2],
  [0.13, 11, -29, -1.47, 1, 0, 4],
  [0.18, 19, -15, 0.37, 5, 4, 6],
  [0.26, 17, -12, 0.51, 5, 5, 5],
  [0.34, 12, -11, 0.38, 3, 3, 3],
  [0.455, 8, -14, -0.43, 0, 0, 0],
];
const reverseSwing = [
  [0, 8,-14,-.43,0,0,0],
  [.09, 6,-6,.71,-3,5,2],
  [.12, 10,-6,.86,-2,6,3],
  [.18, 19,-18,-.52,5,1,5],
  [.25, 14,-27,-1.16,4,-1,5],
  [.455, 8,-14,-.43,0,0,0],
];
const fallingStrike = [
  [0, 8,-14,-.43,0,0,0],
  [.11,14,-12,.36,2,1,2],
  [.18,6,0,1.49,3,3,4],
  [.26,5,-1,1.56,3,2,4],
  [.455,8,-14,-.43,0,0,0],
];
const overheadSwing = [
  [0, 8,-14,-.43,0,0,0],
  [.11,-5,-32,-2.18,-5,3,2],
  [.15, 9,-33,-1.43,0,-1,4],
  [.18, 20,-14,.12,6,6,7],
  [.25, 18,-7,.7,6,7,7],
  [.42, 15,-9,.43,3,6,5],
  [.635, 8,-14,-.43,0,0,0],
];
const chop = [
  [0, 8, -14, -0.65, 0, 0, 0],
  [0.11, -9, -28, -2.1, -3, 1, 1],
  [0.18, -5, -31, -2.2, -4, 0, 1],
  [0.217, 11, -27, -1.3, 1, 1, 3],
  [0.26, 16, -14, 0.34, 4, 5, 3],
  [0.38, 15, -14, 0.38, 4, 6, 3],
  [0.55, 8, -14, -0.65, 0, 0, 0],
];
function limb(b, x, y, u, v, thick, c, edge = dark) {
  b.line(x, y, u, v, edge, thick + 2);
  b.line(x, y, u, v, c, thick);
}
export function equipment(b, x, y, a, tool, k = 1, fangBlade = false) {
  const tip = (d, side = 0) => [x + k * (cos(a) * d - sin(a) * side), y + k * (sin(a) * d + cos(a) * side)];
  const line = (i, j, s, col) => b.line(...tip(i), ...tip(j), col, max(1, round(s * k)));
  const edge = (i, j, h, col, s = 1) => b.line(...tip(i, h), ...tip(j, h), col, s);
  const blade = (co, ...ps) => b.poly(co, ...ps.flatMap(([l, h]) => tip(l, h)));
  line(-4, tool === 0 ? 6 : 20, 5, dark);
  line(-3, tool === 0 ? 6 : 20, 3, '924b34');
  edge(-3, 15, -1, 'edac4a');
  if (tool === 0) {
    line(6, 23, 7, dark);
    blade(dark, [20, -3], [31, 0], [20, 4]);
    blade('679cc0', [6, -2], [21, -2], [28, 0], [21, 2], [6, 2]);
    blade('efffff', [6, -2], [21, -2], [28, 0], [6, 0]);
    edge(10, 21, 0, fangBlade ? 'ffbd4a' : '75e8ed');
    if(fangBlade)for(const d of [11,17,23]) {
      blade(dark,[d-3,1],[d+2,1],[d-3,6]);
      blade('fff0bf',[d-2,1],[d+1,1],[d-2,4]);
    }
    for (let i of [5, 6]) {
      b.line(...tip(i, -5), ...tip(i, 5), dark, 3);
      b.line(...tip(i, -4), ...tip(i, 4), 'f8b937', 2);
    }
    b.oval(...tip(6), 2, 2, 'b75831');
    b.oval(...tip(6), 1, 1, '75f7ec');
    b.oval(...tip(-4), 1, 1, 'ffd875');
  } else if (tool === 1) {
    blade(dark, [14, -12], [21, -8], [24, -3], [24, 4], [21, 8], [14, 12], [18, 4], [18, -4]);
    blade('6996ac', [16, -10], [21, -6], [23, -2], [22, 4], [17, 9], [20, 3], [19, -5]);
    blade('defffd', [16, -10], [21, -6], [23, -2], [22, 4], [18, 8], [21, 3], [21, -4]);
    b.line(...tip(19), ...tip(23), 'd38931', max(2, round(4 * k)));
    b.p(...tip(22), 'ffe178');
  } else if (tool === 2) {
    blade(dark, [14, -4], [23, -5], [26, 10], [21, 13], [11, 12], [15, 4]);
    blade('7998ab', [16, -3], [22, -3], [24, 9], [13, 10], [17, 3]);
    blade('dbf6ed', [15, 7], [24, 6], [24, 9], [19, 11], [13, 10]);
    b.line(...tip(16), ...tip(22), 'f3a347', max(1, round(k * 3)));
  }
}

const outfits = {
  fox: { height: 0, width: 0, coat: ['184858', '269789'], sleeve: ['1c656d', '3caf9e'], scarf: [red, lightRed, '971d3d'] },
  cat: { height: 0, width: -1, coat: ['362751', '755888'], sleeve: ['554273', 'a789c7'], scarf: ['6d3993', 'b880d0', '452d67'] },
  wolf: { height: -2, width: 3, coat: ['274753', '4c7b8b'], sleeve: ['275667', '78a7b3'], scarf: ['0d7483', '6fd0c8', '1d475c'] },
  raccoon: { height: 2, width: 2, coat: ['3e4b38', '668364'], sleeve: ['415741', '99ba7a'], scarf: ['a46a37', 'eab967', '69472f'] },
  rabbit: { height: 2, width: -1, coat: ['694538', 'a97453'], sleeve: ['825140', 'ba8863'], scarf: ['538262', 'a5bd77', '37583e'] },
};

const headArt = {
  cat(b) {
    b.poly(dark, 3, 5, 11, 12, 21, 12, 27, 4, 29, 19, 28, 26, 22, 30, 8, 29, 3, 24);
    b.poly('705881', 5, 8, 11, 14, 22, 14, 26, 8, 27, 22, 25, 26, 21, 28, 9, 27, 5, 23);
    b.poly('ad88ad', 7, 11, 12, 16, 8, 18);
    b.poly('ad88ad', 25, 11, 25, 17, 21, 16);
    b.poly('a784ab', 11, 15, 21, 15, 25, 19, 14, 20, 7, 22, 7, 19);
    b.poly('b89cba', 14, 23, 18, 24, 21, 22, 26, 23, 24, 27, 13, 27, 11, 25);
    b.line(9, 24, 4, 23, 'e2bfd3');
    b.line(8, 26, 3, 26, 'e2bfd3');
    b.r(18, 23, 3, 2, 'eeb0b6');
  },
  wolf(b) {
    b.poly(dark, 5, 6, 14, 12, 21, 11, 26, 5, 29, 16, 31, 22, 34, 24, 33, 28, 23, 31, 6, 29, 1, 25, 5, 23, 2, 20, 6, 18);
    b.poly('627787', 7, 9, 14, 14, 22, 13, 26, 8, 28, 18, 25, 25, 22, 28, 8, 27, 4, 25, 9, 23, 6, 21, 9, 19);
    b.poly('abbec5', 9, 11, 13, 15, 10, 17);
    b.poly('a0b7bc', 11, 17, 20, 14, 25, 16, 28, 20, 28, 23, 31, 24, 32, 27, 24, 29, 17, 26, 11, 27, 14, 23, 9, 23);
    b.poly('d5d9c6', 24, 22, 28, 22, 31, 25, 31, 27, 23, 28, 16, 26);
    b.r(29, 23, 4, 2, dark);
  },
  raccoon(b) {
    b.oval(7, 13, 6, 6, dark);
    b.oval(24, 13, 6, 6, dark);
    b.oval(7, 13, 4, 4, 'b1a99c');
    b.oval(24, 13, 4, 4, 'b1a99c');
    b.oval(7, 14, 2, 2, '5c5360');
    b.oval(24, 14, 2, 2, '5c5360');
    b.poly(dark, 3, 18, 9, 12, 21, 11, 29, 15, 32, 23, 29, 28, 22, 31, 9, 29, 3, 25);
    b.poly('908a86', 5, 18, 10, 14, 22, 13, 27, 16, 30, 23, 27, 27, 21, 29, 10, 27, 5, 24);
    b.poly('d6cbaf', 7, 17, 14, 15, 24, 15, 28, 18, 28, 25, 22, 28, 12, 26, 7, 24);
    b.poly('383043', 6, 21, 10, 19, 16, 18, 20, 22, 23, 18, 27, 18, 30, 21, 28, 25, 23, 25, 20, 23, 16, 25, 10, 26, 6, 24);
    b.r(20, 24, 4, 2, dark);
    b.p(21, 24, '74616d');
  },
  rabbit(b) {
    b.poly(dark, 8, 17, 4, 7, 4, 2, 6, 0, 10, 0, 15, 7, 17, 14, 19, 13, 21, 3, 24, 0, 27, 0, 29, 4, 27, 15, 31, 23, 29, 28, 23, 31, 9, 29, 4, 25, 5, 20);
    b.poly('d1aa8d', 9, 16, 6, 7, 6, 3, 9, 2, 14, 10, 16, 17, 21, 14, 23, 4, 26, 2, 27, 5, 25, 16, 29, 23, 27, 27, 22, 29, 10, 27, 6, 24, 7, 21);
    b.line(8, 4, 13, 15, 'b36f7c', 2);
    b.line(25, 4, 22, 14, 'b36f7c', 2);
    b.poly('f4dcc0', 11, 18, 17, 16, 23, 16, 27, 19, 27, 23, 29, 24, 26, 27, 21, 28, 10, 26, 7, 24);
    b.r(22, 23, 4, 2, '934b61');
    b.r(21, 25, 3, 2, 'fff3d4');
  },
};

const eyes = {
  cat: [14, 23, 19, 'ffdb8d'],
  wolf: [15, 24, 19, 'f8bf81'],
  raccoon: [13, 24, 20, 'a4ead2'],
  rabbit: [14, 24, 19, '884666'],
};
const speciesHeads = new Map();
function animalHead(id, blink) {
  const key = id + blink;
  if (!speciesHeads.has(key)) {
    speciesHeads.set(key, surface(35, 32, (b) => {
      headArt[id](b);
      const [left, right, y, color] = eyes[id];
      for (const x of [left, right]) {
        if (blink) b.r(x, y + 2, 3, 1, dark);
        else {
          b.r(x, y, 3, 4, dark);
          b.r(x + 1, y, 2, 3, color);
          b.p(x + 1, y, 'fff2d6');
        }
      }
    }));
  }
  return speciesHeads.get(key);
}

function drawTail(b, id, u, v, tail, ax, ay) {
  if (id === 'fox') {
    limb(b, u - 3, v - 8, u - 13, tail + 3, 6, 'ba4934');
    limb(b, u - 12, tail + 3, ax, ay, 6, 'ef7535');
    b.line(u - 6, v - 8, ax + 2, ay + 3, 'ef7535', 4);
    b.line(u - 12, tail + 1, ax, ay, 'ffb848', 3);
    b.line(ax, ay, ax, ay + 3, 'fff2b7', 5);
  } else if (id === 'cat') {
    limb(b, u - 4, v - 8, ax - 2, tail + 4, 3, '665277');
    limb(b, ax - 2, tail + 4, ax - 8, ay + 3, 3, '8e719d');
    limb(b, ax - 8, ay + 3, ax - 7, ay - 3, 3, '8e719d');
    limb(b, ax - 7, ay - 3, ax - 3, ay - 6, 3, 'a689b0');
  } else if (id === 'wolf') {
    b.poly(dark, u - 3, v - 12, u - 11, v - 10, ax - 6, tail + 4, ax - 4, tail + 7, ax + 1, tail + 7, u - 6, v - 1);
    b.poly('667f8b', u - 5, v - 10, u - 10, v - 8, ax - 4, tail + 4, ax, tail + 5, u - 7, v - 3);
    b.line(ax - 3, tail + 4, ax + 1, tail + 5, 'c3c6b5', 2);
  } else if (id === 'raccoon') {
    limb(b, u - 6, v - 7, ax - 2, tail + 3, 9, 'ac9c90');
    limb(b, ax - 2, tail + 3, ax - 9, ay + 2, 8, 'ac9c90');
    b.line(u - 12, tail - 2, u - 10, tail + 6, '4e4655', 3);
    b.line(ax - 4, tail - 1, ax - 7, tail + 5, '4e4655', 3);
    b.oval(ax - 10, ay + 2, 3, 3, '4e4655');
  } else {
    b.oval(u - 10, v - 9, 6, 6, dark);
    b.oval(u - 11, v - 10, 5, 4, 'd5b9ab');
    b.oval(u - 12, v - 11, 3, 2, 'fff0d6');
  }
}


// Leave room below the feet for the falling strike's 31 px blade.
const sprite = surface(121, 109), polearmSprite=surface(145,141);
export function drawHero(b, h, x, y, t, world, flashes = true) {
  const long=activeWeapon(h)?.kind==='spear';
  const frame=long?polearmSprite:sprite, X=long?72:60, Y=long?87:75;
  paintHero(frame, h, X, Y, t, world);
  b.blit(frame, x - X, y - Y, h.face < 0, flashes && h.hurt > 0.21);
}

// Menu portraits face right and use the panel itself as the clipping boundary.
export function drawPortrait(panel, h, t, x = 16) {
  paintHero(panel, h, x, 56, t);
}

function paintHero(q, h, X, Y, t, world) {
  const id = characterFor(h.species).id;
  const { height, width, coat, sleeve, scarf:defaultScarf } = outfits[id];
  const cosmeticScarf=scarfPalette(h.cosmeticScarf);
  const scarf=cosmeticScarf ?? defaultScarf;
  q.data.fill(0);
  const a = h.charge ? {tool:h.tool===6?6:0,t:.11,strong:true} : h.action,
    swimming = world && submerged(world,h),
    ground = h.grounded && !swimming,
    run = ground && abs(h.vx) > 8;
  const phase = round(h.stride * 10) / 10,
    step = run ? sin(phase * TAU) : 0;
  let bob = ground ? (run ? -round(3.2 * abs(cos(phase * TAU))) : round(sin(t * 3.6) * 0.75)) : 0;
  const air = ground ? 0 : limit(h.vy / 180, -1, 1);
  let pose = [0, 9, -14 + bob, h.tool === 0 ? -0.44 : -0.87, run ? 2 : 0, bob, 0];
  const held = a ? a.tool : h.tool;
  if (a) {
    if(held===6)pose=[0,15,-16,0,-2,1,1];
    else if (held <= 2) pose = frame(held!==0 ? chop : a.down ? fallingStrike : a.strong ? overheadSwing : a.index===2 ? reverseSwing : swing, a.t);
    else
      pose = frame(
        [
          [0, 8, -14, 0, 0, 0, 0],
          [0.15, 10, held === 4 ? -23 : -4, 0, 2, held === 4 ? 0 : 7, 1],
          [0.3, 12, held === 4 ? -23 : -4, 0, 2, held === 4 ? 0 : 7, 1],
          [0.46, 8, -14, 0, 0, 0, 0],
        ],
        a.t,
      );
  }
  let [, hx, hy, ang, lean, squat, stride] = pose;
  if (!a && run) {
    hx += 2 * step;
    hy += 3 * step;
    ang = held === 0 ? -0.19 + step * 0.18 : -0.86 + step * 0.31;
  }
  if (!ground && !a) {
    hy = -19 - air * 5;
    ang += air * 0.32;
    lean = 1;
  }
  if (swimming && !a) {
    const stroke=sin(phase*TAU);
    lean=2;
    squat=round(stroke);
    hx=10+3*stroke;
    hy=-15+3*cos(phase*TAU);
    ang+=stroke*.2;
  }
  if (h.hurt > 0.15) {
    lean = -3;
    hx = 6;
    squat = 2;
  }
  if (h.land > 0 && ground && !a) squat += h.land * 27;
  const u = round(X + lean),
    v = round(Y + squat),
    shoulder = v - 17 + height;
  const tail = round(v - 10 + sin(phase * TAU) * 2 + sin(t * 3.7) * 1.3);
  const ax = u - (run || !ground ? 20 : 17),
    ay = tail - (ground ? 5 : 3) + air * 4;
  drawTail(q, id, u, v, tail, ax, ay);
  const armor=h.regaliaArmor;
  if(armor?.cloak)battleCloak(q,armor.cloak,u,shoulder,run || !ground,round(sin(t*6+phase)*1.5));
  // Scarf ribbons follow acceleration. Draw both before the silhouette.
  const length = run || !ground || a ? 25 : 18;
  for (let j = 1; j >= 0; j--) {
    for (let i = length - j * 4; i >= 0; i--) {
      const dy = round(
        2.1 * sin(t * 8 - 0.29 * i) + (i / length) * (run ? -0.5 : 2) + j * 4 + air * i * 0.31,
      );
      q.r(u - 6 - i, shoulder - 3 + dy, 1, 5, dark);
      q.r(u - 6 - i, shoulder - 2 + dy, 1, 3, j ? scarf[2] : scarf[0]);
      q.p(u - 6 - i, shoulder - 2 + dy, j ? scarf[0] : scarf[1]);
    }
  }
  function foot(front) {
    let s = front ? 1 : -1;
    let dx = ground ? round(s * ((run ? 1 : 3) + stride + step * 7.7)) : s * (front ? 7 : 6),
      dy = 0;
    if (run) dy = -max(0, round(s * cos(phase * TAU) * 6));
    if (!ground) dy = front ? -round(3 - 2 * air) : -round(5 + 3 * air);
    if (swimming) {
      dx=round(s*5*sin(phase*TAU))-3;
      dy=-round(4+s*2*cos(phase*TAU));
    }
    const fx = X + dx,
      fy = Y + dy;
    const kneeX = round((u + fx) * 0.5 + 1 + abs(dy) * 0.8 + squat * 0.33),
      kneeY = round((v - 9 + fy - 1) * 0.5 + dy * 0.28);
    limb(q, u + s * 2, v - 10, kneeX, kneeY, 4, '30405b');
    limb(q, kneeX, kneeY, fx, fy - 3, 3, '32546c');
    q.r(fx - 3, fy - 5, 6, 5, dark);
    q.r(fx - 2, fy - 4, 7, 4, dark);
    q.r(fx - 2, fy - 4, 4, 3, h.springBoots ? '296787' : front ? 'a95339' : '7c3640');
    q.r(fx, fy - 3, 4, 2, h.springBoots ? '65d8d1' : front ? 'd88540' : 'a45338');
    q.r(fx - 2, fy - 5, 5, 1, 'f6a449');
    if(armor?.feet || armor?.legs)battleBoots(q,armor,kneeX,kneeY,fx,fy);
  }
  foot(false);
  foot(true);
  limb(q, u + 4, shoulder, u + 7 - step * 5, shoulder + 6, 4, '335668');
  q.poly(dark, u - 6 - width, shoulder - 2, u + 6 + width, shoulder - 2, u + 8 + width, v - 6, u - 2, v - 4, u - 10 - width, v - 7);
  q.poly(coat[0], u - 5 - width, shoulder - 2, u + 5 + width, shoulder - 2, u + 6 + width, v - 7, u - 2, v - 6, u - 8 - width, v - 8);
  q.poly(coat[1], u, shoulder - 2, u + 4 + width, shoulder - 2, u + 6 + width, v - 8, u, v - 7);
  if(armor?.body)battleCoat(q,armor.body,u,shoulder,v-10,width);
  q.r(u - 6, v - 11, 13, 3, '4c2536');
  q.r(u + 1, v - 11, 4, 3, 'ffd05b');
  q.p(u + 2, v - 10, '982f2b');
  q.line(u - 7, v - 8, u - 3, v - 6, '53cdc1');
  if(armor?.legs)battleGreaves(q,armor.legs,u,v-8,width);
  const handX = X + round(hx),
    handY = Y + round(hy);
  function arm() {
    const elbowX = round((u + handX - 4) * 0.5),
      elbowY = round((shoulder + handY) * 0.5 + 3);
    limb(q, u - 3, shoulder + 1, elbowX, elbowY, 5, sleeve[0]);
    q.line(u - 4, shoulder, elbowX, elbowY, sleeve[1], 2);
    limb(q, elbowX, elbowY, handX, handY, 4, '81363b');
    q.line(elbowX, elbowY - 1, handX, handY - 1, 'de7335', 2);
    const ancient=held===0 && activeAncient(h);
    if (ancient) drawAncientWeapon(q,ancient,handX,handY,ang);
    else if (held < 3 && !(held===0 && heldRegalia(q,handX,handY,ang,activeWeapon(h)?.item)))
      equipment(q, handX, handY, ang, held, 1, h.fangBlade && !h.starterSword && !activeWeapon(h));
    if(h.goldGlove)q.oval(handX,handY,2,2,'ffcd53');
    if (held === 6) drawBow(q, handX, handY, (h.charge || 0) / .7);
    if (h.charge) {
      q.r(X-10,Y-48,21,4,dark);
      q.r(X-9,Y-47,round(19*h.charge/.7),2,h.charge>=.7?'fff59d':'ec962f');
      if(h.charge>=.7) q.star(handX-5,handY-7,3,'fff5bd');
    }
    q.oval(handX, handY, 3, 3, dark);
    q.oval(handX, handY, 2, 2, 'a15738');
    q.r(handX - 1, handY - 2, 3, 2, 'fbc468');
    if(armor?.gloves)battleGlove(q,armor.gloves,handX,handY,elbowX,elbowY);
    if (held===placementTool && world) {
      const item=heldMaterial(world);
      if (item) packItem(q,handX+3,handY-7,item);
    }
    if (held === 4) {
      q.oval(handX + 1, handY - 4, 4, 4, 'f54443');
      q.r(handX, handY - 9, 3, 2, 'b1d83b');
    }
    if (held === 3) {
      q.r(handX, handY - 8, 1, 7, '819c37');
      q.oval(handX - 2, handY - 7, 2, 1, 'a2e53f');
      q.oval(handX + 2, handY - 8, 2, 1, '78c149');
    }
  }
  if (hx < 0) arm();
  const blink = mod(t + 0.45, 3.8) < 0.105 || h.hurt > 0.18;
  const collar = shoulder - 5;
  if (id === 'fox') {
    const twitch = mod(t, 4.7) > 0.45 && mod(t, 4.7) < 0.63;
    q.blit(head(blink, twitch), u - 12 + round(lean * 0.24), v - 41);
  } else {
    q.blit(animalHead(id, blink), u - 15 + round(lean * 0.24), shoulder - 32);
  }
  if(armor?.head)battleHelm(q,armor.head,u+round(lean*.24),id==='fox'?v-30:shoulder-15);
  q.r(u - 9 - width, collar, 17 + 2 * width, 5, dark);
  q.r(u - 8 - width, collar + 1, 16 + 2 * width, 3, scarf[0]);
  q.r(u - 7 - width, collar, 10, 2, scarf[1]);
  q.r(u + 4, collar + 2, 4 + width, 2, id === 'fox' && !cosmeticScarf ? 'fe8345' : scarf[1]);
  q.r(u - 9 - width, collar + 1, 4, 4, id === 'fox' && !cosmeticScarf ? 'b0263a' : scarf[2]);
  q.r(u - 8 - width, collar, 3, 2, 'ffe363');
  if (hx >= 0) arm();
  if (world) tintUnderwater(q,world,h,X,Y);
}
