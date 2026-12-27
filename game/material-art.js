import { surface } from './art.js';
import { CELL } from './grid.js';

const cache = new Map();
const materials = new Set(['sand', 'gravel', 'ice', 'snow', 'wood']);

function paint(b, id) {
  if (id === 'sand') {
    b.r(0, 0, 16, 16, 'bd925f');
    // Soft dune bands are stepped, with small clusters rather than random noise.
    b.r(0, 0, 16, 2, 'ead09a');
    b.r(0, 2, 7, 1, 'd9b779');
    b.r(7, 3, 9, 1, 'd9b779');
    b.r(0, 7, 6, 1, 'a57853');
    b.r(6, 8, 10, 1, 'a57853');
    b.r(0, 6, 6, 1, 'd9b779');
    b.r(6, 7, 10, 1, 'd9b779');
    b.r(0, 12, 9, 1, 'd9b779');
    b.r(9, 11, 7, 1, 'd9b779');
    for (const [x,y] of [[3,4],[12,5],[5,10],[2,14],[11,13]]) {
      b.r(x, y, 2, 1, 'efd7a7');
      b.p(x + 1, y + 1, 'a57853');
    }
    b.r(0, 15, 16, 1, '936c4e');
  } else if (id === 'gravel') {
    b.r(0, 0, 16, 16, '414253');
    for (const [x,y,w,h] of [[1,1,5,4],[8,0,6,4],[5,5,5,4],[0,7,4,5],[11,6,5,5],[5,11,6,4],[12,12,4,3]]) {
      b.r(x, y + 1, w, h - 1, '2e3041');
      b.r(x, y, w - 1, h - 1, '767784');
      b.r(x + 1, y, w - 2, 1, 'a5a6af');
      b.r(x + 1, y + 1, w - 2, Math.max(1, h - 3), '8c8e99');
    }
    b.r(0, 0, 5, 1, 'a5a6af');
    b.r(0, 15, 16, 1, '2e3041');
  } else if (id === 'ice') {
    b.r(0, 0, 16, 16, '588ca9');
    b.poly('77b4c9', 0, 0, 15, 0, 15, 5, 5, 15, 0, 15);
    b.poly('a9dce3', 0, 0, 12, 0, 0, 12);
    b.line(2, 10, 10, 2, 'd6f2ed');
    b.line(6, 12, 13, 5, '8ecbd6');
    // A branched fissure gives the block an icy face without transparent holes.
    b.line(12, 2, 9, 7, '3e6f93');
    b.line(9, 7, 11, 12, '3e6f93');
    b.line(9, 7, 5, 8, '3e6f93');
    b.line(13, 2, 10, 7, 'd6f2ed');
    b.r(0, 0, 16, 1, 'def5ef');
    b.r(0, 1, 1, 14, 'a9dce3');
    b.r(15, 1, 1, 15, '3e6f93');
    b.r(0, 15, 16, 1, '365c7c');
  } else if (id === 'snow') {
    b.r(0, 0, 16, 16, 'c3d9e0');
    b.r(0, 0, 16, 6, 'edf5ec');
    b.r(1, 6, 5, 2, 'edf5ec');
    b.r(10, 6, 6, 3, 'edf5ec');
    b.r(0, 0, 16, 1, 'fff9e9');
    b.r(3, 2, 4, 1, 'fff9e9');
    b.r(11, 3, 3, 1, 'fff9e9');
    b.r(0, 10, 7, 2, 'a2bdcf');
    b.r(7, 12, 9, 2, 'a2bdcf');
    b.r(1, 10, 4, 1, 'dbe9e7');
    b.r(9, 12, 5, 1, 'dbe9e7');
    b.r(0, 15, 16, 1, '7895af');
  } else if (id === 'wood') {
    b.r(0, 0, 16, 16, 'a16a46');
    b.r(0, 0, 16, 1, 'e5b57c');
    b.r(0, 1, 2, 14, 'cc945e');
    b.r(14, 1, 2, 15, '65423d');
    b.r(3, 1, 1, 6, '704a3d');
    b.r(4, 7, 1, 8, '704a3d');
    b.r(5, 2, 1, 5, 'cc945e');
    b.r(11, 1, 1, 5, 'cc945e');
    b.r(12, 8, 1, 7, '704a3d');
    // A knot and its bent grain distinguish timber from gravel and soil.
    b.r(7, 6, 4, 7, '704a3d');
    b.r(6, 8, 6, 3, '704a3d');
    b.r(8, 7, 2, 5, 'cc945e');
    b.r(7, 9, 4, 1, 'cc945e');
    b.r(8, 9, 2, 2, '49363a');
    b.r(0, 15, 16, 1, '49363a');
  }
}

// Fixed tile palettes keep player-placed materials recognizable in every biome.
export function materialTile(id) {
  if (!materials.has(id)) return null;
  if (!cache.has(id)) {
    const image = surface(CELL, CELL, b => paint(b, id));
    image.freezeLayer();
    cache.set(id, image);
  }
  return cache.get(id);
}
