import { craftIcon } from './discovery-art.js';
import { equipment } from './hero.js';
import { toolFor } from './inventory.js';
import { apple, ore, sprout } from './props.js';

const cream = 'fff1c8', amber = 'ffcb62';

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

export function packItem(b, x, y, item) {
  if (item === 'sword' || item === 'pickaxe' || item === 'axe') {
    equipment(b, x - 5, y + 5, -0.8, toolFor(item), 0.53);
    return;
  }
  switch (item) {
    case 'bow':
      b.line(x-6,y+6,x+6,y-6,'e5ce9c');
      for(const offset of [0,1]) {
        b.line(x-6,y+6,x-5+offset,y-2,'d39250');
        b.line(x-5+offset,y-2,x-2,y-5+offset,'ffe192');
        b.line(x-2,y-5+offset,x+6,y-6,'d39250');
      }
      break;
    case 'arrow':
    case 'poisonArrow':
      b.line(x-6,y+6,x+5,y-5,'f7bd71');
      b.r(x-6,y+3,3,3,'fff3da');
      b.poly(item==='arrow'?'cff1ff':'96ed65',x+6,y-6,x+5,y-1,x+1,y-5);
      break;
    default:
      craftIcon(b,x,y,item);
      break;
    case 'workbench':
      hammerIcon(b, x - 8, y - 8, cream);
      break;
    case 'chest':
      b.r(x - 7, y - 5, 14, 11, '25182b');
      b.r(x - 6, y - 4, 12, 9, 'a45634');
      b.r(x - 6, y - 4, 12, 2, amber);
      b.r(x - 6, y - 1, 12, 2, '582d33');
      b.r(x - 2, y - 1, 4, 4, amber);
      break;
    case 'seeds':
      b.r(x - 5, y + 3, 11, 5, '603340');
      b.r(x - 4, y + 4, 9, 3, 'b65b35');
      b.r(x - 3, y + 5, 6, 1, 'efa245');
      sprout(b, x, y + 1, 0.75);
      break;
    case 'apple':
      apple(b, x, y + 2);
      break;
    case 'dirt':
      b.r(x - 6, y - 6, 13, 13, '54333b');
      b.r(x - 6, y - 7, 13, 3, 'a8ba50');
      b.r(x - 5, y - 4, 11, 10, 'a6603c');
      b.r(x - 3, y - 3, 3, 2, 'dba169');
      b.r(x + 2, y + 1, 3, 2, '754239');
      break;
    case 'stone':
      ore(b, x, y, true);
      break;
    case 'crop':
      b.oval(x, y + 1, 4, 4, 'd84b27');
      b.r(x - 3, y - 1, 6, 3, 'ff9947');
      b.r(x - 2, y - 1, 3, 1, 'ffdfa0');
      b.line(x - 3, y - 5, x + 1, y - 2, '8aca41', 2);
      b.line(x + 1, y - 2, x + 3, y - 5, 'daf341', 2);
      break;
    case 'wood':
      b.line(x - 3, y + 1, x + 3, y - 2, 'a4492e', 7);
      b.line(x - 3, y, x + 2, y - 3, 'dd8133', 4);
      b.oval(x - 3, y + 2, 3, 3, 'ffbd63');
      b.oval(x - 3, y + 2, 1, 1, 'ae5033');
      break;
    case 'spark':
      b.poly('9c58f1', x - 5, y, x, y - 6, x + 5, y, x, y + 6);
      b.star(x, y - 1, 3, 'f7c7ff');
      b.p(x, y - 1, 'fff8ec');
      break;
    case 'ore':
    case 'rareOre': {
      const rare = item === 'rareOre';
      b.poly('282139', x - 7, y + 5, x - 7, y, x - 3, y - 5, x + 3, y - 6, x + 7, y - 2, x + 7, y + 4);
      b.poly('55516e', x - 6, y + 3, x - 3, y - 3, x + 2, y - 5, x + 6, y - 2, x + 6, y + 3);
      b.poly(rare ? 'aa77f9' : '5ac7bd', x - 4, y + 1, x - 3, y - 2, x, y - 5, x + 1, y - 2, x - 1, y + 3);
      b.poly(rare ? 'e1b5ff' : 'b5ffdf', x + 1, y + 2, x + 4, y - 3, x + 5, y, x + 3, y + 3);
      b.p(x, y - 3, 'fff6d8');
      break;
    }
  }
}
