import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP } from '../game/world.js';
import { session } from '../game/session.js';
import { rememberDefeat } from '../game/boss-exit.js';
import { period } from '../game/boss-fight.js';
import { arenaTimeCost } from '../game/boss-time.js';

function client(hp=150,change=0){
  const g=createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:9});
  const portal=g.gates.find(p=>p.biome==='valley');
  g.miniWins.add('valley');
  g.expedition={portal,x:106,y:0,vy:0,grounded:true,boss:{arena:'valley',phase:2,change,
    intro:0,time:0,hp,maxHp:320,target:106,pattern:1}};
  const key='foxlight.world.v2';
  const saves=new Map([[key,JSON.stringify(snapshot(g))],['foxlight.active',key]]);
  const play=session({storage:{probe(){},getItem:k=>saves.get(k),setItem:(k,v)=>saves.set(k,v)},
    sound:{enable(){},play(){}}});
  play.frame(1,512,288);
  return {play,room:()=>{play.save();return JSON.parse(saves.get(key)).greenPortal.inside;}};
}

test('#566 · slowed frames retain a tap, run fixed steps and agree at different refresh rates',()=>{
  const results=[];
  for(const ms of [10,25,50]){
    const {play,room}=client();
    play.keyDown('Space');
    play.release('Space');
    play.frame(6,512,288);
    assert.equal(room().boss.time,0);
    for(let i=ms;i<=200;i+=ms)play.frame(6+i,512,288);
    const s=room();
    assert.ok(s.y<0 && s.vy<0);
    assert.ok(s.boss.time>.06 && s.boss.time<.1);
    assert.ok(Math.abs(s.boss.time/STEP-Math.round(s.boss.time/STEP))<1e-8);
    results.push([s.boss.time,s.y,s.vy]);
  }
  assert.deepEqual(results[0],results[1]);
  assert.deepEqual(results[0],results[2]);
});

test('#566 · finish, transformation and climax have bounded slow motion, never the ordinary arena loop',()=>{
  const m={arena:'sky',phase:2,change:0,time:0,pattern:7},s={boss:m};
  assert.equal(arenaTimeCost(s,0),3);
  m.change=1;
  assert.equal(arenaTimeCost(s,0),1);
  m.time=period(m)-.3;
  assert.ok(arenaTimeCost(s,0)>2.5);
  m.time+=.16;
  assert.equal(arenaTimeCost(s,0),1);
  rememberDefeat(s,m,1);
  s.boss=null;
  assert.equal(arenaTimeCost(s,1),4);
  assert.equal(arenaTimeCost(s,1.26),1);
  assert.equal(arenaTimeCost(undefined,1),1);
  assert.equal(arenaTimeCost({trail:true},1),1);
});

test('#566 · a direction tapped between slowed steps turns and moves for one step',()=>{
  const {play,room}=client();
  play.keyDown('KeyA');
  play.frame(18,512,288);
  play.release('KeyA');
  play.frame(35,512,288);
  const x=room().x;
  assert.ok(x<106);
  play.frame(70,512,288);
  assert.equal(room().x,x);
});

test('#566 · the victory slowdown retains a direction after the boss disappears',()=>{
  const {play,room}=client(1,1);
  play.keyDown('KeyX');
  play.release('KeyX');
  for(let i=1;i<=12;i++)play.frame(1+16*i,512,288);
  assert.ok(!room().boss);
  play.keyDown('KeyA');
  play.frame(209,512,288);
  play.release('KeyA');
  play.frame(229,512,288);
  assert.ok(room().x<106);
});
