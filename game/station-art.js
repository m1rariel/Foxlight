import { cos, floor, mix, mod, round, sin } from './art.js';

// A wider work surface overhangs the original cell. The feet stay on the
// same 16 px support, including for stations placed in older saves.
const colors = {
  '#':'261d35', d:'503044', r:'8d4435', w:'c87340', h:'eda652',
  b:'9c5a32', g:'e6a735', y:'ffe58a', u:'efc78a', k:'fff4cc',
  a:'34304c', m:'534e6c', s:'7787a0', l:'adc5cf', i:'edffff',
  n:'225367', t:'259a9c', T:'6de5cc', e:'822e36', f:'ef5828',
  p:'63418c', v:'b57ae0', V:'edbbff',
};

const worktop = [
  '.######################.',
  '#kyyhhhyhhhhhhyhhhhhhyg#',
  '#hwwrrwwwrrwwwwrrwwwwwb#',
  '.##dggr##########rggd##.',
  '...#ygb#........#bgy#...',
  '....#wr#........#rw#....',
  '....#hr#........#wr#....',
  '....#wr##########rw#....',
  '....#wrwhwhwwwwwrrd#....',
  '....#rd##########dr#....',
  '....#hr#........#wr#....',
  '....#bd#........#db#....',
  '....####........####....',
];
const stations = {
  workbench: [
    '..............#######...',
    '.............#illllli#..',
    '.............#lsssssl#..',
    '.............#msmmmmm#..',
    '...####.......##hw###...',
    '...#il#..###...#wr#.....',
    '...#ls#..#i#...#wr#.....',
    '...#ss####l#...#wr#.....',
    '..##mssllss#...#br#.....',
    '.#ilssmmmam#..##rd###...',
    '..##aa#######yhwrrrww#..',
    ...worktop,
  ],
  furnace: [
    '........#####...',
    '........#lss#...',
    '........#mam#...',
    '....#########...',
    '...#lllsmlssm#..',
    '..#lsmmssmmma#..',
    '.#lsm######mms#.',
    '.#sm#deeeed#ma#.',
    '.#m#deeeeeed#m#.',
    '.#s#eeeffeee#s#.',
    '.#m#effggffe#m#.',
    '.#a#fgkyyygf#a#.',
    '##gb########bg##',
    '#lssmmssssmmssa#',
    '#smmaammmmaamma#',
    '################',
  ],
  anvil: [
    '................',
    '................',
    '.......########.',
    '......#illllls#.',
    '#######lsssssm#.',
    '#illlllssmmmam#.',
    '.#lsmmmmmammma#.',
    '..###aaaasa###..',
    '.....#msma#.....',
    '....#lsmma##....',
    '...#llsssmma#...',
    '..############..',
    '..#ghwrwwrwgb#..',
    '..#brwdrrdrbr#..',
    '..#drwdrrdrdd#..',
    '..############..',
  ],
  sawmill: [
    '.....##...#.....',
    '.....#l###l#....',
    '...###illss###..',
    '..#illlsssmml#..',
    '..##lsm##msmm#..',
    '.#ilsm#yg#msmm#.',
    '.##ssm#gb#mmmm#.',
    '.#lssma##ammma#.',
    '################',
    '#yhhwhhhwwr#yh##',
    '#wrrwrrwwrd#wr##',
    '##gb########bg##',
    '.#wr#......#rd#.',
    '.#rr########wr#.',
    '.#rdrrrrrrrdrd#.',
    '.####......####.',
  ],
  loom: [
    '.###........###.',
    '.#g##########g#.',
    '.#whhwhhwhhwwr#.',
    '.#r##########d#.',
    '.#w#u.u.u.u.#r#.',
    '.#w#u.u.u.u.#r#.',
    '.#r#TTTTTTTt#d#.',
    '##gbtttyytttbg##',
    '#hw#ttyttytn#wr#',
    '##r#tttyyttn#d##',
    '.#w#tttttttn#r#.',
    '.#w#TTTTTTTt#r#.',
    '.#r#nunununu#d#.',
    '.#r##########d#.',
    '#hwr#......#wrd#',
    '#####......#####',
  ],
  alchemy: [
    '.....#####..............',
    '.....#yhg#..............',
    '.....#wbr#......####....',
    '.....#iil#......#hg#....',
    '....#illnl#.....#il#....',
    '...#ilTTtnl#...#ilvV#...',
    '..#iTTttttn#..#iVvvvp#..',
    '..#lTttTttn#..#Vvvvvp#..',
    '..#lttttttn#..#vvvpvp#..',
    '...#nnnnnn#....#pppp#...',
    '....######......####....',
    ...worktop,
  ],
  kitchen: [
    '............##..',
    '...........#h#..',
    '..........#w#...',
    '.........#r#....',
    '...######r###...',
    '..#yffgghfggf#..',
    '################',
    '#s#illllssssm#s#',
    '.##lsssssmmma##.',
    '...#ssmmmmma#...',
    '....#maaaaa#....',
    '.##############.',
    '.#ls#eeffee#sm#.',
    '.#sm#fgyygf#ma#.',
    '.#ma########aa#.',
    '.####......####.',
  ],
  jeweler: [
    '.....######.............',
    '....#gyyyyg#............',
    '...#giiTTTtg#...........',
    '...#yiTTTttg#...........',
    '...#yiTTttng#...####....',
    '...#gTtttnng#..#iTtl#...',
    '....#gttnng#..#iTTttn#..',
    '.....####ygb#..#Tttn#...',
    '.........#ygb#..#tn#....',
    '...######.#ygb######....',
    '..#hwwrrb#.#gbhwwrrr#...',
    ...worktop,
  ],
  enchanting: [
    '........................',
    '........................',
    '........................',
    '....######....######....',
    '...#ikkkkk####kkkkku#...',
    '...#kuuuukkyykkurrru#...',
    '...#kurruukggkuruuuu#...',
    '..#kuurrukkggkkurruuu#..',
    '..#kkkkkkkuugukkkkkku#..',
    '..#uuuuuuuugguyuuuuuu#..',
    '..#pppppvvvggvvvppppp#..',
    '.######################.',
    '#gyyygggggpVVpgggggyyyg#',
    '#gbbbpppppViiVpppppbbbg#',
    '.##pggp##pVTTVp##pggp##.',
    '...#ygb#.#pTTp#.#bgy#...',
    '....#vm#..#pp#..#mv#....',
    '....#pm#...##...#mp#....',
    '....#pm#........#mp#....',
    '....#pa#........#ap#....',
    '....#pa#........#ap#....',
    '....#pm#........#mp#....',
    '....#gb#........#bg#....',
    '....####........####....',
  ],
  forge: [
    '.###........###.',
    '.#l#........#s#.',
    '.#ls#..##..#sm#.',
    '.#gm###T###mbg#.',
    '.#slmtTittnmsm#.',
    '..#mnnntnnnam#..',
    '.#msm######mms#.',
    '.#tm#nnnnnn#mt#.',
    '.#Tm#nnttnn#mT#.',
    '.#tm#ntTTtn#mt#.',
    '.#ma#tTiitT#am#.',
    '##gb########bg##',
    '#llsmmtTTtmmmms#',
    '.#smaanTnaaaam#.',
    '#llsmmmmmmmmmsa#',
    '################',
  ],
};

