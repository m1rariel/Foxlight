import { weatherAt } from './weather.js';
import { effect } from './effects.js';
import { surface } from './art.js';
import { packItem } from './item-art.js';
import { supportsDisplay } from './display-type.js';
import { text, width } from './type.js';

// The dark walnut frame also outlines the light fabric, brass and enamel.
const edge = '282133';
const colors = {
  '#':edge, d:'513140', w:'895042', h:'bd7448', l:'e9a765', e:'ffd798',
  a:'9a603d', g:'e7aa48', G:'ffe9a0', t:'163645', b:'1e616b', c:'309594',
  C:'69d2b2', I:'c9ffe3', u:'a5857a', p:'e2c09a', P:'fff2cb',
  s:'435065', m:'738699', L:'c2ced0', r:'ad4652', R:'e98568',
};
const sprites = {
  chair: [
    '..##########....',
    '..#elllllhw#....',
    '..#h######w#....',
    '..#l#....#w#....',
    '..#h######w#....',
    '..#lwwwwwwd#....',
    '..#h#######.....',
    '..##Rrrrrrrr#...',
    '..#Rrrrrrrrrr#..',
    '..#lhhhhhhhww#..',
    '..#w########d#..',
    '..#h#......#w#..',
    '..#w#......#d#..',
    '..###......###..',
  ],
  wardrobe: [
    '..############..',
    '.#elllllllllhw#.',
    '.#hwwwwwwwwwwd#.',
    '..#lhhhdhhhhh#..',
    '..#hwddhdwwdw#..',
    '..#hwhdhdwhdw#..',
    '..#hwhdhdwhdw#..',
    '..#hwgGdgGwdw#..',
    '..#hwhdhdwhdw#..',
    '..#hwddhdwwdw#..',
    '..#hwwwdwwwww#..',
    '..#dddddddddd#..',
    '..#lhhhgghhww#..',
    '.#hwwwwwwwwwwd#.',
    '..#wd######dw#..',
    '..###......###..',
  ],
  frame: [
    '.......##.......',
    '......#gG#......',
    '.....#d..d#.....',
    '..############..',
    '..#Ggggggggge#..',
    '..#gddddddddw#..',
    '..#gd......dw#..',
    '..#gd......dw#..',
    '..#gd......dw#..',
    '..#gd......dw#..',
    '..#gd......dw#..',
    '..#gdwwwwwwdw#..',
    '..#ewwwwwwwwg#..',
    '..############..',
  ],
  carpet: [
    '..############..',
    '.p#RggRrrRggR#p.',
    '.e#rrrregerrr#e.',
    '.p#rggRrrRggr#p.',
    '..############..',
  ],
  curtains: [
    'g##############g',
    'GhhhhhhhhhhhhhhG',
    '.#RrRrr##rrRrR#.',
    '.#RrRrd..drRrR#.',
    '.#Rrrd....drrR#.',
    '.#Rrrd....drrR#.',
    '.#Rrd......drR#.',
    '.#Rrd......drR#.',
    '.#gg#......#gg#.',
    '.#Ge#......#eG#.',
    '.#Rrd......drR#.',
    '.#Rrrd....drrR#.',
    '.#RrRd....dRrR#.',
    '.#RrRr#..#rRrR#.',
    '.#gggg#..#gggg#.',
    '..####....####..',
  ],
  lamp: [
    '.......##.......',
    '......#Gg#......',
    '.....######.....',
    '....#ePPPeg#....',
    '....#PPPPeg#....',
    '...#ePPPPeeg#...',
    '...#Gggggggg#...',
    '....########....',
    '......#gw#......',
    '......#gw#......',
    '.....#Ccbt#.....',
    '....#ICccbt#....',
    '....#Cccbbt#....',
    '.....#bbtt#.....',
    '....#ggggww#....',
    '....########....',
  ],
  bench: [
    '.##############.',
    '.#elllllhhlhhw#.',
    '.#wwwwwwwwwwwd#.',
    '..#s#......#s#..',
    '.#lhhhhhhhhhhwd#',
    '.#wwwwwwwwwwwdd#',
    '################',
    '#ellhlhhhhhhhhh#',
    '#hwwwwwwwwwwwwd#',
    '.##s########s##.',
    '..#m#......#s#..',
    '.#ms#......#ms#.',
    '.####......####.',
  ],
  lantern: [
    '.......##.......',
    '......#Gg#......',
    '.....#Lmms#.....',
    '....#msssss#....',
    '...##########...',
    '....#gePPeg#....',
    '....#gPPPPg#....',
    '....#gePPeg#....',
    '....#mggggs#....',
    '.....######.....',
    '......#ms#......',
    '......#ms#......',
    '......#ms#......',
    '.....#Lmss#.....',
    '....#mmssss#....',
    '....########....',
  ],
  flowerBox: [
    '.........R......',
    '...P....RgR..C..',
    '..PgP.C..R..Cb..',
    '...P.Cb..b.RRR..',
    '.C.b..b.Cb.RgR..',
    '..cb.Ccbcb..r.C.',
    '...bbbcbbccbbt..',
    '.##############.',
    '.#elllllllllhw#.',
    '.#hwwwwwwwwwwd#.',
    '..#lhhhwhhhhw#..',
    '..#gwwwdwwwwg#..',
    '...##########...',
    '...#s#....#s#...',
  ],
  vane: [
    '.......##.......',
    '......#Gg#......',
    '.##....##..#....',
    '.#R##..##..#g#..',
    '..#rr######Ggg#.',
    '..#eeggGggggggg#',
    '..#rr######Ggg#.',
    '.#r##..##..#g#..',
    '.##...#ms#.#....',
    '......#ms#......',
    '......#ms#......',
    '......#ms#......',
    '.....#ggww#.....',
    '....#mmssss#....',
    '....########....',
  ],
  table: [
    '..############################..',
    '.#eellelllhhlleelllllllllhhhlh#.',
    '#llhhhhhhhhhhhhhhhhhhhhhllhhlhh#',
    '#hwwwwdhwwhhhhwwwdhwwwwwdwwwhww#',
    '#llhhhhhhlllhhhhhhhhlhhhhhhhhhw#',
    '#ehhhwwwdwwwhhwwwdhwwwwdwwwhwwd#',
    '.#ddwwwwwwwwddggddwwwwwwwwddd##.',
    '..#hGhwddddd#gCCg#ddddddwhGh#...',
    '..#wgw######d#gg#d######dwgw#...',
    '...#hlw#....d####d....#whlw#....',
    '...#hwd#..............#dhww#....',
    '...#lwd#..............#dhlw#....',
    '...#hwd#..............#dhww#....',
    '...#hwd#..............#dhww#....',
    '...#hw##################dhw#....',
    '...#lw#hwwwwwwwwwwwwwwh#dhw#....',
    '...#hw##################dhw#....',
    '...#hwd#..............#dhww#....',
    '...#lwd#..............#dhww#....',
    '...#hwd#..............#dhlw#....',
    '..#lgwd#..............#dhgww#...',
    '..######..............#######...',
  ],
  shelf: [
    '..############..',
    '.#elllllllllhh#.',
    '#hwwwwwddwwwwww#',
    '.#h#ddddd#dddwd#',
    '.#l#RCdPg#bbcwd#',
    '.#h#rcdph#CCbwd#',
    '.#h#gcduh#bbtwd#',
    '#llhhhhhhhhhhhw#',
    '#wwwwwwwwwwwwwd#',
    '.#h#dddddddddwd#',
    '.#h#dppp##g#dwd#',
    '.#l#dRRr#bCc#wd#',
    '.#h#pppu#cbt#wd#',
    '#llhhhhhhhllhhw#',
    '#wwwwwwddwwwwwd#',
    '.###........###.',
  ],
  sign: [
    '..############..',
    '.#elllllllllle#.',
    '#gppppppppppppg#',
    '#hpppppppppppph#',
    '#hpppppppppppph#',
    '#wppppppppppppw#',
    '#hpppppppppppph#',
    '#hpppppppppppph#',
    '#gppppppppppppg#',
    '.#hwwwwwwwwwwh#.',
    '..############..',
    '.....#dwwd#.....',
    '......#lw#......',
    '......#hw#......',
    '......#hw#......',
    '......#wd#......',
  ],
  rack: [
    '................',
    '...##......##...',
    '..#gl#....#gl#..',
    '..#hw#....#hw#..',
    '.##############.',
    '#elhhlhgglhhhhw#',
    '#wGwwwwddwwwwGw#',
    '.##############.',
    '..#hw#....#hw#..',
    '..#hw#....#hw#..',
    '..#lw#g..g#lw#..',
    '..#hw#g..g#hw#..',
    '..#wd##..##wd#..',
    '..#hw#....#hw#..',
    '..#hw#....#hw#..',
    '..#hw#....#hw#..',
    '..#lw#....#lw#..',
    '..#hw#....#hw#..',
    '..#hw#g..g#hw#..',
    '..#wd#g..g#wd#..',
    '.##############.',
    '.#hGhhwwwwhhGh#.',
    '.#wwwwddwwwwww#.',
    '..############..',
    '..#hw#....#hw#..',
    '..#lw#....#lw#..',
    '..#hw#....#hw#..',
    '.#hwwd#..#hwwd#.',
    '.#gwdd####gwdd#.',
    '#ellhhhhhhhhhhw#',
    '#hwwwwwddwwwwwd#',
    '################',
  ],
  mannequin: [
    '......####......',
    '.....#elhh#.....',
    '....#lppulh#....',
    '....#lppulw#....',
    '....#lppuhw#....',
    '.....#huhw#.....',
    '......#ww#......',
    '.....#gGGg#.....',
    '...###wggw###...',
    '..#elh#hh#hhw#..',
    '.#lphhhllhhwww#.',
    '.#Gupllhhhhuwg#.',
    '.#gwppplllhuwa#.',
    '..##lpppllhw##..',
    '...#hpllllhw#...',
    '....#hpllhw#....',
    '....#hpllhw#....',
    '....#hllhhw#....',
    '....#wggggw#....',
    '...#hlhhhhww#...',
    '...#hllhhlww#...',
    '...#whhhwwwd#...',
    '....########....',
    '......#gw#......',
    '......#lw#......',
    '......#hw#......',
    '......#hw#......',
    '.....#wggw#.....',
    '....##hwwd##....',
    '..##lhhwwwhh##..',
    '.#hwwwwwddwwwd#.',
    '.##############.',
  ],
  bed: [
    '.##.............................',
    '#Gl#............................',
    '#gw#............................',
    '#lh#..#####.....................',
    '#hw###PPPPP##################...',
    '#hw#PPPPPPpp#GlCCCCCCCCCCcccb#..',
    '#hw#pppppppu#gccccccccccccccb###',
    '#hw#uuuuuuub#gbccbcbCcbccbcbb#G#',
    '#hw#pppppppb#gbcbbcgGcbbcbbbb#h#',
    '#hw#uuuuuuut#gcbcbcgGcbbcbtbt#w#',
    '#hw########t#gbbbbccCbbbbtttt#w#',
    '#llhhhhhhhhw#abbtttbbtttttttt#h#',
    '#wwwwwwdwwww##################w#',
    '#hgwdwwwwwwwwwwwwwwwwwwwwwwdggw#',
    '#hw##########################dw#',
    '####........................####',
  ],
  teleporter: [
    '......####......',
    '....##gCCg##....',
    '...#LgCIICgm#...',
    '..#Lm#gCCg#ms#..',
    '.#Lmss####ssms#.',
    '.#ms#......#ms#.',
    '.#gc#......#cg#.',
    '.#Cb#......#bC#.',
    '.#ms#......#ms#.',
    '.#Ls#......#ms#.',
    '.#mc#......#cs#.',
    '.#gb#......#bg#.',
    '#Lmm#......#mms#',
    '#sgs########sgs#',
    '#mLLmcCCCCcmLms#',
    '################',
  ],
};
const tiles = new Map(), displays = new Map();

