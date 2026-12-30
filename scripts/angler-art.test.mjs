import test from 'node:test';
import assert from 'node:assert/strict';
import { c, surface } from '../game/art.js';
import { packItem } from '../game/item-art.js';
import { recipeSilhouette } from '../game/discovery-art.js';
import { anglerItems } from '../game/angler-table.js';
import { anglerIcon, anglerIcons, anglerPalettes } from '../game/angler-art.js';

const items=Object.keys(anglerItems).sort();

test('all eight fisheries have four icons, without claiming unrelated items', () => {
  assert.equal(items.length,32);
  assert.deepEqual(Object.keys(anglerIcons).sort(),items);
  assert.deepEqual(Object.keys(anglerPalettes).sort(),items);
  for (const id of [null,undefined,'toString','__proto__','fish','shoal-','plate-ocean',[items[0]]]) {
    assert.equal(anglerIcon({},0,0,id),false);
  }
});

test('each 14px fishing sprite has a closed ink edge, colour depth and highlights', () => {
  for (const id of items) {
    const rows=anglerIcons[id], colors=anglerPalettes[id];
    assert.equal(rows.length,14,id);
    const image=surface(26,24,b=>assert.equal(anglerIcon(b,13.75,12.5,id),true));
    const tones=new Set();
    let fill=0, highlights=0;
    for (const row of rows) assert.equal(row.length,14,id);
    for (const [i,pixel] of image.data.entries()) {
      const x=i%image.w-6, y=Math.floor(i/image.w)-5;
      const mark=rows[y]?.[x] ?? '.';
      if (mark==='.') {
        assert.equal(pixel,0,id+' outside sprite');
        continue;
      }
      assert.match(colors[mark],/^[0-9a-f]{6}$/,id+' missing colour for '+mark);
      assert.equal(pixel,c(colors[mark]),id);
      if (mark==='#') continue;
      for (const offset of [-1,1,-image.w,image.w]) assert.ok(image.data[i+offset],id+' open edge');
      tones.add(pixel);
      fill++;
      const light=.21*(pixel&255)+.72*((pixel>>>8)&255)+.07*((pixel>>>16)&255);
      if (light>185) highlights++;
    }
    assert.ok(fill>=35 && tones.size>=4 && highlights>=4,id);
  }
});

test('fishing silhouettes stay distinct even with all colours hidden', () => {
  const seen=new Map();
  for (const id of items) {
    const mask=anglerIcons[id].join('').replace(/[^.]/g,'#');
    for (const [other,previous] of seen) {
      let difference=0;
      for (let i=0;i<mask.length;i++) if (mask[i]!==previous[i]) difference++;
      assert.ok(difference>=12,id+' too close to '+other);
    }
    seen.set(id,mask);
  }
});

test('inventory, hidden 2x recipes and 3x portraits use the same fishing artwork', () => {
  for (const id of items) {
    const src=surface(20,20,b=>anglerIcon(b,10,10,id));
    const inventory=surface(20,20,b=>packItem(b,10,10,id));
    assert.deepEqual(inventory.data,src.data,id);
    const shadow=surface(40,40,b=>recipeSilhouette(b,20,20,id));
    const portrait=surface(60,60,b=>b.stamp(9,9,anglerIcons[id],anglerPalettes[id],false,3));
    for (const [scale,dst] of [[2,shadow],[3,portrait]]) {
      for (const [i,pixel] of dst.data.entries()) {
        const x=Math.floor(i%dst.w/scale), y=Math.floor(i/dst.w/scale);
        const original=src.data[y*src.w+x];
        assert.equal(pixel,scale===2 && original ? c('493b50') : original,id);
      }
    }
  }
});
