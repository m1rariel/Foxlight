import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { CELL } from '../game/grid.js';
import { materialTile } from '../game/material-art.js';

const ids=['obsidian','amberBlock','astralGlass','healingResin'];
const luminance=color=>(color&255)*.2126+(color>>>8&255)*.7152+(color>>>16&255)*.0722;

test('four reaction materials provide distinct full-cell pixel surfaces and cached static art',()=>{
  const images=new Set();
  for(const id of [...ids,'sand','gravel','ice','snow','wood']) {
    const b=materialTile(id);
    assert.deepEqual([b.w,b.h,b.data.length],[CELL,CELL,CELL*CELL]);
    assert.ok(b.data.every(color=>color>>>24===255),id);
    const colors=new Set(b.data);
    assert.ok(colors.size>=4&&colors.size<=10,`${id}: ${colors.size} colors`);
    assert.equal(materialTile(id),b);
    images.add([...b.data].join(','));
    const top=[...b.data.slice(0,CELL)].reduce((sum,color)=>sum+luminance(color),0);
    const bottom=[...b.data.slice(-CELL)].reduce((sum,color)=>sum+luminance(color),0);
    assert.ok(top>bottom,id);
  }
  assert.equal(images.size,9,'new patterns remain distinct from the five existing materials');
});

test('obsidian facets, amber inclusions, astral stars and resin droplets have identifiable pixel details',()=>{
  const at=(id,x,y)=>materialTile(id).data[y*CELL+x];
  assert.equal(at('obsidian',5,2),c('8d8198'));
  assert.equal(at('obsidian',14,8),c('1b2130'));
  assert.equal(at('amberBlock',4,4),c('fff0ba'));
  assert.equal(at('amberBlock',9,11),c('743f37'));
  assert.equal(at('astralGlass',5,4),c('edf6e4'));
  assert.equal(at('astralGlass',10,11),c('edf6e4'));
  assert.equal(at('astralGlass',15,8),c('413b66'));
  assert.equal(at('healingResin',5,5),c('f4df9a'));
  assert.equal(at('healingResin',10,10),c('d6ba6d'));
  assert.equal(at('healingResin',13,12),c('3f6255'));
});

test('reaction tiles retain their pixels under clipping, camera offsets and repeated painting',()=>{
  for(const id of ids) {
    const tile=materialTile(id),before=tile.data.slice();
    for(const [x,y,offset] of [[5,4,0],[-7,3,-5],[20,20,0],[0,35,-32]]) {
      const b=new Screen(24,24);b.offsetY=offset;b.blit(tile,x,y);
      for(let py=0;py<24;py++)for(let px=0;px<24;px++) {
        const dx=px-x,dy=py-y-offset;
        assert.equal(b.data[py*24+px],dx>=0&&dx<16&&dy>=0&&dy<16?tile.data[dy*16+dx]:0);
      }
    }
    assert.deepEqual(tile.data,before);
  }
});

test('reaction materials upload once per ID and unknown material IDs stay unsupported',async()=>{
  const previous=globalThis.nativeUpload,uploads=[];
  globalThis.nativeUpload=(data,w,h)=>{uploads.push({data,w,h});return uploads.length-1;};
  try {
    const fresh=await import('../game/material-art.js?reaction-native-test');
    assert.equal(uploads.length,0);
    for(const [index,id] of ids.entries()) {
      const tile=fresh.materialTile(id);
      assert.equal(tile.plane,index);
      assert.equal(uploads[index].data,tile.data);
      assert.deepEqual([uploads[index].w,uploads[index].h],[16,16]);
      assert.equal(fresh.materialTile(id),tile);
      assert.equal(uploads.length,index+1);
    }
    for(const id of [undefined,null,'fire','lava','amber','Obsidian','toString',{}])
      assert.equal(fresh.materialTile(id),null);
    assert.equal(uploads.length,4);
  } finally {
    if(previous===undefined)delete globalThis.nativeUpload;
    else globalThis.nativeUpload=previous;
  }
});
