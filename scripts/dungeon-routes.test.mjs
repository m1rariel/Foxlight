import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, STEP, tick, snapshot } from '../game/world.js';
import { gateId } from '../game/gates.js';
import { dungeonMap, dungeonFeatures, dungeonOpen, threshold, restoreDungeon } from '../game/dungeon.js';
import { dungeonCamera } from '../game/dungeon-art.js';
import { portalPrompt } from '../game/portal.js';
import { renderer } from '../game/render.js';
import { reachDungeonRoom, travelDungeon } from './dungeon-travel.mjs';

const draw=renderer(),use={use:true,press:true};
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function enter(id,species='fox'){
  const g=createGame(undefined,species,{size:'small',seed:42,generatorVersion:9});
  const p=id==='green'?g.greenPortal:g.gates.find(p=>gateId(p)===id);
  g.lit=true;g.forestWins=10;
  if(id==='gold')g.greenPortal.claimed=true;
  g.miniWins=new Set(g.gates.filter(p=>p.biome).map(p=>p.biome));
  Object.assign(g.h,{x:p.x,y:p.y,grounded:true});
  tick(g,STEP,use);
  assert.equal(g.expedition?.portal,p);
  return g;
}

const ids=['green','blue','purple','gold','black',...Array.from({length:12},(_,i)=>126+i)];
for(const [index,id] of ids.entries())test('#565 · '+id+' · active route, reload, hall and return',()=>{
  let g=enter(id,['fox','cat','wolf','rabbit','raccoon'][index%5]);
  const s=g.expedition,{x,y}=s.portal,coins=g.coins,clock=g.clock;
  const map=dungeonMap(s.portal);
  assert.equal(map.ground.length*64,map.width);
  assert.equal(s.x,threshold);
  let onBridge=false,frames=0;
  let copy;
  travelDungeon(g,input=>{
    if(s.grounded&&map.ledges.some(r=>s.y===r.y&&s.x>=r.x-6&&s.x<=r.x+r.w+6))onBridge=true;
    if(++frames===420){
      copy=reload(g);
      assert.equal(copy.expedition.trail,true);
      for(const key of ['x','y','vy','grounded','elapsed','seals','railDir'])
        assert.equal(copy.expedition[key],s[key],key);
      const before=JSON.stringify(snapshot(g));
      for(const [w,h] of [[512,288],[721,405]]){
        const b=draw(g,{mode:'play'},w,h);
        assert.ok(b.data.every(p=>p>>>24===255));
        const {cam,floor}=dungeonCamera(s,w,h);
        assert.equal(cam,Math.round(Math.max(0,Math.min(map.width-w,s.x-w/2))));
        assert.ok(s.y+floor>40&&s.y+floor<h);
      }
      assert.equal(JSON.stringify(snapshot(g)),before);
    }
    tick(g,STEP,input);
    if(copy)tick(copy,STEP,input);
  });
  assert.ok(copy?.expedition);
  assert.ok(dungeonOpen(s));
  if(['green','gold',127,128,131,134,135,137].includes(id))assert.ok(onBridge);
  assert.equal(copy.expedition.x,s.x);assert.equal(copy.expedition.y,s.y);
  assert.equal(copy.expedition.seals,s.seals);
  tick(g,STEP,use);
  assert.ok(!g.expedition.trail);
  assert.match(portalPrompt(g),/S \+ E/);
  g=reload(g);
  tick(g,STEP,{...use,down:true});
  assert.equal(g.expedition.trail,true);
  assert.equal(g.expedition.x,map.exit.x);assert.equal(g.expedition.y,map.exit.y);
  assert.equal(g.expedition.seals,s.seals);
  assert.deepEqual(g.expedition.enemies.map(m=>m.hp),s.enemies.map(m=>m.hp));
  travelDungeon(g,undefined,true);
  assert.ok(Math.abs(g.expedition.x-threshold)<2);
  tick(g,STEP,use);
  assert.equal(g.expedition,null);
  assert.equal(g.h.x,x);assert.equal(g.h.y,y);
  assert.equal(g.coins,coins);assert.equal(g.clock,clock);
});

test('#561 · clues and taken relics persist on a round trip through the gallery',()=>{
  let g=enter(128);
  function walk(x){
    const right=g.expedition.x<x;
    for(let i=0;i<350&&Math.abs(g.expedition.x-x)>1;i++)tick(g,STEP,{right,left:!right});
    assert.ok(Math.abs(g.expedition.x-x)<=1);
  }
  walk(128);
  assert.match(portalPrompt(g),/Прочесть запись/);
  tick(g,STEP,use);
  assert.equal(g.expedition.progress,1);
  assert.match(portalPrompt(g),/в дальнем зале/);
  reachDungeonRoom(g);
  assert.equal(g.expedition.progress,1);
  walk(48);tick(g,STEP,use);
  assert.equal(g.expedition.relicTaken,2);
  walk(-176);tick(g,STEP,{...use,down:true});
  g=reload(g);
  assert.equal(g.expedition.trail,true);
  tick(g,STEP,use);
  assert.equal(g.expedition.relicTaken,2);
  assert.equal(g.expedition.progress,3);
});

test('#561 · damaged coordinates recover safely and red gates retain their arena',()=>{
  const p={room:130};
  for(const x of [-10,dungeonMap(p).width,Infinity])assert.equal(restoreDungeon(p,{x}).x,threshold);
  const s=restoreDungeon(p,{x:450,y:9999,vy:1e10});
  assert.equal(s.vy,0);assert.ok(s.grounded);
  const g=enter('red-valley');
  assert.equal(g.expedition.x,-176);
  tick(g,STEP,{...use,down:true});
  assert.equal(g.expedition,null);
});

test('#565 · green slime stays on its platform after a parry and takes a counterattack',()=>{
  const g=enter('green'), s=g.expedition,m=s.enemies[0],y=m.y;
  assert.equal(m.id,'slime');
  Object.assign(s,{x:m.x-29,y,grounded:true});
  g.h.face=1;
  for(let i=0;i<140&&(m.attack?.age??0)<.63;i++)tick(g,STEP);
  for(let i=0;i<40&&!g.sounds.includes('parry');i++)tick(g,STEP,{guard:true});
  assert.ok(g.sounds.includes('parry'));
  assert.equal(m.y,y);
  const hp=m.hp;
  for(let i=0;i<40;i++)tick(g,STEP,{slash:true});
  assert.ok(m.hp<hp);
});

test('#565 · the beacon countdown survives reload and a wrong book clears the sequence',()=>{
  for(const id of ['blue',128]){
    let g=enter(id);
    function activate(i){
      const s=g.expedition,{x,y}=dungeonFeatures(s)[i];
      Object.assign(s,{x,y,grounded:true,vy:0});
      tick(g,STEP,use);
    }
    activate(0);
    assert.equal(g.expedition.seals,1);
    g=reload(g);
    if(id==='blue'){
      assert.ok(g.expedition.until>g.expedition.elapsed);
      for(let i=0;i<16/STEP+2;i++)tick(g,STEP);
    }else activate(2);
    assert.equal(g.expedition.seals,0);
    assert.equal(dungeonOpen(g.expedition),false);
  }
});

test('#565 · a damaged mechanism record does not prevent loading the expedition',()=>{
  const data=JSON.parse(JSON.stringify(snapshot(enter('green'))));
  data.greenPortal.inside.mechanisms=null;
  const g=createGame(data);
  assert.equal(g.expedition.elapsed,0);
  assert.equal(g.expedition.seals,0);
  assert.ok(g.expedition.enemies.length);
});
