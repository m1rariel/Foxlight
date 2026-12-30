import test from 'node:test';
import assert from 'node:assert/strict';
import { c, surface } from '../game/art.js';
import { huntIcons, huntPalettes } from '../game/hunt-art.js';
import { huntGear } from '../game/hunt-gear.js';
import { huntMaterials } from '../game/hunt-loot.js';
import { packItem } from '../game/item-art.js';
import { recipeSilhouette } from '../game/discovery-art.js';

const items = [...Object.keys(huntGear), ...Object.keys(huntMaterials)].sort();

test('#568 · every hunting trophy, craft and material has its own outlined 14 px stamp', () => {
  assert.deepEqual(Object.keys(huntIcons).sort(),items);
  assert.deepEqual(Object.keys(huntPalettes).sort(),items);
  for (const id of items) {
    const rows = huntIcons[id], palette = huntPalettes[id];
    assert.equal(rows.length,14,id);
    let painted = 0;
    for (const [y,row] of rows.entries()) {
      assert.equal(row.length,14,id);
      for (let x=0; x<row.length; x++) {
        const symbol = row[x];
        if (symbol === '.') continue;
        assert.match(palette[symbol],/^[0-9a-f]{6}$/,id);
        if (symbol === '#') continue;
        painted++;
        for (const neighbour of [row[x-1],row[x+1],rows[y-1]?.[x],rows[y+1]?.[x]]) {
          assert.ok(neighbour && neighbour !== '.',id+' contour at '+[x,y]);
        }
      }
    }
    assert.ok(painted >= 30,id);
    const icon = surface(20,20,b=>packItem(b,10,10,id));
    const stamp = surface(20,20,b=>b.stamp(3,3,rows,palette));
    assert.deepEqual(icon.data,stamp.data,id);
  }
});

test('#568 · hunting items stay distinguishable even with the colours hidden', () => {
  const outlines = new Map();
  for (const id of items) {
    const icon = surface(16,16,b=>packItem(b,8,8,id));
    const preview = surface(32,32,b=>recipeSilhouette(b,16,16,id));
    for (const [i,pixel] of preview.data.entries()) {
      const source = icon.data[Math.floor(i/64)*16 + Math.floor(i%32/2)];
      assert.equal(pixel,source ? c('493b50') : 0,id);
    }
    const mask = preview.data.join();
    assert.ok(!outlines.has(mask),id+' duplicates '+outlines.get(mask));
    outlines.set(mask,id);
  }
});
