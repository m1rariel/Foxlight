import { round, surface } from './art.js';
import { furnishings } from './decor.js';

const edge = '322a3a', shade = '704a43', wood = 'b27c53', light = 'e6b981';
function board(b, x, y, w, h) {
  b.r(x, y, w, h, edge);
  b.r(x + 1, y, w - 2, h - 1, wood);
  b.r(x + 1, y, w - 2, 1, light);
  if (h > 2) b.r(x + 2, y + h - 2, w - 4, 1, shade);
}
function paint(b, item) {
  if (item === 'bed') {
    board(b, 0, 5, 32, 9);
    b.r(0, 2, 3, 14, edge);
    b.r(1, 2, 1, 12, light);
    b.r(29, 7, 3, 9, edge);
    b.r(30, 7, 1, 7, wood);
    b.r(3, 5, 26, 6, '33696e');
    b.r(4, 5, 7, 4, 'eadac1');
    b.r(5, 5, 5, 1, 'fff1d1');
    b.r(11, 5, 18, 2, '77b4ac');
    b.r(11, 7, 2, 4, 'd2be8c');
    b.r(13, 10, 16, 1, '244955');
  } else if (item === 'teleporter') {
    b.r(1, 13, 14, 3, edge);
    b.r(2, 13, 12, 1, '94b1bc');
    b.r(3, 14, 10, 1, '52788c');
    b.poly(edge, 2, 12, 2, 4, 5, 0, 10, 0, 14, 4, 14, 12, 11, 12, 11, 5, 9, 3, 6, 3, 5, 5, 5, 12);
    b.line(3, 11, 3, 5, '6688a0');
    b.line(3, 5, 6, 1, 'add2d5');
    b.line(6, 1, 10, 1, 'add2d5');
    b.line(10, 2, 12, 5, '6688a0');
    b.line(12, 5, 12, 11, '44657c');
    for (const [x,y] of [[4,6],[8,2],[12,8]]) {
      b.r(x-1, y, 2, 2, '53aeb0');
      b.p(x, y, 'c0f7df');
    }
  }
}

const tiles = new Map();
let bedIcon;

function tile(item) {
  if (!tiles.has(item)) {
    const image = surface(item === 'bed' ? 32 : 16,16,b=>paint(b,item));
    image.freezeLayer();
    tiles.set(item,image);
  }
  return tiles.get(item);
}

export function drawDecor(b,g,cam) {
  for (const {item,x,y} of g.decor) {
    if (!furnishings.includes(item)) continue;
    const image = tile(item);
    const u = round(x-cam);
    if (u + image.w > 0 && u < b.w) b.blit(image,u,y);
  }
}

export function decorIcon(b,x,y,item) {
  const image = tile(item);
  if (item !== 'bed') return b.blit(image,x-8,y-8);
  if (!bedIcon) bedIcon = surface(16,8,dst=>{
    for (let row=0;row<8;row++) for (let col=0;col<16;col++)
      dst.data[row*16+col] = image.data[row*2*32+col*2];
  });
  b.blit(bedIcon,x-8,y-4);
}