function tile(item) {
  if (!tiles.has(item)) {
    const rows = sprites[item];
    const image = surface(rows[0].length, rows.length, b => b.stamp(0, 0, rows, colors));
    image.freezeLayer();
    tiles.set(item, image);
  }
  return tiles.get(item);
}
function displayedGear(item) {
  if (!displays.has(item)) {
    const image = surface(16, 32, b => packItem(b, 7, 15, item));
    image.freezeLayer();
    displays.set(item, image);
  }
  return displays.get(item);
}

// Fit the existing PixelFX logs and flame inside one cell. Only caveLights
// may illuminate adjacent cells, so the baked halo cannot leak through walls.
const hearth = surface(16,16);
const fire = {
  w:32,
  blit(sprite,x,y) {
    for (let j=0;j<16;j++) for (let i=0;i<16;i++) {
      const u=2*i-x, v=2*j-y;
      const pixel=u>=0 && u<sprite.w && v>=0 && v<sprite.h ? sprite.data[v*sprite.w+u] : 0;
      // Keep solid coals and flames, discard the translucent baked light.
      hearth.data[j*16+i]=(pixel>>>24)>=180 ? pixel : 0;
    }
  },
};
function drawHearth(b,x,y,time) {
  effect(fire,'camp',16,26,time);
  b.blit(hearth,x,y);
}

