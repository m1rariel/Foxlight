import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { drawArtisan } from '../game/resident-portraits.js';
import { scarfColors } from '../game/tailor.js';

for(const role of ['tailor','architect','merchant']) {
  test('#567 · '+role+' keeps grounded feet and working tools throughout the idle cycle',()=>{
    const b=new Screen(64,60), feet=new Set(),gestures=new Set();
    const details={
      tailor:Object.values(scarfColors).map(s=>s.palette[0]),
      architect:['c8fbff','388dc2'],
      merchant:['53c5a1','c88749'],
    };
    b.offsetY=-12;
    for(let i=0;i<120;i++) {
      b.data.fill(0);
      drawArtisan(b,role,32,60,i/30);
      const height=48-Math.floor(b.data.findIndex(Boolean)/b.w);
      assert.ok(height===40 || height===41);
      // Only the ground shadow extends below the soles.
      assert.ok(b.data.slice(48*b.w+22,48*b.w+42).every(p=>!p || p===c('513647')));
      assert.ok(!b.data.slice(49*b.w+22,49*b.w+42).some(Boolean));
      for(const color of details[role])assert.ok(b.data.includes(c(color)),color);
      feet.add(b.data.slice(47*b.w+22,47*b.w+42).join(','));
      gestures.add(b.data.slice(32*b.w,44*b.w).join(','));
    }
    assert.equal(feet.size,1);
    assert.ok(gestures.size>=5);
  });
}
