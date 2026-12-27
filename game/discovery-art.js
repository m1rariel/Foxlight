import { ancientItem } from './ancient-items.js';
import { drawAncientIcon } from './ancient-weapon-art.js';
import { drawFishingItem, rodPixels } from './fishing-art.js';
import { fishingRod } from './fishing-items.js';
import { seriesIcons, seriesPalettes } from './series-art.js';
import { drawStarShard } from './rare-event-art.js';
import { paintVillagers } from './village-art.js';
import { packIcons } from './pack-icons.js';
import { fixtureIcons } from './fixture-icons.js';
import { drawRelic } from './relic-art.js';
import { workshopColors, workshopIcons, workshopSites, metalColors } from './workshop-art.js';
import { drawStation } from './station-art.js';

// Icons are centred on the slot. World objects use their own feet-anchored art.
const colors = {
  ...workshopColors,
  H:'fff8da', R:'ff9d89', Y:'edff96',
  '#':'281f30', w:'a66a43', h:'ebbc7e', d:'714535',
  s:'8792a0', l:'d2dee1', m:'586373', r:'b76f50',
  o:'f6b754', f:'e67842', c:'4c3a49', a:'c8b18b',
  t:'df9464', e:'f6d8a1', n:'505e79', p:'e3c69a',
};
const palettes = Object.fromEntries(Object.entries(metalColors).map(([item, ramp]) => [item, { ...colors, ...ramp }]));
Object.assign(palettes,seriesPalettes);
const icons = {
  ...seriesIcons,
  ...workshopIcons,
  ...packIcons,
  ...fixtureIcons,
  nail: [
    '..............',
    '..####........',
    '.#Hills#......',
    '..##sm#..####.',
    '...#lm#.#Hils#',
    '...#lm#.#msm#.',
    '...#lm##ls##..',
    '...#sm#ls#....',
    '...#smss#.....',
    '...#msm#......',
    '..#sm##.......',
    '..#m##........',
    '..##..........',
    '..............',
  ],
  plank: [
    '..............',
    '....#########.',
    '...#eyhthhhtw#',
    '..#htttwwtwwd#',
    '.#hhhhhhhhwwd#',
    '#wttwtwttwwdd#',
    '.##########dc#',
    '..#htwthhtww#.',
    '.#hhhhhhhtwd#.',
    '#wttwwttwwdc#.',
    '#wwwwwwdddc#..',
    '.##########...',
    '..............',
    '..............',
  ],
  fence: [
    '..##......##..',
    '.#eh#....#eh#.',
    '.#tw#....#tw#.',
    '##tw######tw##',
    '#yhshhhhhhshw#',
    '#wwmwwwwwwmwd#',
    '.#tw######tw#.',
    '.#wd#....#wd#.',
    '##tw######tw##',
    '#htstthtttstw#',
    '#wwmwwwwwwmwd#',
    '.#wd######wd#.',
    '.#wd#....#wd#.',
    '.####....####.',
  ],
  paving: [
    '..............',
    '.....#######..',
    '....#Hllsss#..',
    '...#llsssmsm#.',
    '..#########m#.',
    '.##ills#lsm##.',
    '#lllsmm#ssmm#.',
    '#ssmmmm#mmmn#.',
    '.###########..',
    '..#illlssssm#.',
    '.#llsmmssmmn#.',
    '.#mmmmmnnnn#..',
    '..#########...',
    '..............',
  ],
  campfire: [
    '......#.......',
    '.....#o#......',
    '....#yo#..#...',
    '...#oyo###o#..',
    '..#foyyofyo#..',
    '..#oyHyyoof#..',
    '..#fyHHHyof#..',
    '...#oyHyof#...',
    '.##.#foof#.##.',
    '#ehw######htw#',
    '#hwthyyhhtwwd#',
    '.##whtwwddd##.',
    '.#thw####htw#.',
    '..###....###..',
  ],
  furnace: [
    '........###...',
    '.......#lls#..',
    '.......#smn#..',
    '....####smn#..',
    '...#illsmmn#..',
    '..#llsmm#smn#.',
    '.#ys#######on#',
    '.#ls#ccfoo#sn#',
    '.#sm#cfyof#mn#',
    '.#sm#foHyo#mn#',
    '.#mn#oyHyo#nn#',
    '.#yollsssmmon#',
    '.#mn#######nn#',
    '.###.......###',
  ],
  anvil: [
    '..............',
    '......#######.',
    '.#####Hilsssm#',
    '#Hillsllllssm#',
    '.#lsmmsssmmnn#',
    '..##mmsmmnn##.',
    '....##lsmn#...',
    '.....#smnn#...',
    '....#lsmmmn#..',
    '...#ilssmmmn#.',
    '..#ymmmmmmmmo#',
    '..#hhtttwwwwd#',
    '..#wwwddddddc#',
    '..###########.',
  ],
};

