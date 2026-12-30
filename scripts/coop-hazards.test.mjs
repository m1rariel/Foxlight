import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,tick,STEP} from '../game/world.js';
import {guestView} from '../game/coop-player.js';
import {tickShots} from '../game/jungle-shots.js';
import {rollBall,tickBalls} from '../game/desert-ball.js';
import {cloud,tickSpores} from '../game/spores.js';
import {tickTrail} from '../game/fungal-canopy.js';
import {place} from '../game/grid.js';

function arena() {
  const g=createGame();
  g.map={...g.map,ground:()=>208,baseAt:(_x,y)=>y>=208?'stone':null};
  g.slimes=[];
  Object.assign(g.h,{x:900,y:208,grounded:true});
  const guest=guestView(g),other=guestView(g);
  Object.assign(guest.h,{x:620,y:208,grounded:true});
  Object.assign(other.h,{x:1000,y:208,grounded:true});
  g.guests=new Set([guest,other]);
  return {g,guest,other};
}
function shot(g,x=600) {
  const p={kind:'venom',x,y:192,vx:120,vy:0,gravity:0,life:1};
  g.enemyShots=[p];
  return p;
}

test('#616 · shared projectile hits the guest on its route with that guest context',()=>{
  const {g,guest,other}=arena(),hits=[];
  g.h.x=660;
  shot(g);
  tickShots(g,.6,(player,p)=>{hits.push(player);player.h.hp-=12;assert.equal(p.kind,'venom');});
  assert.deepEqual(hits,[guest]);
  assert.equal(guest.h.hp,88);
  assert.equal(g.h.hp,100);
  assert.equal(other.h.hp,100);
  assert.equal(g.enemyShots.length,0);
  assert.equal(guest.enemyShots,g.enemyShots);
});

test('#616 · real world projectile damage and poison reach only the struck guest',()=>{
  const {g,guest,other}=arena();
  shot(g,guest.h.x);
  tick(g,STEP);
  assert.ok(guest.h.hp<100);
  assert.ok(guest.h.conditions?.poison);
  assert.equal(g.h.hp,100);
  assert.equal(other.h.hp,100);
  assert.equal(g.enemyShots.length,0);
});

test('#616 · projectiles and balls advance and expire once with multiple guests',()=>{
  const {g,guest}=arena();
  guest.h.x=800;
  const p=shot(g),ball=rollBall(g,{x:650,y:208},1,false),start=ball.x;
  tickShots(g,.1,()=>assert.fail('unexpected shot hit'));
  tickBalls(g,.1,()=>assert.fail('unexpected ball hit'));
  assert.ok(Math.abs(p.x-612)<1e-8);
  assert.ok(Math.abs(p.life-.9)<1e-8);
  assert.ok(Math.abs(ball.x-(start+10.8))<1e-8);
  assert.ok(Math.abs(ball.life-4.9)<1e-8);
  assert.equal(guest.balls,g.balls);
});

test('#616 · a rolling ball hits one guest and observes that guest noclip state',()=>{
  for(const immune of [false,true]) {
    const {g,guest,other}=arena(),hits=[];
    guest.noclip=immune?true:null;
    other.h.x=660;
    rollBall(g,{x:580,y:208},1,false);
    tickBalls(g,1,(player)=>hits.push(player));
    assert.deepEqual(hits,[immune?other:guest]);
    assert.equal(g.balls.length,0);
  }
});

test('#616 · noclip and dead players do not consume a shared projectile',()=>{
  for(const immune of ['noclip','dead']) {
    const {g,guest,other}=arena(),hits=[];
    if(immune==='noclip')guest.noclip=true;
    else guest.h.hp=0;
    other.h.x=650;
    shot(g);
    tickShots(g,.6,player=>hits.push(player));
    assert.deepEqual(hits,[other]);
  }
});

test('#616 · cloud affects all exposed players once and keeps personal immunities',()=>{
  for(const immunity of ['none','noclip','dash','dead']) {
    const {g,guest,other}=arena();
    g.h.x=620;
    if(immunity==='noclip')guest.noclip=true;
    if(immunity==='dash')guest.h.dash=.18;
    if(immunity==='dead')guest.h.hp=0;
    cloud(g,620,192,'poison',22);
    tickSpores(g,.1);
    assert.equal(g.spores[0].age,.1);
    assert.ok(g.h.conditions?.poison);
    assert.equal(!!guest.h.conditions?.poison,immunity==='none');
    assert.ok(!other.h.conditions?.poison);
  }
  const {g,guest}=arena();
  g.noclip=true;
  cloud(g,620,192,'slow',22);
  tickSpores(g,.1);
  assert.ok(guest.h.conditions?.slow);
  assert.ok(!g.h.conditions?.slow);
  tickSpores(g,4);
  assert.equal(g.spores.length,0);
});

test('#616 · a wall shields a guest from a spore cloud',()=>{
  const {g,guest}=arena();
  guest.h.x=652;
  cloud(g,620,192,'poison',50);
  for(const y of [176,192])assert.ok(place(g.grid,640,y,'stone','front',g.map.baseAt).ok);
  tickSpores(g,.1);
  assert.ok(!guest.h.conditions?.poison);
});

test('#616 · shared snail trail ages once and slows only grounded eligible players',()=>{
  for(const immunity of ['none','noclip','dash','air','dead']) {
    const {g,guest,other}=arena();
    g.h.x=620;
    if(immunity==='noclip')guest.noclip=true;
    if(immunity==='dash')guest.h.dash=.18;
    if(immunity==='air')guest.h.grounded=false;
    if(immunity==='dead')guest.h.hp=0;
    g.slimeTrail=[{x:620,y:208,life:2}];
    tickTrail(g,.1);
    assert.equal(g.slimeTrail[0].life,1.9);
    assert.ok(g.h.conditions?.slow);
    assert.equal(!!guest.h.conditions?.slow,immunity==='none');
    assert.ok(!other.h.conditions?.slow);
    tickTrail(g,2);
    assert.equal(g.slimeTrail.length,0);
  }
});
