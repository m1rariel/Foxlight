import { surface } from './art.js';
import { CELL } from './grid.js';

// Construction keeps a fixed palette, independent of the surrounding biome.
const colors = {
  '#':'282133', d:'513140', w:'895042', h:'bd7448', l:'e9a765', e:'ffd798',
  a:'a76a36', g:'e7aa48', G:'ffe9a0', s:'485068', m:'7a8c98', L:'d0ddd4',
  t:'1c354b', b:'285c70', c:'398b99', C:'76cbbf', I:'cff5da',
  v:'382636', j:'593646', k:'704452', n:'92585a',
  r:'763644', R:'aa4844', o:'d56847', O:'fa9b5d',
};
const cache = new Map();
const materials = new Set(['window', 'roof', 'platform', 'ladder', 'slopeRight', 'slopeLeft',
  'floor', 'wall', 'fence', 'gate', 'openGate', 'paving',
  'doorBottom', 'doorTop', 'openDoorBottom', 'openDoorTop']);

const tiles = {
  floor: [
    'ellllllelllllllh',
    'hhhhhhhhhhlhhhhh',
    'hw#whhhwwwwwh#ww',
    'wwwddddwwwwwwwww',
    '################',
    'hlhhhwlhhwwdhhhh',
    'hwwwwwwwwwwdhhww',
    'wwwddwwwwwwdwwww',
    'dddddddddddddddd',
    'whhwdhhhhhhlhhww',
    'wwwwdwwwddwwwwwh',
    'wwwwdwwwwwwwwwww',
    'dddddddddddddddd',
    'wwwwwwwwwwwwwwww',
    'dddddddddddddddd',
    '################',
  ],
  wall: [
    'kkkkkknkkkvkkkkk',
    'jjkkkjjkkkvkkjjj',
    'jjjjjjjjjjvjjjjj',
    'vvvvvvvvvvvvvvvv',
    'knkvkkkkkkkkknkk',
    'kkkvkjkkjjjkkkkk',
    'jjjvjjjjjjjjjjjj',
    'vvvvvvvvvvvvvvvv',
    'kkkkkknkkkvkkkkk',
    'jkkjjkkjjjvkkjkk',
    'jjjjjjjjjjvjjjjj',
    'vvvvvvvvvvvvvvvv',
    'kkkvkkknkkkkkkkk',
    'jjkvkkkkjjjkkkjj',
    'jjjvjjjjjjjjjjjj',
    'vvvvvvvvvvvvvvvv',
  ],
  paving: [
    'sLLLLmssLLLmmmss',
    'mmmmmmsmmmmmmmmm',
    'smmmms#smmmmmmms',
    '#ssss###sssssss#',
    'mms#sLLLLLms#sLm',
    'mmm#mmmmmmmm#mmm',
    'mms#smmmmmms#smm',
    'ss###ssssss###ss',
    'sLLLLmmmssLLLmms',
    'mmmmmmmmm#mmmmmm',
    'smmmmmmms#smmmms',
    '#sssssss###ssss#',
    'mmms#smmmmmms#sm',
    'smms#mmmmmmmm#ms',
    'sss##ssssssss##s',
    '################',
  ],
  fence: [
    '...##......##...',
    '..#el#....#el#..',
    '.#lhhw#..#lhhw#.',
    '.#lhww#..#lhww#.',
    '##lhww####lhww##',
    'hlhGwwlhhlhGwwlh',
    'wwwwwwwwwwwwwwww',
    '##whwd####whwd##',
    '.#lhww#..#lhww#.',
    '.#lhww#..#lhww#.',
    '##lhww####lhww##',
    'hlhGwwlhhlhGwwlh',
    'wwwwwwwwwwwwwwww',
    '##whwd####whwd##',
    '.#whwd#..#whwd#.',
    '.#dwwd#..#dwwd#.',
  ],
  gate: [
    '.##..........##.',
    '#el#........#el#',
    '#hw##########hw#',
    '#mmlhhhhhhhl#hw#',
    '#sGhwwwwwlhw#hw#',
    '#hw#w#..lh#w#hw#',
    '#hw#w#.lh.#w#hw#',
    '#hw#w#lh..#GGga#',
    '#hw#wlh...#aaas#',
    '#hw#lh....#w#hw#',
    '#hwlh.....#w#hw#',
    '#mmlhhhhhhhl#hw#',
    '#sGwwwwwwwww#hw#',
    '#hw##########hw#',
    '#ww#........#ww#',
    '#wd#........#wd#',
  ],
  window: [
    '################',
    '#ellhhhhhhhhhlh#',
    '#h############w#',
    '#h#bcCIh#ccCb#w#',
    '#h#cCIch#cCcb#w#',
    '#h#CIcbh#Cccb#w#',
    '#h#ccbbh#ccbb#w#',
    '#hhlhhhgghhhhhw#',
    '#w#####ga#####w#',
    '#h#cCCbh#bcCc#w#',
    '#h#cCbbh#cCcb#w#',
    '#h#bbbbh#Cbbb#w#',
    '#w#tttth#tttt#w#',
    '#elllllllllllhh#',
    '#hwwwwdhwwwwwwd#',
    '################',
  ],
  roof: [
    'rRooooRrrRooooRr',
    'rROoooRrrROoooRr',
    'rROoooRrrROoooRr',
    'rRoooRRrrRoooRRr',
    'roOooRRrroOooRRr',
    'drRooRrddrRooRrd',
    'rrrRRrrRrrrRRrrR',
    'oRrddrROoRrddrRO',
    'ooRrrRooooRrrRoo',
    'ooRrrROoooRrrROo',
    'ooRrrROoooRrrROo',
    'oRRrrRoooRRrrRoo',
    'oRRrroOooRRrroOo',
    'oRrddrRooRrddrRo',
    'RrrRrrrRRrrRrrrR',
    'drROoRrddrROoRrd',
  ],
  platform: [
    'lellllllhlllllll',
    'hGhhwhhhdhhhhhGh',
    'wwwwwhwwdwwhwwww',
    'ddwwwwdddddwwwdd',
    '################',
    '..#hw#....#hw#..',
    '..#w#......#w#..',
    '..##........##..',
  ],
  ladder: [
    '..#hw#....#hw#..',
    '..#hw#....#hw#..',
    '..############..',
    '.#lGlllllllhGl#.',
    '.#whwwwwwwwwww#.',
    '..############..',
    '..#lw#....#hw#..',
    '..#hw#....#hw#..',
    '..#hw#....#hw#..',
    '..#ww#....#hw#..',
    '..############..',
    '.#lGlllllhhhGl#.',
    '.#whwwwwwwwwww#.',
    '..############..',
    '..#lw#....#lw#..',
    '..#hw#....#hw#..',
  ],
};