// A highlight travels along a stationary edge. Moving the tool itself would
// imply an active crafting job, but the workshop has no such timed state.
const edges = {
  workbench:[14, 1, 7], anvil:[7, 3, 7], sawmill:[6, 2, 5],
  loom:[4, 6, 8], jeweler:[5, 2, 6],
};
// Only painted pixels outside the base cell can extend a right-click target.
export function stationPixelAt(station, x, y) {
  const item = station.item ?? 'workbench';
  if (!Object.hasOwn(stations, item)) return false;
  const map = stations[item];
  const u = floor(x) - floor(station.x) + map[0].length / 2;
  const v = floor(y) - floor(station.y) + map.length;
  return !!colors[map[v]?.[u]];
}

export function drawStation(b, item, x, feet, t = 0) {
  if (!Object.hasOwn(stations, item)) return;
  const map = stations[item];
  const width = map[0].length, height = map.length;
  const left = floor(x) - width / 2, top = floor(feet) - height;
  if (left <= -width || left >= b.w || top + b.offsetY <= -height || top + b.offsetY >= b.h) return;
  b.stamp(left, top, map, colors);
  const edge = edges[item];
  if (edge) {
    const [u, v, width] = edge;
    const phase = mod(t, 3.5);
    if (phase < 1) {
      const col = u + floor(phase * width);
      b.p(left + col, top + v, mix(colors[map[v][col]], 'ffffff', sin(phase * Math.PI)));
    }
  } else if (item === 'furnace' || item === 'forge') {
    const cold = item === 'forge', base = top + (cold ? 10 : 11);
    for (let i = 0; i < 3; i++) {
      const rise = round(1 + sin(t * 5 + i * 2.3));
      const u = left + 6 + i * 2;
      b.r(u, base - rise - 1, 1, rise + 1, cold ? colors.T : colors.g);
      b.p(u, base, cold ? colors.i : colors.y);
    }
  } else if (item === 'kitchen') {
    const phase = mod(t * 0.65, 1);
    const u = left + 5 + round(sin(phase * 6));
    const steam = mix('bcaeb2', 'fffce9', sin(phase * Math.PI));
    b.p(u, top + 3 - floor(phase * 4), steam);
    if (phase > 0.25 && phase < 0.75) b.p(u - 1, top + 4 - floor(phase * 4), steam);
    b.p(left + 7 + round(sin(t * 3) * 2), top + 5, colors.y);
  } else if (item === 'alchemy') {
    for (let i = 0; i < 2; i++) {
      const phase = mod(t * 0.76 + i * 0.5, 1);
      b.p(left + 6 + i, top + 8 - floor(phase * 4), mix(colors.t, colors.i, sin(phase * Math.PI)));
    }
  } else if (item === 'enchanting') {
    const light = 0.5 + 0.5 * sin(t * 2.7);
    b.glow(left + 12, top + 8, 4, 'bc87ff', 0.1 + light * 0.25);
    b.p(left + 11, top + 2 - round(light), mix(colors.v, colors.V, light));
    b.p(left + 12, top + 1 + round(light), colors.v);
  }
}

