import test from 'node:test';
import assert from 'node:assert/strict';
import { surface, c } from '../game/art.js';
import { packItem } from '../game/item-art.js';
import { recipeSilhouette } from '../game/discovery-art.js';
import { series } from '../game/series.js';
import { seriesIcons, seriesPalettes } from '../game/series-art.js';
import { metalColors } from '../game/workshop-art.js';

test('series art covers the 81 new recipes and leaves the four existing icons alone', () => {
  const ids = [];
  for (let n = 39; n <= 123; n++) {
    if (![109, 111, 120, 123].includes(n)) ids.push('gearR' + String(n).padStart(3, '0'));
  }
  for (const table of [series, seriesIcons, seriesPalettes]) {
    assert.deepEqual(Object.keys(table).sort(), ids);
  }
});

test('jewelry keeps its position within each five-recipe group across legacy gaps', () => {
  for (const [kind, first, tiers] of [
    ['ring', 109, [1, 3, 4]],
    ['amulet', 114, [0, 1, 2, 3, 4]],
    ['accessory', 119, [0, 2, 3]],
  ]) {
    for (const tier of tiers) {
      const item = 'gearR' + (first + tier);
      assert.equal(series[item].kind, kind, item);
      assert.equal(series[item].tier, tier, item);
      const metal = ['copper', 'lens', 'bronze', 'steel', 'cobalt'][tier];
      assert.equal(series[item].metal, metal, item);
      assert.equal(seriesPalettes[item].M, metal === 'lens' ? '46c6e8' : metalColors[metal].M, item);
    }
  }
});

test('each series stamp matches the inventory and its centred double-size shadow', () => {
  const seen = new Set();
  for (const [item, rows] of Object.entries(seriesIcons)) {
    const palette = seriesPalettes[item];
    const w = rows[0].length, h = rows.length;
    assert.ok(w <= 14 && h <= 14 && !(w % 2 || h % 2), item);
    for (const row of rows) {
      assert.equal(row.length, w, item);
      for (const symbol of row) {
        if (symbol !== '.') assert.match(palette[symbol], /^[a-f0-9]{6}$/, item + ' / ' + symbol);
      }
    }
    const stamp = surface(16, 16, b => b.stamp(8 - w/2, 8 - h/2, rows, palette));
    const icon = surface(16, 16, b => packItem(b, 8, 8, item));
    assert.deepEqual(icon.data, stamp.data, item);
    assert.ok(new Set(icon.data.filter(Boolean)).size >= 3, item);
    assert.ok(!seen.has(icon.data.join()), item);
    seen.add(icon.data.join());
    const shadow = surface(32, 32, b => recipeSilhouette(b, 16, 16, item));
    for (const [i, pixel] of shadow.data.entries()) {
      const source = icon.data[Math.floor(i/64)*16 + Math.floor(i%32/2)];
      if (source) assert.equal(source >>> 24, 255, item);
      assert.equal(pixel, source ? c('493b50') : 0, item);
    }
  }
});

test('six armour silhouettes each carry five distinct inlays and metal ramps', () => {
  const silhouettes = new Set();
  for (const kind of ['head','body','gloves','legs','feet','cloak']) {
    const pieces = Object.values(series).filter(piece => piece.kind === kind);
    assert.equal(pieces.length, 5, kind);
    const patterns = pieces.map(({ item, metal }) => {
      const pattern = seriesIcons[item].join('\n');
      for (const tone of 'LMD') {
        assert.ok(pattern.includes(tone), item);
        assert.equal(seriesPalettes[item][tone], metalColors[metal][tone], item);
      }
      return pattern;
    });
    assert.equal(new Set(patterns).size, 5, kind);
    const masks = new Set(patterns.map(pattern => pattern.replace(/[^.\n]/g, '#')));
    assert.equal(masks.size, 1, kind);
    silhouettes.add([...masks][0]);
  }
  assert.equal(silhouettes.size, 6);
});