const carpenter = [
  '..###......###..',
  '.#ttt#....#ttt#.',
  '.#tet######tet#.',
  '..#tttttttttt#..',
  '..#thhhhhhhht#..',
  '.#thhhhhhhhhht#.',
  '.#th#hhhh#hht#..',
  '.#th#heeh#hht#..',
  '..#hhe##ehhh#...',
  '...#hheehhh#....',
  '....#######.....',
  '...#nnppnnn#....',
  '..#tnnppnnnt#...',
  '.#tt#ppppp#tt#..',
  '.#tt#ppppp#tt#..',
  '..###ppapp###...',
  '....#ppapp#.....',
  '....#ppppp#.....',
  '....#aaaaa#.....',
  '....#nn#nn#.....',
  '....#nn#nn#.....',
  '...#ddd#ddd#....',
  '...#########....',
];
const cache = [
  '.......####...',
  '......#papp#..',
  '......#pepp#..',
  '...####pppp#..',
  '..#ssss#pap#..',
  '.#sssss#ppp#..',
  '#ssrrsss####..',
  '#srrrsssssm#..',
  '#ssssssmsmm#..',
  '.#ssssmmmmm#..',
  '..#########...',
];

export function recipeSilhouette(b, x, y, item) {
  if (item!==fishingRod && !Object.hasOwn(icons,item)) return;
  const map = item===fishingRod ? rodPixels : icons[item];
  for (const [row,line] of map.entries()) {
    for (let col=0; col<line.length; col++) {
      if (line[col] !== '.') b.r(x-map[0].length+col*2,y-map.length+row*2,2,2,'493b50');
    }
  }
}

export function craftIcon(b, x, y, item) {
  if (ancientItem(item)) return drawAncientIcon(b,item,x,y);
  if (item === 'starShard') return drawStarShard(b,Math.round(x),Math.round(y));
  if (drawFishingItem(b,x,y,item)) return;
  if (!Object.hasOwn(icons, item)) return drawRelic(b,x,y,item);
  const map = icons[item];
  const palette = palettes[item] ?? colors;
  b.stamp(Math.floor(x - map[0].length / 2), Math.floor(y - map.length / 2), map, palette);
}

function atFeet(b, x, y, map) {
  const left = Math.floor(x - map[0].length / 2);
  if (left + map[0].length <= 0 || left >= b.w || y + b.offsetY <= 0 || y + b.offsetY - map.length >= b.h) return;
  b.stamp(left, Math.floor(y - map.length), map, colors);
}

export function paintDiscoveries(b, g, cam) {
  for (const site of g.workshopSites ?? []) {
    if (site.cooldown > 0 || site.item === 'farmer' || site.item === 'herbalist') continue;
    const map = workshopSites[site.item];
    if (map) atFeet(b, site.x - cam, site.y, map);
  }
  for (const station of g.stations ?? [])
    drawStation(b, station.item, station.x - cam, station.y, g.t);
  const sites = g.recipeSites;
  paintVillagers(b, g, cam, colors);
  if (sites?.cache && (!g.knownRecipes?.has('R153') || g.knowsSpark && !g.grimoire)) {
    atFeet(b, sites.cache.x - cam, sites.cache.y, cache);
  }
  for (const bench of g.workbenches ?? [])
    drawStation(b, 'workbench', Math.round(bench.x - cam), Math.round(bench.y), g.t);
}
