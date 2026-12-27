import { surface } from './art.js';
import { packItem } from './item-art.js';
import { text, width } from './type.js';

const edge = '322a3a', shade = '704a43', wood = 'b27c53', light = 'e6b981';
const dimensions = {table:[32,16], shelf:[16,16], sign:[16,16], rack:[16,32],
  mannequin:[16,32], bed:[32,16], teleporter:[16,16]};
const tiles = new Map(), displays = new Map();
const tools = new Set(['sword', 'axe', 'pickaxe']);

function board(b, x, y, w, h) {
  b.r(x, y, w, h, edge);
  b.r(x + 1, y, w - 2, h - 1, wood);
  b.r(x + 1, y, w - 2, 1, light);
  if (h > 2) b.r(x + 2, y + h - 2, w - 4, 1, shade);
}
function paint(b, item) {
  if (item === 'table') {
    board(b, 0, 3, 32, 5);
    for (const x of [3,25]) {
      b.r(x, 8, 4, 8, edge);
      b.r(x, 8, 2, 7, wood);
    }
    b.r(7, 11, 18, 2, shade);
    b.r(6, 4, 1, 2, shade);
    b.r(23, 4, 1, 2, shade);
  } else if (item === 'shelf') {
    b.r(1, 0, 14, 16, edge);
    b.r(3, 1, 10, 14, shade);
    b.r(2, 0, 1, 16, light);
    b.r(13, 1, 1, 14, wood);
    for (const y of [0,7,14]) board(b, 0, y, 16, 2);
    for (const [x, h, color] of [[4,4,'537e86'],[7,5,'b65d59'],[10,3,'dab97c']]) {
      b.r(x, 7 - h, 2, h, color);
      b.p(x, 7 - h, 'efcfa2');
    }
    b.r(5, 11, 7, 3, wood);
    b.r(6, 10, 5, 1, light);
  } else if (item === 'sign') {
    b.r(7, 9, 3, 7, edge);
    b.r(7, 9, 1, 7, wood);
    board(b, 0, 0, 16, 11);
    b.p(1, 2, 'ffe2a3');
    b.p(14, 8, shade);
  } else if (item === 'rack') {
    b.r(2, 2, 3, 28, edge);
    b.r(3, 2, 1, 27, wood);
    b.r(11, 2, 3, 28, edge);
    b.r(11, 2, 1, 27, light);
    board(b, 1, 4, 14, 3);
    board(b, 1, 20, 14, 3);
    board(b, 0, 29, 16, 3);
    for (const x of [5,10]) b.r(x, 8, 1, 3, light);
  } else if (item === 'mannequin') {
    b.r(7, 20, 2, 10, edge);
    b.r(7, 20, 1, 9, light);
    board(b, 2, 29, 12, 3);
    b.r(5, 1, 6, 7, edge);
    b.r(6, 1, 4, 6, wood);
    b.r(6, 1, 3, 1, light);
    b.r(7, 7, 2, 3, shade);
    b.poly(edge, 2, 10, 6, 8, 10, 8, 14, 10, 12, 20, 4, 20);
    b.poly(wood, 3, 11, 6, 9, 9, 9, 12, 11, 10, 19, 5, 19);
    b.line(4, 11, 6, 17, light);
    b.r(6, 19, 4, 4, shade);
  } else if (item === 'bed') {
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
function tile(item) {
  if (!tiles.has(item)) {
    const image = surface(...dimensions[item], b => paint(b, item));
    image.freezeLayer();
    tiles.set(item, image);
  }
  return tiles.get(item);
}
function displayedTool(item) {
  if (!displays.has(item)) {
    const image = surface(16, 32, b => packItem(b, 7, 15, item));
    image.freezeLayer();
    displays.set(item, image);
  }
  return displays.get(item);
}

export function drawDecor(b, g, cam) {
  for (const entry of g.decor ?? []) {
    if (!entry || !Object.hasOwn(dimensions, entry.item) || !Number.isFinite(entry.x) || !Number.isFinite(entry.y)) continue;
    const [w, h] = dimensions[entry.item], x = entry.x - cam, y = entry.y + 16 - h;
    if (x + w <= 0 || x >= b.w || y + b.offsetY + h <= 0 || y + b.offsetY >= b.h) continue;
    b.blit(tile(entry.item), x, y);
    if (entry.item === 'sign' && typeof entry.text === 'string' && entry.text) {
      // The sign carries a compact inscription; the interaction UI shows its full text.
      let inscription = '';
      for (const char of entry.text.trim()) {
        if (width(inscription + char) > 12) break;
        inscription += char;
      }
      const label = surface(16, 16, glyphs => text(glyphs, inscription, 2, 2, edge, 0, 1, 0));
      b.blit(label, x, y);
    }
    if (['rack','mannequin'].includes(entry.item) && tools.has(entry.display?.item) && entry.display.count > 0)
      b.blit(displayedTool(entry.display.item), x, y);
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

export function decorIcon(b,x,y,item) {
  const image=tile(item);
  if (!image) return;
  if (image.w===16 && image.h===16) return b.blit(image,x-8,y-8);
  const w=image.w/2, h=image.h/2;
  const icon=surface(w,h,dst=>{
    for(let j=0;j<h;j++)for(let i=0;i<w;i++)
      dst.data[j*w+i]=image.data[j*2*image.w+i*2];
  });
  b.blit(icon,x-w/2,y-h/2);
}
