import test from 'node:test';
import assert from 'node:assert/strict';
import { surface } from '../game/art.js';
import { drawHero } from '../game/hero.js';
import { createGame } from '../game/world.js';
import { drawBoss } from '../game/boss-art.js';
import { bossNames } from '../game/gates.js';
import { largeMiniPortrait } from '../game/mini-portrait.js';

function height({w,data}) {
  const top=data.findIndex(Boolean),bottom=data.findLastIndex(Boolean);
  assert.ok(top>=0);
  return Math.floor(bottom/w)-Math.floor(top/w)+1;
}

test('idle bosses tower over every hero without counting health bars or effects',()=>{
  const hero=createGame().h;
  const tallest=Math.max(...['fox','cat','wolf','rabbit','raccoon'].map(species=>
    height(surface(100,100,b=>drawHero(b,{...hero,species,grounded:true},50,90,0)))));
  for(const id of [...Object.keys(bossNames),'crystal']) {
    const mini=largeMiniPortrait({biome:id,phase:'idle',time:0,x:0},0);
    assert.ok(height(mini)>=tallest+8,id+' mini');
    if(id==='crystal')continue;
    for(const phase of [1,2]) {
      const boss=surface(240,220,b=>drawBoss(b,id,120,200,0,phase));
      assert.ok(height(boss)>=2*tallest,id+' phase '+phase);
    }
  }
});
