import test from 'node:test';
import assert from 'node:assert/strict';
import { c, surface } from '../game/art.js';
import { regalia } from '../game/regalia.js';
import { regaliaRows } from '../game/regalia-table.js';
import { heldRegalia, regaliaIcons, regaliaPalettes } from '../game/regalia-art.js';
import { recipeSilhouette } from '../game/discovery-art.js';
import { packItem } from '../game/item-art.js';
import { reachBonus } from '../game/sword.js';

const items=regaliaRows.flatMap(({weapon,armor,part})=>[weapon,armor,part]).sort();

test('#570 · all 48 pack icons have an ink contour and distinct recipe silhouettes',()=>{
  assert.equal(items.length,48);
  assert.deepEqual(Object.keys(regaliaIcons).sort(),items);
  assert.deepEqual(Object.keys(regaliaPalettes).sort(),items);
  const silhouettes=new Set();
  for(const id of items) {
    const rows=regaliaIcons[id],colors=regaliaPalettes[id];
    assert.equal(rows.length,14,id);
    let painted=0;
    const tones=new Set();
    for(const [y,row] of rows.entries()) {
      assert.equal(row.length,14,id);
      for(let x=0;x<row.length;x++) {
        const symbol=row[x];
        if(symbol==='.') continue;
        assert.match(colors[symbol],/^[0-9a-f]{6}$/,id);
        if(symbol==='#') continue;
        painted++;
        tones.add(colors[symbol]);
        for(const neighbour of [row[x-1],row[x+1],rows[y-1]?.[x],rows[y+1]?.[x]]) {
          assert.ok(neighbour && neighbour!=='.',id+' outline at '+[x,y]);
        }
      }
    }
    assert.ok(painted>=30 && tones.size>=4,id);
    const icon=surface(16,16,b=>packItem(b,8,8,id));
    const stamp=surface(16,16,b=>b.stamp(1,1,rows,colors));
    assert.deepEqual(icon.data,stamp.data,id);
    const shadow=surface(32,32,b=>recipeSilhouette(b,16,16,id));
    for(const [i,pixel] of shadow.data.entries()) {
      const source=icon.data[Math.floor(i/64)*16+Math.floor(i%32/2)];
      assert.equal(pixel,source?c('493b50'):0,id);
    }
    const mask=shadow.data.join();
    assert.ok(!silhouettes.has(mask),id);
    silhouettes.add(mask);
  }
});

// Flood the ink and fill from the hand, allowing diagonal pixel contacts.
// A stride wider than the longest weapon keeps opposite edges separate.
const steps=[1,-1,128,-128,127,-127,129,-129];
function connected(pixels) {
  if(!pixels.delete(0)) return false;
  const stack=[0];
  while(stack.length) {
    const p=stack.pop();
    for(const step of steps) if(pixels.delete(p+step)) stack.push(p+step);
  }
  return !pixels.size;
}

test('#570 · all 16 weapons keep the grip, reach and individual profile through a full turn',()=>{
  const masks=new Set();
  for(const {weapon:id} of regaliaRows) {
    const reach=29+reachBonus(regalia[id]);
    const colors=new Set(Object.values(regaliaPalettes[id]));
    for(let degree=0;degree<360;degree++) {
      const angle=degree*Math.PI/180,dx=Math.cos(angle),dy=Math.sin(angle);
      const label=id+' at '+degree;
      const pixels=new Set(),profile=[];
      let tip=0;
      const b={p(x,y,color) {
        const u=x-50,v=y-52,along=u*dx+v*dy,across=v*dx-u*dy;
        assert.ok(Number.isInteger(u) && Number.isInteger(v) && colors.has(color),label);
        assert.ok(along>=-8 && Math.abs(across)<=8,label);
        tip=Math.max(tip,along);
        pixels.add(128*v+u);
        if(degree===0 && along>3) profile.push(128*v+u);
      }};
      assert.equal(heldRegalia(b,50,52,angle,id),true,label);
      assert.ok(Math.abs(tip-reach)<=1,label);
      if(degree===0) {
        const mask=profile.join();
        assert.ok(!masks.has(mask),id);
        masks.add(mask);
      }
      assert.ok(connected(pixels),label);
    }
  }
  assert.equal(masks.size,16);
});

test('#570 · armour, parts and ordinary equipment leave weapon rendering to the hero',()=>{
  const b={p(){assert.fail('unexpected weapon pixel')}};
  for(const id of [...items.filter(id=>!id.endsWith('-weapon')),'gearR039','constructor',undefined]) {
    assert.equal(heldRegalia(b,0,0,0,id),false,id);
  }
});
