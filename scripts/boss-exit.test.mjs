import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, STEP, snapshot } from '../game/world.js';
import { restoreFight, tickArena, arenaFloor } from '../game/boss-fight.js';
import { bossNames } from '../game/gates.js';
import { defeatPose } from '../game/boss-exit.js';
import { damageMini } from '../game/mini-sites.js';
import { createMiniBoss, tickMiniBoss } from '../game/mini-boss.js';

test('the last pose is local to a finished arena and never prolongs its fight',()=>{
  for (const biome of Object.keys(bossNames)) {
    const g=createGame();
    const s={portal:{biome},x:106,y:arenaFloor(biome,106,2),vy:0,grounded:true};
    restoreFight(s,{hp:1,phase:2,time:.45,change:1},g);
    g.h.face=1;
    assert.equal(defeatPose(s,g.t),undefined);
    for(let i=0;i<60 && s.boss;i++){
      g.t+=STEP;
      tickArena(g,s,{slash:true},STEP);
    }
    assert.equal(s.boss,null,biome);
    assert.equal(g.coins,30);
    assert(g.bossWins.has(biome));
    const last=defeatPose(s,g.t);
    assert.equal(last.age,0);
    assert.equal(last.pose.hp,0);
    assert.equal(last.pose.phase,2);
    assert.equal(defeatPose({...s},g.t),undefined);
    assert.equal(defeatPose(s,g.t-.01),undefined);
    assert.equal(defeatPose(s,g.t+.79).pose,last.pose);
    assert.equal(defeatPose(s,g.t+.81),undefined);
    for(let i=0;i<110;i++){g.t+=STEP;tickArena(g,s,{slash:true},STEP)}
    assert.equal(g.coins,30);
    assert.equal(defeatPose(s,g.t),undefined);
  }
});

test('mini-boss completion records no active target or pose in a save',()=>{
  for(const biome of [...Object.keys(bossNames),'crystal']){
    const g=createGame();
    g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
    const m=g.miniBoss=createMiniBoss(g,{biome,x:620,y:208});
    g.miniSites=[{biome,x:620,y:208}];
    g.miniHealth=new Map([[biome,m.hp]]);
    g.miniWins=new Set();
    damageMini(g,m,1);
    assert.equal(defeatPose(g,g.t),undefined);
    damageMini(g,m,m.hp);
    assert.equal(g.miniBoss,null);
    assert.equal(g.coins,10);
    assert.equal(tickMiniBoss(g,STEP),false);
    assert.equal(defeatPose(g,g.t).pose.biome,biome);
    assert.equal(defeatPose(g,g.t+.81),undefined);
    assert.equal(g.miniHealth.has(biome),false);
    assert(g.miniWins.has(biome));
    assert.equal(defeatPose(snapshot(g),g.t),undefined);
  }
});
