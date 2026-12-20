import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { drawBiomes } from '../game/biome-surface.js';
import { createGame, snapshot } from '../game/world.js';

function scene(g, left, width) {
  const b = new Screen(width, 360);
  b.blit = function(sprite, sx, sy) {
    // Check each sprite separately so overlapping neighbours cannot hide gaps.
    const biome = g.map.biomeAt(left+sx+sprite.w/2,0);
    const plant = sprite.w===48;
    const trunk = biome==='jungle' && sprite.data.includes(c('221d36'));
    const temple = biome==='jungle' && sprite.data.includes(c('526e67'));
    const inset = plant ? 0 : trunk ? 16 : temple ? 42 : sprite.w===104 ? 14 : biome==='jungle' ? 92 : 120;
    const base = sy + (plant ? 46 : sprite.w===104 ? 206 : 244);
    const center = left+sx+sprite.w/2;
    for (let dx=-inset;dx<=inset;dx++) {
      // Separate cacti, ruins and pyramids have different footprints.
      // Check every painted column near the base, ignoring transparent padding.
      if (biome==='desert') {
        let bottom = sprite.h-1;
        while (bottom>=240 && !sprite.data[bottom*sprite.w+sprite.w/2+dx]) bottom--;
        if (bottom<240) continue;
        assert.ok(sy+bottom+1 >= g.map.ground(center+dx), JSON.stringify({center,dx,bottom,sy,ground:g.map.ground(center+dx)}));
        continue;
      }
      assert.ok(base >= g.map.ground(center+dx), 'Floating base at '+center);
    }
    Screen.prototype.blit.call(this,sprite,sx,sy);
  };
  drawBiomes(b,g,left);
  return b;
}

test('Surface scenery stays rooted on steps and translates intact across reloads', () => {
  for (const size of ['small','medium','large']) for (const seed of [0,147,876,999999]) {
    const g = createGame(undefined,'fox',{seed,size,generatorVersion:6});
    const copy = createGame(snapshot(g));
    for (const x of [-1456,-656,2464,5552]) {
      const wide = scene(g,x-320,640), crop = scene(copy,x-213,400);
      for (let y=0;y<crop.h;y++) {
        const i = y*wide.w+107;
        assert.deepEqual(crop.data.subarray(y*crop.w,(y+1)*crop.w),wide.data.subarray(i,i+crop.w));
      }
      // Also check the rendered pixels reach the foreground.
      let rooted=0;
      for (let u=0;u<wide.w;u++) {
        const ground=g.map.ground(x-320+u);
        if (wide.data[(ground-1)*wide.w+u]) rooted++;
      }
      assert.ok(rooted>0, JSON.stringify({size,seed,x}));
    }
  }
});

test('Desert silhouettes leave open sand and retain ruins across the entire biome', () => {
  for (const size of ['small','medium','large']) for (const seed of [0,147,876,999999]) {
    const g = createGame(undefined,'fox',{seed,size,generatorVersion:6});
    let start = 1664;
    while (start<g.map.east && g.map.biomeAt(start,0)!=='desert') start+=16;
    const width = g.map.east-start;
    function locations(world) {
      const pyramids=[], ruins=[];
      const b = {w:width,h:360,offsetY:0,blit(sprite,x,y) {
        const center = x+sprite.w/2;
        if (center<0 || center>=width) return;
        if (sprite.data.includes(c('af7a87'))) pyramids.push(center);
        if (sprite.data.includes(c('b78072'))) ruins.push(center);
      }};
      drawBiomes(b,world,start);
      return {pyramids,ruins};
    }
    const result = locations(g);
    assert.deepEqual(locations(createGame(snapshot(g))),result);
    const {pyramids,ruins} = result;
    assert.ok(ruins.length>0 && pyramids.length>0 && pyramids.length<=width/480);
    for (const [i,x] of pyramids.entries()) {
      assert.ok(x>=120 && x+120<width);
      if (i) assert.ok(x-pyramids[i-1]>=480);
      assert.equal(g.map.biomeAt(start+x,g.map.ground(start+x)),'desert');
    }
  }
});

test('Jungle panoramas keep open paths, distinct crowns and short plants rooted across reloads', () => {
  for (const size of ['small','medium','large']) for (const seed of [0,147,876,999999]) {
    const g=createGame(undefined,'fox',{seed,size,generatorVersion:6});
    const start=1664;
    let end=start;
    while(end<g.map.east && g.map.biomeAt(end,0)==='jungle') end+=16;
    function inspect(world) {
      const trees=[], plants=[], temples=[];
      drawBiomes({w:end-start,h:360,offsetY:0,blit(sprite,sx,sy) {
        const x=start+sx+sprite.w/2;
        if(sprite.w===48) {
          plants.push(x);
          assert.equal(sy+46,world.map.ground(x));
          assert.ok(sprite.data[46*48+24]);
        } else if(sprite.data.includes(c('526e67'))) {
          assert.ok(x-42>=start && x+41<end);
          temples.push(x);
        } else if(sprite.data.includes(c('221d36'))) {
          assert.ok(x>=start+104 && x+104<end);
          assert.ok(sy+244>=world.map.ground(x));
          assert.ok(sprite.data[244*sprite.w+128]);
          if(trees.length) assert.ok(x-trees.at(-1)>=160);
          trees.push(x);
        }
      }},world,start);
      assert.ok(trees.length>=5 && trees.length<=(end-start)/200);
      assert.ok(plants.length>trees.length);
      if(seed===0) assert.ok(temples.includes(3330));
      return {trees,plants,temples};
    }
    const restored=createGame(snapshot(g));
    assert.deepEqual(inspect(restored),inspect(g));
    const panorama=scene(g,start,end-start);
    for(const offset of [91,479,end-start-537]) {
      const crop=scene(restored,start+offset,512);
      for(let y=0;y<360;y++) {
        const i=y*panorama.w+offset;
        assert.deepEqual(crop.data.subarray(y*512,(y+1)*512),panorama.data.subarray(i,i+512));
      }
    }
  }
});
