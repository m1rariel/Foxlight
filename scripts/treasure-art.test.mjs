import test from 'node:test';
import assert from 'node:assert/strict';
import { c, surface } from '../game/art.js';
import { packItem } from '../game/item-art.js';
import { recipeSilhouette } from '../game/discovery-art.js';
import { treasureRows } from '../game/treasure-table.js';
import { drawTreasure, treasureIcon, treasureIcons, treasurePalettes } from '../game/treasure-art.js';

const items=treasureRows.flatMap(({item,part})=>[item,part]).sort();

function uniqueShape(seen, label, image) {
  const shape=image.data.map(value=>value?1:0).join('');
  assert.ok(!seen.has(shape),label+' duplicates '+seen.get(shape));
  seen.set(shape,label);
}

test('#573 · all 25 finds and 25 fragments stay inside a 14 px stamp with a continuous ink edge',()=>{
  assert.equal(items.length,50);
  assert.deepEqual(Object.keys(treasureIcons).sort(),items);
  assert.deepEqual(Object.keys(treasurePalettes).sort(),items);
  const seen=new Map();
  for(const item of items) {
    const rows=treasureIcons[item], palette=treasurePalettes[item];
    assert.equal(rows.length,14,item);
    let count=0;
    const tones=new Set();
    for(const [y,row] of rows.entries()) {
      assert.equal(row.length,14,item);
      for(let x=0;x<row.length;x++) {
        const symbol=row[x];
        if(symbol==='.') continue;
        assert.match(palette[symbol],/^[0-9a-f]{6}$/,item);
        if(symbol==='#') continue;
        for(const neighbour of [row[x-1],row[x+1],rows[y-1]?.[x],rows[y+1]?.[x]]) {
          assert.ok(neighbour && neighbour!=='.',item+' outline at '+[x,y]);
        }
        tones.add(palette[symbol]);
        count++;
      }
    }
    assert.ok(count>=30 && tones.size>=4,item);
    const icon=surface(16,16,b=>assert.equal(treasureIcon(b,8,8,item),true));
    assert.deepEqual(icon.data,surface(16,16,b=>b.stamp(1,1,rows,palette)).data,item);
    uniqueShape(seen,item,icon);
  }
});

test('#573 · backpack art and doubled hidden recipe previews use the matching treasure stamps',()=>{
  for(const item of items) {
    const icon=surface(16,16,b=>treasureIcon(b,8,8,item));
    assert.deepEqual(surface(16,16,b=>packItem(b,8,8,item)).data,icon.data,item);
    const preview=surface(32,32,b=>recipeSilhouette(b,16,16,item));
    for(const [i,pixel] of preview.data.entries()) {
      const source=icon.data[Math.floor(i/64)*16+Math.floor(i%32/2)];
      assert.equal(pixel,source?c('493b50'):0,item);
    }
  }
});

test('#573 · every cache has a distinct lid, a visibly empty well after opening and fixed feet',()=>{
  const seen=new Map();
  for(const {id} of treasureRows) {
    const render=opened=>surface(40,40,b=>drawTreasure(b,20,34,id,opened));
    const closed=render(false), open=render(true);
    for(const [state,image] of [['closed',closed],['open',open]]) {
      const label=id+' '+state;
      const pixels=Array.from(image.data.keys()).filter(i=>image.data[i]);
      const xs=pixels.map(i=>i%40), ys=pixels.map(i=>Math.floor(i/40));
      assert.equal(Math.max(...ys),33,label);
      assert.ok(Math.min(...ys)>=5 && Math.min(...ys)<=12,label);
      assert.equal(Math.min(...xs),6,label);
      assert.equal(Math.max(...xs),34,label);
      assert.ok(new Set(image.data).size>=8,label);
      uniqueShape(seen,label,image);
    }
    assert.deepEqual(open.data.slice(29*40),closed.data.slice(29*40),id);
    assert.ok(open.data.findIndex(Boolean)<closed.data.findIndex(Boolean),id);
    const well=open.data.slice(18*40+12,18*40+29);
    assert.ok(well.every(pixel=>pixel===c('241d31')),id);
    assert.deepEqual(render(false).data,closed.data,id);
    if(Number(id)) {
      const room=surface(40,40,b=>drawTreasure(b,20,34,Number(id),false));
      assert.deepEqual(room.data,closed.data,id);
    }
  }
});

test('#573 · unrelated items and unknown sources leave the destination untouched',()=>{
  const b=surface(40,40);
  b.data.fill(c('788399'));
  const before=b.data.slice();
  for(const id of ['chest','find-','shard-unknown','toString','__proto__',undefined]) {
    assert.equal(treasureIcon(b,20,20,id),false);
    drawTreasure(b,20,34,id,false);
  }
  assert.deepEqual(b.data,before);
});
