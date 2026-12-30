import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,tick,snapshot,STEP} from '../game/world.js';
import {session} from '../game/session.js';
import {presets} from '../game/difficulty.js';
import {dashProtected} from '../game/vitals.js';
import {place} from '../game/grid.js';

const spec={seed:42,size:'small',generatorVersion:9};
const saved=g=>JSON.parse(JSON.stringify(snapshot(g)));
const reload=g=>createGame(saved(g));
function run(g,n,input={}) {for(let i=0;i<n;i++)tick(g,STEP,input);}

test('#591 · a Hardcore escape after the first dash step survives blur and reopening',()=>{
  const key='foxlight.world.v2';
  let raw=JSON.stringify(snapshot(createGame(undefined,'fox',spec,presets[3]))),hero;
  function open(){
    return session({storage:{probe(){},getItem:k=>k===key?raw:null,setItem(k,v){if(k===key)raw=v;}},
      sound:{enable(){},play(){}},draw(g){hero=g.h;return {};}});
  }
  let p=open();
  p.frame(0,512,288);
  p.keyDown('KeyD');
  for(let i=0;i<897;i++){
    if(i===130||i===220)p.keyDown('Space');
    p.frame((i+1)*1000/120,512,288);
    p.release('Space');
  }
  p.release('KeyD');
  p.keyDown('KeyA');
  p.keyDown('KeyC');
  p.frame(898000/120,512,288);
  assert.equal(hero.hp,4);
  assert.equal(hero.inv,0);
  assert.ok(dashProtected(hero));
  p.blur();
  p=open();
  p.frame(0,512,288);
  assert.equal(hero.face,-1);
  assert.ok(dashProtected(hero));
  p.keyDown('KeyA');
  for(let i=1;i<=25;i++)p.frame(i*1000/120,512,288);
  assert.equal(p.status().mode,'play');
  assert.equal(hero.hp,4);
  assert.ok(hero.x<580);
  assert.equal(hero.dash,0);
});

test('#591 · reopening every step preserves cost, distance and exact end of protection',()=>{
  const g=createGame(undefined,'wolf',spec);
  tick(g,STEP,{left:true,dash:true});
  let r=reload(g);
  assert.equal(r.h.stamina,4);
  for(let i=0;i<22;i++){
    for(const k of ['x','dash','stamina'])assert.equal(r.h[k],g.h[k],k);
    assert.equal(dashProtected(r.h),dashProtected(g.h));
    tick(g,STEP);
    tick(r,STEP);
    r=reload(r);
  }
  assert.equal(r.h.dash,0);
});

test('#595 · horizontal and vertical travel survive ascent and descent for every hero',()=>{
  for(const species of ['rabbit','fox','wolf','cat','raccoon']){
    const g=createGame(undefined,species,spec);
    tick(g,STEP,{jump:true,left:true});
    let r=reload(g);
    for(let i=1;i<=105;i++){
      if(i===12 || i===48 || i===80)r=reload(r);
      for(const k of ['x','y','vx','vy','grounded'])assert.equal(r.h[k],g.h[k],species+' '+i+' '+k);
      const input={left:i<38};
      tick(g,STEP,input);
      tick(r,STEP,input);
    }
    assert.ok(r.h.grounded);
  }
});

test('#595 · Rabbit landing breaks soil once only after a real high jump with down',()=>{
  for(const world of [undefined,spec])for(const down of [true,false]){
    let g=createGame(undefined,'rabbit',world);
    tick(g,STEP,{jump:true});
    run(g,9);
    g=reload(g);
    run(g,39);
    assert.equal(g.h.highJump,true);
    g=reload(g);
    run(g,145,{down});
    assert.equal(g.h.y,down?224:208);
    assert.equal(g.h.highJump,false);
    assert.equal(reload(g).h.leap,null);
  }
});

test('#595 · a brief down press still drops through the platform after reopening',()=>{
  const g=createGame(undefined,'rabbit',spec);
  assert.ok(place(g.grid,256,160,'platform','front',g.map.baseAt).ok);
  tick(g,STEP,{jump:true});
  run(g,52);
  tick(g,STEP,{down:true});
  const r=reload(g);
  assert.ok(r.drop>0);
  for(let i=0;i<55;i++){
    tick(g,STEP);
    tick(r,STEP);
    assert.equal(r.h.y,g.h.y);
    assert.equal(r.drop,g.drop);
  }
  assert.equal(r.h.y,208);
});

test('#591 #595 · legacy saves, corrupt movement and respawn do not start an action',()=>{
  const g=createGame(undefined,'rabbit',spec);
  tick(g,STEP,{jump:true});
  const data=saved(g);
  for(const motion of [undefined,null,{face:0,dash:.1},{face:1,dash:2,vx:0,vy:-9999,leap:208,highJump:true}]){
    const r=createGame({...data,motion});
    assert.ok(r.used);
    assert.deepEqual([r.h.dash,r.h.vy,r.h.highJump],[0,0,false]);
  }
  g.h.hp=0;
  tick(g,STEP);
  assert.equal(saved(g).motion,undefined);
});
