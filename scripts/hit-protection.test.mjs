import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, snapshot, STEP, tick} from '../game/world.js';
import {presets} from '../game/difficulty.js';
import {session} from '../game/session.js';

const key='foxlight.world.v2';
const spec={seed:42,size:'small',generatorVersion:9};
const saved=g=>JSON.parse(JSON.stringify(snapshot(g)));

test('#584 · pausing in contact with the first slime does not turn a survivable escape into permanent death',()=>{
  let raw=JSON.stringify(snapshot(createGame(undefined,'fox',spec,presets[3]))),hero;
  function open(){
    return session({storage:{probe(){},getItem:k=>k===key?raw:null,setItem(k,v){if(k===key)raw=v;}},
      sound:{enable(){},play(){}},draw(g){hero=g.h;return {};}});
  }
  let play=open();
  play.frame(0,512,288);
  play.keyDown('KeyD');
  for(let i=0;i<814;i++){
    if(i===130||i===220)play.keyDown('Space');
    play.frame(1000*(i+1)/120,512,288);
    play.release('Space');
  }
  play.blur();
  assert.equal(hero.hp,4);
  assert.equal(hero.inv,.7);
  play=open();
  play.frame(0,512,288);
  play.keyDown('KeyA');
  for(let i=1;i<=130;i++)play.frame(i*1000/120,512,288);
  assert.equal(play.status().mode,'play');
  assert.equal(hero.hp,4);
  assert.ok(hero.x<550);
  assert.equal(hero.inv,0);
});

test('#584 · repeated reloads do not spend more Cat lives or renew immunity',()=>{
  let g=createGame(undefined,'cat',spec,presets[3]);
  for(let i=0;i<1000 && g.lives===9;i++)tick(g,STEP,{right:true,jump:i===130||i===220});
  assert.equal(g.lives,8);
  for(let i=0;i<84;i++){
    if(i%10===0 || i===83)g=createGame(saved(g));
    assert.equal(g.lives,8);
    assert.ok(g.h.inv>0);
    tick(g,STEP,{left:true});
  }
  assert.equal(g.h.inv,0);
  assert.equal(g.lives,8);
});

test('#584 · respawning grants the same two seconds, absent and invalid values grant none',()=>{
  const g=createGame(undefined,'wolf');
  g.h.hp=0;
  tick(g,STEP);
  assert.ok(g.respawn>0);
  const raw=saved(g);
  assert.equal(createGame(raw).h.inv,2);
  while(g.respawn>0)tick(g,STEP);
  tick(g,STEP);
  assert.equal(createGame(saved(g)).h.inv,g.h.inv);
  for(const inv of [undefined,-1,2.1,'1',null])assert.equal(createGame({...raw,inv}).h.inv,0);
});
