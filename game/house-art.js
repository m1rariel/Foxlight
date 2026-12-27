import { surface } from './art.js';
import { CELL } from './grid.js';

// Construction keeps a fixed palette, independent of the surrounding biome.
const wood = ['372c38', '744b40', 'ae7950', 'e4b577'];
const cache = new Map();
const materials = new Set(['window', 'roof', 'platform', 'ladder', 'slopeRight', 'slopeLeft',
  'doorBottom', 'doorTop', 'openDoorBottom', 'openDoorTop']);

function paint(b, material) {
  const [edge, shade, mid, light] = wood;
  if (material === 'window') {
    b.r(0, 0, 16, 16, edge);
    b.r(1, 1, 14, 14, mid);
    b.r(2, 2, 12, 11, '285568');
    b.r(3, 3, 10, 8, '4c8f9a');
    b.line(3, 6, 6, 3, 'b1e3dd');
    b.line(9, 9, 12, 6, '79bac0');
    b.r(7, 2, 2, 11, edge);
    b.r(7, 2, 1, 11, light);
    b.r(2, 7, 12, 2, edge);
    b.r(2, 7, 12, 1, mid);
    b.r(0, 13, 16, 2, light);
    b.r(1, 15, 14, 1, shade);
  } else if (material === 'roof') {
    b.r(0, 0, 16, 16, '452e3c');
    for (let row = 0; row < 4; row++) {
      const y = row * 4;
      b.r(0, y, 16, 3, row % 2 ? 'a8584c' : 'b96751');
      b.r(0, y, 16, 1, 'e7996b');
      for (let x = row % 2 ? 3 : 7; x < 16; x += 8) b.r(x, y, 1, 3, '763e43');
    }
  } else if (material === 'platform') {
    b.r(0, 0, 16, 5, edge);
    b.r(0, 0, 16, 1, light);
    b.r(0, 1, 16, 2, mid);
    b.r(7, 1, 1, 3, shade);
    b.r(1, 1, 1, 1, 'f0d8a3');
    b.r(14, 1, 1, 1, 'f0d8a3');
    for (const x of [2, 12]) {
      b.r(x, 5, 2, 2, shade);
      b.p(x, 5, mid);
    }
  } else if (material === 'ladder') {
    for (const x of [2, 11]) {
      b.r(x, 0, 3, 16, edge);
      b.r(x, 0, 2, 16, mid);
      b.r(x, 0, 1, 16, light);
    }
    for (const y of [3, 11]) {
      b.r(3, y, 10, 3, edge);
      b.r(3, y, 9, 1, light);
      b.r(4, y + 1, 7, 1, mid);
    }
  } else if (material === 'slopeRight' || material === 'slopeLeft') {
    // One column per collision step: slopeRight rises as world X increases.
    for (let x = 0; x < CELL; x++) {
      const top = material === 'slopeRight' ? CELL - x - 1 : x;
      b.r(x, top, 1, CELL - top, shade);
      b.r(x, top, 1, 1, light);
      if (top < 15) b.r(x, top + 1, 1, 1, mid);
      if (top < 13 && x % 4 === 0) b.r(x, top + 3, 1, 16 - top - 3, edge);
    }
    b.r(0, 15, 16, 1, edge);
    b.p(material === 'slopeRight' ? 0 : 15, 15, light);
  } else {
    const top = material.endsWith('Top'), open = material.startsWith('open');
    // The jambs meet at the cell boundary without a horizontal seam.
    b.r(0, 0, 2, 16, edge);
    b.r(1, 0, 1, 16, light);
    b.r(14, 0, 2, 16, edge);
    b.r(14, 0, 1, 16, mid);
    if (top) {
      b.r(0, 0, 16, 3, edge);
      b.r(1, 1, 14, 1, light);
    } else {
      b.r(0, 14, 16, 2, edge);
      b.r(2, 14, 12, 1, mid);
    }
    const y = top ? 3 : 0, h = top ? 13 : 14;
    b.r(2, y, open ? 3 : 12, h, shade);
    b.r(2, y, open ? 1 : 11, h, mid);
    if (open) {
      b.r(4, y, 1, h, edge);
      if (!top) b.p(3, 3, 'f3d48c');
    } else {
      for (const x of [5, 9]) b.r(x, y, 1, h, shade);
      b.r(3, top ? 5 : 8, 10, 2, edge);
      b.r(3, top ? 5 : 8, 10, 1, shade);
      if (!top) {
        b.r(10, 2, 3, 3, edge);
        b.r(10, 2, 2, 2, 'f3d48c');
      }
    }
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