// Valley clouds, rain and fog drift left. Storm and blizzard travel right.
function blowsLeft(g) {
  const weather=weatherAt(g.clock);
  return weather!=='storm' && weather!=='blizzard';
}

// Only the short inscription is drawn on the sign. Limit the cached pixel
// data to 128 KiB and avoid permanent native uploads for editable text.
const labels=new Map();
function signLabel(value) {
  let inscription='';
  for (const char of value.trim()) {
    if (width(inscription + char)>12) break;
    inscription+=char;
  }
  let label=labels.get(inscription);
  if (!label) {
    label=surface(16,16,glyphs=>text(glyphs,inscription,2,2,edge,0,1,0));
    if (labels.size>=128) labels.delete(labels.keys().next().value);
    labels.set(inscription,label);
  }
  return label;
}

// A tile is anchored at the lower left of the furnishing's base cell.
const maxTileWidth=Math.max(...Object.values(sprites).map(rows=>rows[0].length));
const maxTileHeight=Math.max(...Object.values(sprites).map(rows=>rows.length));
export function drawDecor(b, g, cam) {
  for (const entry of g.decor ?? []) {
    if (!entry || !Number.isFinite(entry.x) || !Number.isFinite(entry.y)) continue;
    const x=entry.x-cam, bottom=entry.y+b.offsetY+16;
    if (x>=b.w || x+maxTileWidth<=0 || bottom<=0 || bottom-maxTileHeight>=b.h) continue;
    if (entry.item==='campfire') {
      if (x+16>0 && bottom-16<b.h) drawHearth(b,x,entry.y,Number.isFinite(g.t) && g.t>0 ? g.t : 0);
      continue;
    }
    if (!Object.hasOwn(sprites, entry.item)) continue;
    const image = tile(entry.item), {w, h} = image;
    const y = entry.y + 16 - h;
    if (x+w<=0 || bottom-h>=b.h) continue;
    b.blit(image, x, y, entry.item==='vane' && blowsLeft(g));
    if (entry.item === 'teleporter') {
      // Light catches the inlay only. The opening stays clear even with no destination.
      const time = Number.isFinite(g.t) ? g.t : (g.clock ?? 0);
      const glint = [1,2,3,3,2,1,0,0][Math.floor(time * 4) & 7];
      b.p(x + 6 + glint, y + 14, colors.I);
      b.p(x + 6 + glint, y + 2, colors.I);
      b.p(x + 2, y + 7, glint < 2 ? colors.C : colors.c);
      b.p(x + 13, y + 7, glint < 2 ? colors.c : colors.C);
    }
    if (entry.item === 'sign' && typeof entry.text === 'string' && entry.text) {
      b.blit(signLabel(entry.text), x, y);
    }
    if (entry.display?.count > 0 && supportsDisplay(entry.item, entry.display.item))
      b.blit(displayedGear(entry.display.item), x, y);
  }
}

const finishes = {teal:['438b89','b8e1c6','24505d'], red:['ad5854','f1b28c','683d4d'], gold:['bb904b','f5d69a','74533f']};
export function drawFinish(b, x, y, finish) {
  if (!finish || !Object.hasOwn(finishes, finish.color) || !['brick','boards'].includes(finish.texture)) return;
  const [base, highlight, dark] = finishes[finish.color];
  b.shade(x, y, 16, 16, base, .48);
  if (finish.texture === 'boards') {
    for (const dx of [0,5,10,15]) {
      b.shade(x + dx, y, 1, 16, dark, .45);
      if (dx < 15) b.shade(x + dx + 1, y, 1, 16, highlight, .28);
    }
    b.shade(x + 3, y + 5, 1, 4, dark, .22);
    b.shade(x + 8, y + 9, 1, 3, dark, .22);
  } else {
    for (let row = 0; row < 4; row++) {
      b.shade(x, y + row * 4 + 3, 16, 1, dark, .5);
      b.shade(x, y + row * 4, 16, 1, highlight, .24);
      for (let dx = row % 2 ? 3 : 7; dx < 16; dx += 8)
        b.shade(x + dx, y + row * 4, 1, 3, dark, .5);
    }
  }
}