tiles.openGate = tiles.gate.map((row,y) =>
  row.slice(0,4) + (y===7 ? 'g#' : y>=2 && y<=13 ? 'w#' : '..') + '......' + row.slice(12));

// Paint a continuous two-cell doorway. Open and closed leaves share the jambs.
const door = [
  '################',
  '#elllllhhlllllh#',
  '#hwwwwwwwwwwwww#',
  '#w############w#',
  '#h#lhhhgghhhh#w#',
  '#h#hw#gCCg#hw#w#',
  '#h#h#bCIICb#w#w#',
  '#hg#bcCIICcb#gw#',
  '#h#h#bcCCcb#w#w#',
  '#h#hw#gbbg#hw#w#',
  '#h#hwddggddhw#w#',
  '#h#hwlhwdlhww#w#',
  '#h#Lmmmsmmmss#w#',
  '#h#sGsssssGs#ww#',
  '#h#dddddddddd#w#',
  '#h#lhhwhwhhww#w#',
  '#h#lhhwhwhhww#w#',
  '#h#hhwlhwh##w#w#',
  '#h#hhwlhw#Gg#ww#',
  '#h#hhwlhw#ga#ww#',
  '#h#hhwhhww##w#w#',
  '#h#hwwhhwlhww#w#',
  '#h#hhwhhwlhww#w#',
  '#h#Lmmmssmmmssw#',
  '#h#sGsssssGss#w#',
  '#h#dddddddddd#w#',
  '#h#hhwlhwhhww#w#',
  '#h#whwhhwhwww#w#',
  '#w#wwwwdwwwww#w#',
  '#w############w#',
  '#hlllhhhhhhhhhh#',
  '################',
];
const openDoor = door.map((row, y) => {
  if (y < 4 || y > 28) return row;
  const leaf = y === 18 ? '#g#' : y === 12 || y === 23 ? '#m#' : '#h#';
  return row.slice(0, 2) + leaf + '.........' + row.slice(14);
});

function paint(b, material) {
  if (Object.hasOwn(tiles, material)) {
    b.stamp(0, 0, tiles[material], colors);
  } else if (material === 'slopeRight' || material === 'slopeLeft') {
    // The stepped lip follows the collision boundary down to the last pixel.
    for (let step = 0; step < CELL; step++) {
      const x = material === 'slopeRight' ? 15 - step : step;
      for (let y = step; y < CELL; y++) {
        const depth = y - step;
        const plank = y === 15 ? '#' : y === 14 ? '#hddd' : '#hwww';
        b.p(x, y, colors['lhw#'[depth] ?? plank[step % plank.length]]);
      }
    }
  } else {
    const rows = material.startsWith('open') ? openDoor : door;
    b.stamp(0, material.endsWith('Top') ? 0 : -CELL, rows, colors);
  }
}

export function houseTile(material) {
  if (!materials.has(material)) return null;
  if (!cache.has(material)) {
    const image = surface(CELL, CELL, b => paint(b, material));
    image.freezeLayer();
    cache.set(material, image);
  }
  return cache.get(material);
}
