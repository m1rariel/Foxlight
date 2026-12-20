import { CELL } from './grid.js';

export const names = {
  valley: 'Лисья долина', mushroom: 'Грибной лес', desert: 'Пустыня', sandstone: 'Песчаные пещеры',
  frost: 'Морозные вершины', jungle: 'Джунгли', crystal: 'Кристальные пещеры',
  depths: 'Огненные глубины', sky: 'Небесные острова',
};

export const SKY_TOP = -40 * CELL;
// Visual subregion only. Keep the saved geology and resource rules intact.
export function landscapeAt(g, x, y) {
  const biome = g.map.biomeAt(x, y);
  if (biome !== 'crystal' || !(g.mapSpec?.generatorVersion >= 4) || y >= 74 * CELL ||
      g.map.biomeAt(x, 0) !== 'desert') return biome;
  const edge = 70 + 3 * Math.sin(Math.floor(x / CELL) / 13 + g.mapSpec.seed);
  return y < Math.round(edge) * CELL ? 'sandstone' : biome;
}

export function regions(seed, westBank, eastBank) {
  const desert = eastBank + (108 + seed % 64) * CELL;
  const frost = westBank - (100 + (seed * 17 % 80)) * CELL;
  const deep = (82 + seed % 19) * CELL;
  function biomeAt(x, y) {
    if (y < 0) return 'sky';
    if (y >= deep) return 'depths';
    if (x < frost && y < 54 * CELL) return 'frost';
    if (y >= 26 * CELL) return 'crystal';
    if (x < westBank) return 'mushroom';
    if (x < eastBank) return 'valley';
    return x < desert ? 'jungle' : 'desert';
  }

  // One floating outcrop per sector, with a buried star in its stone backing.
  function island(x, y, layer) {
    const col = Math.floor(x / CELL), row = Math.floor(y / CELL);
    const sector = Math.floor((col + 24) / 80);
    const hash = Math.imul(seed ^ sector, 0x9e3779b9) >>> 0;
    const dx = col - (sector * 80 + 25 + hash % 15);
    const dy = row + 13 + (hash >>> 8) % 12;
    const radius = 9 + (hash >>> 16) % 6;
    if (layer === 'secret') return dx === 0 && dy === 3;
    if (dy < 0 || Math.abs(dx) > radius || dy > 1 + Math.floor(6 * (1 - Math.abs(dx) / radius))) return null;
    if (layer === 'back') return 'stone';
    return dy < 2 ? 'dirt' : 'stone';
  }
  return { biomeAt, island, secretAt: (x, y) => island(x, y, 'secret') };
}