// Keep a gold edge visible even when the face turns away from the camera.
const coinColors = {
  '#':'4b2537', b:'a34827', o:'e78523', g:'ffc43b', y:'ffea77', k:'fffdd6',
};
const coinFrames = [
  [
    '..#####..',
    '.#kyygo#.',
    '#kygggob#',
    '#ygoyygo#',
    '#ygobogo#',
    '#ygobogo#',
    '#ggobogo#',
    '#ogooogo#',
    '#bogggob#',
    '.#booob#.',
    '..#####..',
  ],
  [
    '..#####..',
    '.#kyygo#.',
    '.#yggbo#.',
    '.#ygogo#.',
    '.#ygobo#.',
    '.#ygobo#.',
    '.#ggobo#.',
    '.#ogogo#.',
    '.#bogbo#.',
    '.#boobb#.',
    '..#####..',
  ],
  [
    '...###...',
    '..#kyg#..',
    '..#ygb#..',
    '..#yob#..',
    '..#yob#..',
    '..#gob#..',
    '..#gob#..',
    '..#gob#..',
    '..#oob#..',
    '..#obb#..',
    '...###...',
  ],
  [
    '...###...',
    '...#k#...',
    '...#y#...',
    '...#y#...',
    '...#y#...',
    '...#g#...',
    '...#g#...',
    '...#o#...',
    '...#o#...',
    '...#b#...',
    '...###...',
  ],
];
export function drawDrop(b, drop, x, y, t = 0) {
  if (drop.coin !== false) {
    const angle = t * 2.6;
    const frame = round(3 * (1 - Math.abs(cos(angle))));
    b.stamp(x - 4, y - 5, coinFrames[frame], coinColors, frame > 0 && sin(angle * 2) < 0);
  }
  if (drop.spark) {
    const v = y - (drop.coin === false ? 0 : 10) + round(sin(t * 3.6));
    b.star(x, v, 5, '4a2966');
    b.star(x, v, 4, 'a562eb');
    b.star(x, v, 3, mix('d693ff', 'ffecff', 0.5 + 0.5 * sin(t * 4)));
    b.p(x, v, 'fffedb');
    b.p(x + round(4 * cos(t * 3)), v + round(4 * sin(t * 3)), 'f0bdff');
  }
}
