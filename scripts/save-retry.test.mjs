import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { session } from '../game/session.js';

function setup(spec) {
  const key = spec ? 'foxlight.world.v2' : 'foxlight.valley.v1';
  const initial = JSON.stringify(snapshot(createGame(undefined, 'fox', spec)));
  const writes = [];
  let unavailable = false;
  const play = session({
    storage: {
      probe() {},
      getItem: k => k === key ? initial : null,
      setItem(k, value) {
        writes.push({ key:k, data:JSON.parse(value), unavailable });
        if (unavailable) throw new Error('Temporary write error');
      },
    },
    sound: { enable() {}, play() {} },
  });
  let now = 1;
  function frames(count) {
    for (let i=0; i<count; i++) play.frame(now+=80,512,288);
  }
  return { play, frames, key, writes, fail(value) { unavailable=value; } };
}

for (const spec of [undefined, {seed:42,size:'small',generatorVersion:9}]) {
  test('#256 · temporary write failure retries on autosave in '+(spec?'v2':'v1'), () => {
    const {play, frames, writes, fail, key} = setup(spec);
    fail(true);
    play.save();
    assert.equal(play.status().persistence,false);
    play.keyDown('KeyD');
    frames(6);
    play.release('KeyD');
    assert.equal(writes.length,1);
    fail(false);
    frames(22);
    assert.equal(writes.length,2);
    assert.equal(writes[1].key,key);
    assert.equal(writes[1].unavailable,false);
    assert.notEqual(writes[1].data.x,writes[0].data.x);
    assert.equal(play.status().persistence,true);
  });
}

for (const moving of [false,true]) test('#256 · blur saves once and pauses '+(moving?'while moving':'before first input'), () => {
  const {play, frames, writes} = setup();
  if (moving) play.keyDown('KeyD');
  frames(3);
  play.blur();
  assert.equal(play.status().mode,'help');
  assert.equal(writes.length,1);
  frames(28);
  assert.equal(writes.length,1);
  play.keyDown('Escape');
  frames(12);
  play.save();
  const stopped = writes.at(-1).data.x;
  frames(6);
  play.save();
  assert.equal(writes.at(-1).data.x,stopped);
});

for(const spec of [undefined,{seed:42,size:'small',generatorVersion:9}]) {
  for(const failed of [false,true]) test('#339 · '+(spec?'v2':'v1')+' pause '+(failed?'failure keeps the imminent retry':'success restarts the autosave interval'),()=>{
    const {play,frames,writes,fail,key}=setup(spec);
    frames(25); // First frame sets the time, then 24 × 80 ms.
    assert.equal(writes.length,0);
    fail(failed);
    play.blur();
    assert.equal(writes.length,1);
    assert.equal(play.status().persistence,!failed);
    fail(false);
    play.keyDown('Escape');
    frames(2);
    assert.equal(writes.length,failed?2:1);
    assert.equal(play.status().persistence,true);
    if(!failed){
      frames(23);
      assert.equal(writes.length,1);
      frames(1);
    }
    assert.equal(writes.length,2);
    assert.equal(writes[1].key,key);
    assert(writes[1].data.clock>writes[0].data.clock);
  });
}

test('#501 · frame rate and initial time do not shift ticks or two-second saves',()=>{
  const key='foxlight.valley.v1',initial=JSON.stringify(snapshot(createGame()));
  for(const start of [0,1,1e9])for(const fps of [30,60,120,144]){
    let index=0,clock;
    const writes=[];
    const play=session({
      storage:{probe(){},getItem:k=>k===key?initial:null,setItem(k,v){
        assert.equal(k,key);
        writes.push([index,JSON.parse(v).clock]);
      }},
      sound:{enable(){},play(){}},
      draw(g){clock=g.clock;return {bytes:[]};},
    });
    for(;index<=fps*4;index++){
      play.frame(start+index*1000/fps,512,288);
      if(index%fps===0)assert.equal(clock,index/fps,[start,fps,index].join(' '));
    }
    assert.deepEqual(writes,[[fps*2,2],[fps*4,4]]);
  }
});

test('#501 · a short frame waits for the remaining time and a stall is capped at 80 ms',()=>{
  const key='foxlight.valley.v1',initial=JSON.stringify(snapshot(createGame()));
  let clock;
  const play=session({
    storage:{probe(){},getItem:k=>k===key?initial:null,setItem(){}},
    sound:{enable(){},play(){}},
    draw(g){clock=g.clock;return {bytes:[]};},
  });
  play.frame(0,512,288);
  play.frame(1000/120-.001,512,288);
  assert.equal(clock,0);
  play.frame(1000/120,512,288);
  assert.equal(clock,1/120);
  play.frame(10000,512,288);
  assert.equal(clock,10/120);
  play.blur();
  play.keyDown('Escape');
  play.frame(20000,512,288);
  assert.equal(clock,10/120);
});
