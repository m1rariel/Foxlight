import { paintVillagers } from './village-art.js';
import { workshopColors, workshopIcons, workshopSites, workshopStations, metalColors } from './workshop-art.js';
import { decorIcon } from './decor-art.js';
import { furnishings } from './decor.js';

// Original static pixel maps. Coordinates in craftIcon describe the icon centre;
// world sprites use the same maps with their last row immediately above the feet.
const colors = {
  H:'fff8da', R:'ff9d89',
  ...workshopColors,
  '#':'281f30', w:'a66a43', h:'ebbc7e', d:'714535',
  s:'8792a0', l:'d2dee1', m:'586373', r:'b76f50',
  o:'f6b754', f:'e67842', c:'4c3a49', a:'c8b18b',
  t:'df9464', e:'f6d8a1', n:'505e79', p:'e3c69a',
};
const palettes = Object.fromEntries(Object.entries(metalColors).map(([item, ramp]) => [item, { ...colors, ...ramp }]));
const icons = {
  window: [
    '.############.',
    '.#ehhhhhhttw#.',
    '.#hw######wd#.',
    '.#twiBBhiBwd#.',
    '.#twBibhiBwd#.',
    '.#twibbwBbwd#.',
    '.#hhhhhhhhhw#.',
    '.#wwwwwwwwdd#.',
    '.#twiBBhiBwd#.',
    '.#twBibhiBwd#.',
    '.#twibbwBbwd#.',
    '##tw######wd##',
    '#yhhhhhhttwww#',
    '.############.',
  ],
  door: [
    '...########...',
    '..#ehhhhhtw#..',
    '..#htwhtwtw#..',
    '..#llwhtwtw#..',
    '..#mswhtwtw#..',
    '..#htwhtwtw#..',
    '..#ttwttwdw#..',
    '..#ttwtt#yw#..',
    '..#twttw#ow#..',
    '..#twtwwdww#..',
    '..#lswwdwdw#..',
    '..#smwwdwdw#..',
    '..#wwwdwdwd#..',
    '..##########..',
  ],
  ladder: [
    '..###....###..',
    '..#eh#...#eh#.',
    '..#thhhhhtww#.',
    '..#wdddddwwd#.',
    '..#tw#...#tw#.',
    '..#thhhhhtww#.',
    '..#wdddddwwd#.',
    '..#tw#...#tw#.',
    '..#thhhhhtww#.',
    '..#wdddddwwd#.',
    '..#tw#...#tw#.',
    '..#thhhhhtww#.',
    '..#wdddddwwd#.',
    '..####...####.',
  ],
  slope: [
    '..............',
    '...........##.',
    '..........#eh#',
    '.........#htw#',
    '........#htww#',
    '.......#htwdw#',
    '......#htwdtd#',
    '.....#htwwttd#',
    '....#htwdtwwd#',
    '...#htwdtwwdd#',
    '..#htwdtwwddd#',
    '.#htwdtwwdddc#',
    '#hhttwwwwdddc#',
    '.############.',
  ],
  roof: [
    '......##......',
    '.....#yo#.....',
    '....#yfKk#....',
    '...#ofKkff#...',
    '..#yoKkKkKk#..',
    '.#ofkk##Kkff#.',
    '#yfKk#..#Kkkk#',
    '#Kkk#....#kkk#',
    '.##tw####tw##.',
    '..#hhtttttw#..',
    '..#wd####wd#..',
    '..###....###..',
    '..............',
    '..............',
  ],
  platform: [
    '..............',
    '..............',
    '..............',
    '.############.',
    '#ehhhhwhehhhw#',
    '#hhhttwthhtww#',
    '#wwwddwddwwdd#',
    '.############.',
    '.#tw#....#tw#.',
    '..#wd#..#wd#..',
    '...#wd##wd#...',
    '....######....',
    '..............',
    '..............',
  ],
  sign: [
    '..............',
    '......##......',
    '.#####tw#####.',
    '#yehhhhhthhtw#',
    '#htdddddttttw#',
    '#tttttttttwww#',
    '#wwdddwddddwd#',
    '#wwwwwwwwwwdd#',
    '.############.',
    '.....#hw#.....',
    '.....#tw#.....',
    '.....#wd#.....',
    '.....#wd#.....',
    '.....####.....',
  ],
  paint: [
    '..........##..',
    '.........#hy#.',
    '........#tw#..',
    '.......#tw#...',
    '...####sl#....',
    '..#HKKRmm##...',
    '.#RKKKkkkkk#..',
    '.#illsKKssl#..',
    '.#sKKsKklmm#..',
    '.#lKkskssss#..',
    '.#lksmssmmm#..',
    '.#lmmmmmmm#...',
    '..#llssssm#...',
    '...#######....',
  ],
  ...workshopIcons,
  plank: [
    '..............',
    '..##########..',
    '.#hhhhhhhhhw#.',
    '.#wwwwdwwwww#.',
    '..##########..',
    '.##########...',
    '#hhhhhhhhhw#..',
    '#wwdwwwwwww#..',
    '.##########...',
    '..##########..',
    '.#hhhhhhhdww#.',
    '.#wwwwwwwwww#.',
    '..##########..',
    '..............',
  ],
  fence: [
    '..#........#..',
    '.#h#......#h#.',
    '.#w#......#w#.',
    '##w########w##',
    '#hhhhhhhhhhhh#',
    '##w########w##',
    '.#w#......#w#.',
    '.#d#......#d#.',
    '##w########w##',
    '#wwwwwwwwwwww#',
    '##d########d##',
    '.#d#......#d#.',
    '.###......###.',
    '..............',
  ],
  paving: [
    '..............',
    '....#######...',
    '...#llllsss#..',
    '...#ssssssm#..',
    '....#######...',
    '.#####.#####..',
    '#llsss#llsss#.',
    '#ssssm#ssssm#.',
    '.#####.#####..',
    '..##########..',
    '.#llllsssssm#.',
    '.#ssssmmmmmm#.',
    '..##########..',
    '..............',
  ],
  furnace: [
    '.........###..',
    '.........#s#..',
    '...#######m#..',
    '..#llsssssm#..',
    '.#ssssssssmm#.',
    '.#ss#ssss#mm#.',
    '.#ssssssssmm#.',
    '.#s########m#.',
    '.#s#cccccc#m#.',
    '.#s#cfoofc#m#.',
    '.#s#ffooff#m#.',
    '.#m########m#.',
    '..##########..',
    '..............',
  ],
  ironOre: [
    '..............',
    '....####......',
    '...#lssm#.....',
    '..#ssrrsm##...',
    '.#lsrrssmsm#..',
    '.#ssrssrrsmm#.',
    '#lssssrrssmm#.',
    '#ssrrsssssmm#.',
    '#srrossrssmm#.',
    '.#srrssrrmmm#.',
    '.#mssssssmm#..',
    '..#mmmmmmm#...',
    '...#######....',
    '..............',
  ],
  iron: [
    '..............',
    '..............',
    '....#######...',
    '...#lllllll#..',
    '..#lllllllsm#.',
    '.###########m#',
    '.#sssssssssm##',
    '.#sssssssssm#.',
    '.#mmmmmmmmmm#.',
    '..##########..',
    '..............',
    '..............',
  ],
  nail: [
    '..............',
    '.####.........',
    '#llll#..####..',
    '.#sm#..#llll#.',
    '.#sm#...#sm#..',
    '.#sm#...#sm#..',
    '.#sm#...#sm#..',
    '.#sm#...#sm#..',
    '.#sm#...#sm#..',
    '..##....#sm#..',
    '...#.....##...',
    '..........#...',
    '..............',
  ],
  anvil: [
    '..............',
    '.############.',
    '#llllllllllls#',
    '.#sssssssssmm#',
    '..###ssssmm##.',
    '.....#ssmm#...',
    '.....#ssmm#...',
    '....#sssssmm#.',
    '...#ssssssmmm#',
    '..############',
    '..#wwwwwwwww#.',
    '..#wdddddddw#.',
    '..###########.',
    '..............',
  ],
  campfire: [
    '......f.......',
    '.....fof......',
    '....foof......',
    '...ffooff.....',
    '...fooofff....',
    '..ffoooof.....',
    '..ffooooff....',
    '...foooof.....',
    '.##.ffff.##...',
    '#hww#..#wwh#..',
    '.#wwwwwwww#...',
    '..#wwwwww#....',
    '.##dddddd##...',
    '..............',
  ],
};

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
  const map = icons[item];
  if (!map) return;
  for (const [row,line] of map.entries()) {
    for (let col=0; col<line.length; col++) {
      if (line[col] !== '.') b.r(x-map[0].length+col*2,y-map.length+row*2,2,2,'493b50');
    }
  }
}

export function craftIcon(b, x, y, item) {
  if (item !== 'sign' && item !== 'torch' && furnishings.includes(item)) return decorIcon(b,x,y,item);
  const map = icons[item];
  if (!map) return;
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
  for (const station of g.stations ?? []) {
    if (station.item === 'furnace' || station.item === 'anvil' || workshopStations[station.item]) {
      atFeet(b, station.x - cam, station.y, icons[station.item]);
    }
  }
  const sites = g.recipeSites;
  paintVillagers(b, g, cam, colors);
  if (sites?.cache && !g.knownRecipes?.has('R153')) {
    atFeet(b, sites.cache.x - cam, sites.cache.y, cache);
  }
}
