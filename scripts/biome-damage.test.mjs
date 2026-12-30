import {createMiniBoss} from '../game/mini-boss.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,STEP,tick} from '../game/world.js';
import {creature} from '../game/encounters.js';
import {ordinaryPower} from '../game/biome-damage.js';
import {rates} from '../game/encounter-rates.js';
import {series} from '../game/series.js';
import {defend} from '../game/defense.js';

test('tutorial slime contact costs half the damage of its jump',()=>{
  for(const [phase,loss] of [[0,6],[.9,12]]) {
    const g=createGame();
    Object.assign(g.h,{x:354,y:208});
    const m=creature('slime',g.h.x+6,g.h.y,'valley');
    m.tutorial=true;
    m.phase=phase;
    g.slimes=[m];
    tick(g,STEP);
    assert.equal(g.h.hp,100-loss);
  }
});

test('shots retain their original power after their source disappears',()=>{
  for(const [kind,loss] of Object.entries({bubble:14,mud:14,venom:20,venomArc:20,shard:20,feather:25,rock:50})) {
    const g=createGame();
    Object.assign(g.h,{x:354,y:208});
    g.slimes=[];
    g.enemyShots=[{kind,x:g.h.x,y:g.h.y-16,vx:12,vy:0,gravity:0,life:1}];
    tick(g,STEP);
    assert.equal(g.enemyShots.length,0,kind);
    assert.equal(g.h.hp,100-loss,kind);
  }
});

test('all 30 species use fixed native power, with the five reference defenses from #243',()=>{
  const suit=metal=>Object.fromEntries(Object.entries(series)
    .filter(([,p])=>p.metal===metal && ['head','body','gloves','legs','feet','cloak'].includes(p.kind))
    .map(([id,p])=>[p.kind,id]));
  const gloves={gloves:'gearR081'};
  const samples=[
    ['valley',{},12,9],['jungle',gloves,14,8],['mushroom',gloves,16,7],
    ['desert',suit('copper'),20,6],['frost',suit('iron'),25,5],
  ];
  const g=createGame();
  for(const [zone,gear,power,count] of samples) {
    const ids=Object.keys(rates[zone].weights);
    assert.equal(ids.length,6);
    for(const id of ids)assert.equal(ordinaryPower(id),power,id);
    const loss=defend({...g,gear},null,null,true,-1,power);
    assert.equal(Math.ceil(g.h.hp/loss),count,zone);
  }
});

test('melee and ranged mini-boss hits retain one heart without a species id',()=>{
  for(const biome of ['valley','jungle','sky','desert']) {
    const g=createGame();
    g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
    g.slimes=[];
    Object.assign(g.h,{x:700,y:208,grounded:true});
    g.miniBoss=createMiniBoss(g,{biome,x:620,y:208});
    assert.ok(g.miniBoss);
    for(let frame=0;frame<600 && g.h.hp===100;frame++)tick(g,STEP);
    assert.equal(g.h.hp,80,biome);
  }
});
