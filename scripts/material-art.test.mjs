import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { CELL } from '../game/grid.js';
import { materialTile } from '../game/material-art.js';

const ids = ['sand','gravel','ice','snow','wood'];
const luminance = color => (color & 255) * .2126 + (color >>> 8 & 255) * .7152 + (color >>> 16 & 255) * .0722;

test('five material faces are distinct, fully filled 16px tiles with compact opaque palettes', () => {
  const images = new Set();
  for (const id of ids) {
    const tile = materialTile(id);
    assert.equal(tile.w,CELL);
    assert.equal(tile.h,CELL);
    assert.equal(tile.data.length,CELL*CELL);
    assert.ok(tile.data.every(color=>color>>>24===255),id);
    const palette = new Set(tile.data);
    assert.ok(palette.size>=4 && palette.size<=9,`${id}: ${palette.size} colors`);
    images.add([...tile.data].join(','));
    const top=[...tile.data.slice(0,CELL)].reduce((sum,color)=>sum+luminance(color),0);
    const bottom=[...tile.data.slice(-CELL)].reduce((sum,color)=>sum+luminance(color),0);
    assert.ok(top>bottom,`${id}: highlights sit above the lower shadow`);
    assert.equal(materialTile(id),tile,'repeated calls reuse the immutable scenery surface');
  }
  assert.equal(images.size,ids.length);
});

test('sand grain clusters, angular gravel, ice fissure, snow cap and timber knot remain readable pixel features', () => {
  const at=(id,x,y)=>materialTile(id).data[y*CELL+x];
  assert.equal(at('sand',3,4),c('efd7a7'));
  assert.equal(at('sand',4,5),c('a57853'));
  assert.equal(at('gravel',2,1),c('a5a6af'));
  assert.equal(at('gravel',1,4),c('2e3041'));
  assert.equal(at('ice',9,7),c('3e6f93'));
  assert.equal(at('ice',10,7),c('d6f2ed'));
  assert.equal(at('snow',2,7),c('edf5ec'));
  assert.equal(at('snow',8,7),c('c3d9e0'));
  assert.equal(at('wood',8,9),c('49363a'));
  assert.equal(at('wood',7,9),c('cc945e'));
});

test('unknown IDs have no fallback material or animation side effects', () => {
  for(const id of [undefined,null,'','dirt','stone','fire','Sand','toString',{},1]) assert.equal(materialTile(id),null);
});

test('blitting respects both camera axes and clipping without changing cached tiles', () => {
  for(const id of ids) {
    const tile=materialTile(id), before=tile.data.slice();
    for(const [x,y,offset] of [[3,4,0],[-5,8,-11],[18,18,0],[0,35,-32]]) {
      const b=new Screen(24,24);
      b.offsetY=offset;
      b.blit(tile,x,y);
      for(let py=0;py<b.h;py++)for(let px=0;px<b.w;px++) {
        const dx=px-x,dy=py-y-offset;
        assert.equal(b.data[py*b.w+px],dx>=0&&dx<CELL&&dy>=0&&dy<CELL?tile.data[dy*CELL+dx]:0,`${id}/${x},${y}/${px},${py}`);
      }
    }
    assert.deepEqual(tile.data,before);
  }
});

test('each material uploads its static layer once and keeps the returned native handle', async () => {
  const previous=globalThis.nativeUpload, uploads=[];
  globalThis.nativeUpload=(data,w,h)=>{
    uploads.push({data,w,h});
    return uploads.length-1;
  };
  try {
    const fresh=await import('../game/material-art.js?native-layer-test');
    assert.equal(uploads.length,0,'the module is lazy');
    for(const [index,id] of ids.entries()) {
      const tile=fresh.materialTile(id);
      assert.equal(tile.plane,index);
      assert.equal(uploads.length,index+1);
      assert.deepEqual([uploads[index].w,uploads[index].h],[CELL,CELL]);
      assert.equal(uploads[index].data,tile.data);
      assert.equal(fresh.materialTile(id),tile);
      assert.equal(uploads.length,index+1,'cache avoids another native allocation');
    }
    assert.equal(fresh.materialTile('fire'),null);
    assert.equal(uploads.length,5);
  } finally {
    if(previous===undefined)delete globalThis.nativeUpload;
    else globalThis.nativeUpload=previous;
  }
});
