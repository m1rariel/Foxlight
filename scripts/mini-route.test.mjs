import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,STEP,tick,promptFor,snapshot} from '../game/world.js';
import {landscapeAt} from '../game/biomes.js';
import {createMiniBoss,tickMiniBoss} from '../game/mini-boss.js';
import {solid} from '../game/terrain.js';
import {addStock} from '../game/inventory.js';
const scene=(seed=42,size='small')=>createGame(undefined,'fox',{seed,size,generatorVersion:8});
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const use=g=>tick(g,STEP,{press:true,use:true});
test('eight playable sites per map, real crystal wall, no signs retrofitted',()=>{
  for(const size of ['small','medium','large'])for(const seed of [0,1,6,26,42,43,62,69,147,999999]){
    const g=scene(seed,size);
    assert.equal(new Set(g.miniSites.map(s=>s.biome)).size,8,size+seed);
    for(const p of g.miniSites){
      assert.equal(landscapeAt(g,p.x,p.y-1),p.biome);
      g.miniBoss=createMiniBoss(g,p);
      assert.ok(g.miniBoss);
      if(p.biome==='crystal'){
        Object.assign(g.h,{x:p.x,y:p.y});
        tickMiniBoss(g,.7);
        const r=g.miniBoss.attack.reflection;
        assert.ok(r && (solid(g,r.x-1,r.y)||solid(g,r.x+1,r.y)));
      }
    }
  }
  const g=scene();g.used=true;
  const save=snapshot(g);delete save.miniSites;
  assert.equal(createGame(save).miniSites.length,0);
});
for(const p of scene().miniSites)test(p.biome+' summon by E, resume and win with bow once',()=>{
  let g=scene();
  g.slimes=[];
  g.encounters.remaining=60;
  Object.assign(g.h,{x:p.x,y:p.y,grounded:true});
  assert.equal(promptFor(g).type,'miniSign');
  use(g);
  assert.equal(g.miniBoss.biome,p.biome);
  addStock(g,'bow',1);addStock(g,'arrow',20);
  const shoot=()=>{
    const m=g.miniBoss;
    tick(g,STEP,{cast:{kind:'arrow',x:m.x,y:m.y-12}});
  };
  shoot();
  for(let i=0;i<30;i++)tick(g,STEP);
  assert.equal(g.miniBoss.hp,11);
  g=reload(g);
  assert.equal(g.miniBoss.hp,11);
  for(let i=0;i<11;i++)shoot();
  for(let i=0;i<36;i++)tick(g,STEP);
  assert.ok(g.miniWins.has(p.biome));
  assert.equal(g.coins,10);
  g=reload(g);
  use(g);
  assert.ok(!g.miniBoss);
  assert.equal(g.coins,10);
  assert.ok(g.miniWins.has(p.biome));
});
