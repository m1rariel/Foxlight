import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { drawBoss, drawRealm } from '../game/boss-art.js';

const biomes=['valley','mushroom','desert','frost','jungle','depths','sky'];
function boss(biome,t=0,phase=1,intro=1,hit=false,illusion=false) {
  const b=new Screen(256,180);
  drawBoss(b,biome,128,164,t,phase,intro,hit,illusion);
  return b;
}
for(const biome of biomes) {
  test(biome+' portrait is deterministic, animated and phase-sensitive',()=>{
    const idle=boss(biome);
    assert.deepEqual(idle.data,boss(biome).data);
    assert.notDeepEqual(idle.data,boss(biome,.73).data);
    assert.notDeepEqual(idle.data,boss(biome,0,2).data);
    assert.notDeepEqual(idle.data,boss(biome,0,1,0).data);
    const pixels=[];
    for(let y=0;y<idle.h;y++) for(let x=0;x<idle.w;x++) if(idle.data[y*idle.w+x]) pixels.push([x,y]);
    assert.ok(pixels.length>3500);
    assert.ok(pixels.every(([x,y])=>x>=52 && x<=204 && y>=28 && y<=168));
    assert.ok(pixels.some(([,y])=>y<=68),biome+' reaches 96 px above its anchor');
    assert.ok(new Set(idle.data).size>=6);
    const hit=boss(biome,0,1,1,true);
    assert.deepEqual(new Set(hit.data),new Set([0,c('fff4dc')]));
  });
  test(biome+' arena fills screen, keeps fixed floor and works at native sizes',()=>{
    for(const [w,h] of [[512,288],[640,360],[319,241]]) {
      const b=new Screen(w,h);
      drawRealm(b,biome,.5,1);
      assert.ok(b.data.every(pixel=>pixel>>>24===255));
      const y=Math.floor(h/2)+64;
      assert.equal(new Set(b.data.slice(y*w,(y+1)*w)).size,1);
      assert.notEqual(b.data[y*w],b.data[(y-1)*w]);
      const copy=new Screen(w,h);drawRealm(copy,biome,.5,1);
      assert.deepEqual(b.data,copy.data);
    }
  });
}
test('all bosses have different silhouettes and mushroom illusion differs from the mother',()=>{
  const signatures=biomes.map(id=>Array.from(boss(id).data,v=>v?1:0).join(''));
  assert.equal(new Set(signatures).size,biomes.length);
  assert.notDeepEqual(boss('mushroom').data,boss('mushroom',0,1,1,false,true).data);
});
test('sky phase two replaces day with night and an eclipse',()=>{
  const day=new Screen(),night=new Screen();
  drawRealm(day,'sky',0,1);drawRealm(night,'sky',0,2);
  assert.notEqual(day.data[0],night.data[0]);
  const x=Math.floor(day.w*.7),y=Math.floor(day.h*.2);
  assert.notEqual(day.data[y*day.w+x],night.data[y*night.w+x]);
});
test('offscreen actors clip safely and unknown biome preserves the surface',()=>{
  const b=new Screen();
  for(const id of biomes) {
    drawBoss(b,id,-120,-100,12,2,0,false);
    drawBoss(b,id,800,500,12,2,1,true);
  }
  assert.ok(b.data.every(v=>v===0));
  drawBoss(b,'unknown',128,130,0,1,1,false);drawRealm(b,'unknown',0,1);
  assert.ok(b.data.every(v=>v===0));
});
