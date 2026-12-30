import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,STEP,tick,snapshot} from '../game/world.js';
import {elements} from '../game/elements.js';
import {creature} from '../game/encounters.js';
import {solid,horizontal} from '../game/terrain.js';
import {place} from '../game/grid.js';
function scene(){
  const g=createGame(undefined,'fox',{seed:147,size:'small',generatorVersion:8});
  Object.assign(g,{used:true,lit:true,knowsSpark:true,grimoire:true,knowsIce:true,knowsWind:true,knowsEarth:true,knowsSummon:true,slimes:[]});
  Object.assign(g.h,{x:500,y:208,grounded:true});
  g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
  return g;
}
const cast=(g,kind,x=608,y=192)=>tick(g,STEP,{cast:{kind,x,y}});
const run=(g,n)=>{for(let i=0;i<n;i++)tick(g,STEP);};
test('success includes misses, excludes commands and insufficient mana, level 5 cycle survives reload',()=>{
  let g=scene();
  g.professions.magic.xp=39;
  cast(g,'spark');
  assert.equal(g.professions.magic.xp,40);
  assert.equal(g.sparkHits,0);
  cast(g,'summon');cast(g,'summon');
  assert.equal(g.magicCycle,1);
  cast(g,'spark');
  assert.equal(g.h.mana,1);
  cast(g,'ice');
  assert.equal(g.magicCycle,2);
  assert.equal(g.professions.magic.xp,42);
  g=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.equal(g.magicCycle,2);
  cast(g,'spark');
  assert.equal(g.h.mana,1);
  assert.equal(g.magicCycle,0);
  assert.ok(g.texts.some(t=>t.str==='+1 мана'));
  assert.equal(g.professions.magic.xp,43);
  g.professions.magic.xp=90;
  cast(g,'spark');
  assert.equal(g.professions.magic.xp,90);
});
test('fire damage, ice chill, wind knockback and earth barrier stay distinct',()=>{
  assert.deepEqual(Object.keys(elements),['spark','ice','wind','earth']);
  for(const kind of ['spark','ice','wind']){
    const g=scene(),m=creature('slime',608,208,'valley');
    Object.assign(m,{hp:60,freeze:60});
    g.slimes=[m];
    cast(g,kind);
    assert.equal(g.sparks[0].kind??'spark',kind);
    run(g,60);
    assert.equal(g.professions.magic.xp,1);
    assert.equal(g.sparkHits,kind==='spark'?1:0);
    assert.equal(m.hp,kind==='spark'?50:kind==='ice'?40:60);
    assert.equal(m.chill>0,kind==='ice');
    if(kind==='wind')assert.ok(m.knock>0 || m.x>608);
  }
  const g=scene();
  cast(g,'earth',552);
  assert.equal(g.h.mana,3);
  assert.ok(solid(g,552,192));
  assert.ok(horizontal(g,g.h,590)<544);
  run(g,360);
  assert.ok(!solid(g,552,192));
  assert.equal(g.professions.magic.xp,1);
});
test('earth placement rejects self, out-of-range and obstructed targets without spending',()=>{
  const g=scene();
  cast(g,'earth',501);cast(g,'earth',800);
  place(g.grid,544,192,'stone','front',g.map.baseAt);
  cast(g,'earth',608);
  assert.equal(g.professions.magic.xp,0);
  assert.equal(g.h.mana,5);
});
