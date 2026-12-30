import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,STEP} from '../game/world.js';
import {createMiniBoss,tickMiniBoss} from '../game/mini-boss.js';
import {blocked} from '../game/terrain.js';
import {createGrid} from '../game/grid.js';
import {combatTargets} from '../game/mini-sites.js';

test('#571 · leaving an encounter suspends attacks in both directions',()=>{
  const g=createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:9});
  const p=g.miniSites.find(s=>s.biome==='sky');
  const m=g.miniBoss=createMiniBoss(g,p);
  Object.assign(g.h,{x:p.x,y:p.y});
  tickMiniBoss(g,.7);
  assert.equal(m.phase,'warning');
  g.h.x=m.arena.right+1;
  assert.ok(!combatTargets(g).includes(m),'projectiles resolve before the AI tick');
  assert.equal(tickMiniBoss(g,1),false);
  assert.ok(!combatTargets(g).includes(m));
  assert.equal(m.attack,null);
  g.h.x=p.x;
  tickMiniBoss(g,STEP);
  assert.ok(combatTargets(g).includes(m));
  assert.equal(m.y,p.y);
});

for(const seed of [42,2805,4377])test('#571 · keeps hunting a stationary hero on real terrain '+seed,()=>{
  const g=createGame(undefined,'fox',{seed,size:'small',generatorVersion:9});
  assert.equal(g.miniSites.length,8);
  for(const p of g.miniSites) {
    const m=g.miniBoss=createMiniBoss(g,p);
    Object.assign(g.h,{x:p.x,y:p.y,grounded:true});
    let lo=Infinity,hi=-Infinity,hits=0,last=null;
    for(let i=0;i<2400;i++){
      const before=m.phase;
      if(tickMiniBoss(g,STEP))hits++;
      if(m.phase==='warning' && before!==m.phase) {
        assert.notEqual(m.attack.kind,last,p.biome);
        last=m.attack.kind;
      }
      assert.ok(m.x>=m.arena.left && m.x<=m.arena.right && !blocked(g,m.x,m.y,12,24),p.biome);
      if(i>600){lo=Math.min(lo,m.x);hi=Math.max(hi,m.x);}
    }
    assert.ok(hi-lo>6 && hits>0,p.biome+' '+(hi-lo)+' px / '+hits+' hits');
    assert.ok(m.read.turn>=4 && m.read.still>1);
  }
});

test('#571 · pursuit stops at new walls and resumes once the path is clear',()=>{
  let wall=false;
  const g={grid:createGrid(),map:{west:0,east:2000,top:0,bottom:600,ground:()=>208,
    baseAt:(x,y)=>y>=208 || wall && x>=560 && x<576?'stone':null},
    h:{x:650,y:208,hp:100,grounded:true}};
  const m=g.miniBoss=createMiniBoss(g,{biome:'mushroom',x:512,y:208,offset:0});
  tickMiniBoss(g,3.1);
  assert.equal(m.phase,'recover');
  wall=true;
  tickMiniBoss(g,1.35);
  assert.ok(m.x>512 && m.x<=548 && !blocked(g,m.x,m.y,12,24));
  wall=false;
  tickMiniBoss(g,.16);
  assert.ok(m.x>548);
});
