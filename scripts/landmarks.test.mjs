import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMap, SIZES } from '../game/generator.js';
import { landmarks, footing } from '../game/landmarks.js';
import { drawBiomes } from '../game/biome-surface.js';
import { c } from '../game/art.js';

test('Landmarks leave clearings, follow terrain and repeat across fresh maps',()=>{
  for (const size in SIZES) for (const seed of [0,1,37,147,323,876,1984,999999]) {
    const spec={size,seed,generatorVersion:6};
    const map=generateMap(spec), sites=landmarks(map,seed);
    assert.deepEqual(sites,landmarks(generateMap(spec),seed));
    for (const [list,biome,radius,gap] of [
      [sites.temples,'jungle',42,608],[sites.pyramids,'desert',120,1264],[sites.ruins,'desert',43,1024],
    ]) {
      assert.ok(list.length);
      for (const [i,{x,variant}] of list.entries()) {
        assert.ok(x+radius<map.east);
        for (const edge of [x-radius,x+radius]) assert.equal(map.biomeAt(edge,0),biome);
        if (radius===120) assert.ok(footing(map,x,radius)-map.ground(x)<=32);
        if (!i) continue;
        assert.ok(Math.abs(list[i-1].x-x)>=gap);
        assert.notEqual(list[i-1].variant%3,variant%3);
      }
    }
    for (const ruin of sites.ruins) for (const pyramid of sites.pyramids)
      assert.ok(Math.abs(ruin.x-pyramid.x)>=512);
  }
});

test('Rendered profiles differ across all three designs of each structure',()=>{
  const groups=[['temples','526e67'],['pyramids','af7a87'],['ruins','b78072']];
  const profiles=groups.map(()=>new Map());
  for (const seed of [0,37,147,876,999999]) {
    const mapSpec={size:'large',seed,generatorVersion:6}, map=generateMap(mapSpec);
    const sites=landmarks(map,seed);
    const screen={w:map.east,h:384,offsetY:0,blit(sprite,left){
      if(sprite.w!==256) return;
      const x=left+128;
      groups.forEach(([kind,color],i)=>{
        const site=sites[kind].find(s=>s.x===x);
        if (!site || !sprite.data.includes(c(color))) return;
        const profile=[];
        for(let u=0;u<256;u++) {
          let y=0;
          while(y<256 && !sprite.data[y*256+u]) y++;
          profile.push(y);
        }
        profiles[i].set(site.variant%3,profile.join(','));
      });
    }};
    drawBiomes(screen,{map,mapSpec},0);
  }
  for(const designs of profiles) assert.equal(new Set(designs.values()).size,3);
});
