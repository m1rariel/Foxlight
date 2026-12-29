export { craftIcon as packItem } from './discovery-art.js';

export function hammerIcon(b, x, y, highlight) {
  b.stamp(x, y, [
    '.....####.......',
    '....#hhss#......',
    '...#hsssss#.....',
    '..#hssmmsss#....',
    '...##mmmdssh#...',
    '.....#md#dssh#..',
    '......##g#dssh#.',
    '......#gw##dssm#',
    '.....#gwd#.##mm#',
    '....#gwd#....##.',
    '...#gwd#........',
    '..#gwd#.........',
    '.#gwd#..........',
    '#gwd#...........',
    '#wd#............',
    '.##.............',
  ], { '#': '21192b', h: highlight, s: 'c5e1ed', m: '7994b0', d: '64404a', g: 'ffce70', w: 'bd6a39' });
}
