import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, surface, c } from '../game/art.js';
import { materials } from '../game/stock.js';
import { gearItems } from '../game/gear.js';
import { RECIPES } from '../game/craft.js';
import { packItem } from '../game/item-art.js';
import { recipeSilhouette } from '../game/discovery-art.js';
import { hud } from '../game/ui.js';
import { text } from '../game/type.js';
import { MAX_STACK } from '../game/backpack.js';
import { createGame } from '../game/world.js';

const items = new Set([...materials, ...Object.keys(gearItems), 'seeds']);
const icon = item => surface(32,32,b=>packItem(b,16,16,item));

test('every stock item, starting tool and accessory has a distinct, opaque inventory sprite', () => {
  const seen = new Map();
  for (const item of items) {
    const b = icon(item);
    const colors = new Set();
    for (const [i,p] of b.data.entries()) {
      if (!p) continue;
      colors.add(p);
      const x = i%32 - 16, y = Math.floor(i/32) - 16;
      assert.equal(p>>>24,255,item);
      assert.ok(x>=-7 && x<=6 && y>=-7 && y<=6, item+' exceeds 14px at '+[x,y]);
    }
    assert.ok(colors.size>=3, item+' missing or flat');
    const key=b.data.join();
    assert.ok(!seen.has(key), item+' duplicates '+seen.get(key));
    seen.set(key,item);
  }
});

test('every painted symbol has a palette entry and missing IDs draw nothing', () => {
  for (const item of items) {
    const checkColor = color => assert.match(color, /^[0-9a-f]{6}$/i, item);
    packItem({p(x,y,color) { checkColor(color); }, r(x,y,w,h,color) { checkColor(color); }, stamp(x,y,rows,colors) {
      for (const row of rows) {
        assert.equal(row.length,rows[0].length,item);
        for (const symbol of row) {
          if (symbol!=='.') assert.ok(Object.hasOwn(colors,symbol),item+' / '+symbol);
        }
      }
    }},0,0,item);
  }
  for (const item of [undefined,'toString','__proto__','unknown']) {
    assert.ok(!icon(item).data.some(Boolean));
    assert.ok(!surface(40,40,b=>recipeSilhouette(b,20,20,item)).data.some(Boolean));
  }
});

test('locked recipe previews follow the exact icon outline at 2x without revealing any colour', () => {
  for (const item of new Set(RECIPES.map(r=>r.output.item))) {
    assert.ok(items.has(item),item);
    const b=icon(item);
    const shadow=surface(64,64,canvas=>recipeSilhouette(canvas,32,32,item));
    assert.ok(shadow.data.some(Boolean),item);
    for (const [i,p] of shadow.data.entries()) {
      const src=b.data[Math.floor(i/128)*32+Math.floor(i%64/2)];
      assert.equal(p,src?c('493b50'):0,item+' silhouette at '+i);
    }
  }
});

test('the backpack draws the same item on its shortcut and preserves the three-digit stack count', () => {
  const g=createGame(), app={mode:'pack',px:-1,py:-1};
  const b=new Screen();
  g.pack.quick.fill(null);
  g.pack.quick[0]={slot:0};
  const digits=surface(25,22,s=>text(s,MAX_STACK,23,13,'fff1c8',1));
  for (const item of ['waterBucket','pipe','paint','torch','plank','ore','arrow','chest']) {
    g.pack.cells[0]={item,count:MAX_STACK};
    b.data.fill(0);
    hud(b,g,0,app);
    const cell=app.hits.find(h=>h.id==='cell:0');
    const belt=app.hits.find(h=>h.id==='slot0');
    // The rarity stripe must remain legible as well as the digits.
    for(let j=0;j<6;j++)assert.equal(b.data[(cell.y+14+j)*b.w+cell.x+2],c('ffffff'));
    for(const [i,p] of digits.data.entries()) if(p) {
      assert.equal(b.data[(cell.y+Math.floor(i/25))*b.w+cell.x+i%25],p,item+' count');
    }
    const art=icon(item);
    assert.ok(art.data.some(Boolean),item);
    for(const [i,p] of art.data.entries()) if(p) {
      const x=belt.x+14+i%32-16, y=belt.y+12+Math.floor(i/32)-16;
      assert.equal(b.data[y*b.w+x],p,item+' quick slot');
    }
  }
});
