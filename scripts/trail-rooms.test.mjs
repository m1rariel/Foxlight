import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { drawTrailRoom,tickTrailRoom,trailPrompt } from '../game/trail-rooms.js';

const rooms=[127,128,129,131,133,136],dt=1/120;
const state=room=>({x:-176,y:0,vy:0,portal:{room}});
const tick=(s,input={},n=1)=>{for(let i=0;i<n;i++)tickTrailRoom(s,input,dt);};
function walk(s,x) {
  let frames=0;
  while(Math.abs(s.x-x)>1.2 && frames++<1000)tick(s,s.x<x?{right:true}:{left:true});
  assert.ok(frames<1000,'route reaches x='+x);
  tick(s,{},5);
}
const inspect=s=>tick(s,{press:true,use:true});
function upper(s) {
  walk(s,-64);assert.equal(s.y,0);
  tick(s,{jump:true});tick(s,{},110);
  assert.equal(s.y,-48);assert.equal(s.vy,0);
}
function render(s,t=0,w=512,h=288) {
  const b=new Screen(w,h);
  drawTrailRoom(b,s,t);return b;
}

for(const room of rooms) {
  test('#'+room+': inspect clue, recover from lower branch, find upper destination and return to the left exit',()=>{
    const s=state(room);
    assert.equal(trailPrompt(s),null);
    walk(s,-112);assert.match(trailPrompt(s),/^E · /);
    inspect(s);assert.equal(s.progress,1);assert.doesNotMatch(trailPrompt(s),/^E · /);
    walk(s,48);assert.equal(s.y,0);inspect(s);
    assert.equal(s.progress,3);
    assert.match(trailPrompt(s),/Вернись|вернись|выше|верхнем/);
    upper(s);
    walk(s,-32);inspect(s);assert.equal(s.progress,7);
    walk(s,160);assert.equal(s.y,-48);inspect(s);assert.equal(s.progress,15);
    assert.match(trailPrompt(s),/найден|Найден|осмотрен|Выход|выход/);
    const completed=trailPrompt(s);
    inspect(s);assert.equal(s.progress,15);assert.equal(trailPrompt(s),completed);
    walk(s,-176);tick(s,{},60);
    assert.equal(s.y,0);assert.equal(s.vy,0);assert.equal(trailPrompt(s),null);
    assert.deepEqual(Object.keys(s).sort(),['portal','progress','vy','x','y']);
  });

  test('#'+room+': inspect in a different order, retain progress after JSON reload and repeat the search',()=>{
    const s=state(room);upper(s);walk(s,160);inspect(s);
    assert.equal(s.progress,8,'destination is never blocked on inspection order');
    let restored=JSON.parse(JSON.stringify(s));
    assert.equal(trailPrompt(restored),trailPrompt(s));
    assert.deepEqual(render(restored,2).data,render(s,2).data);
    walk(restored,-32);inspect(restored);assert.equal(restored.progress,12);
    walk(restored,48);tick(restored,{down:true},90);
    assert.equal(restored.y,0);inspect(restored);assert.equal(restored.progress,14);
    walk(restored,-112);inspect(restored);assert.equal(restored.progress,15);
    walk(restored,-176);assert.equal(restored.y,0);
    const again=JSON.parse(JSON.stringify(restored));
    upper(again);walk(again,160);assert.equal(trailPrompt(again),trailPrompt(s));
    inspect(again);assert.equal(again.progress,15);
  });
}

test('movement respects room bounds, one-way upper deck, gravity and jumps on both tiers',()=>{
  const s=state(127);
  tick(s,{left:true},240);assert.equal(s.x,-224);
  tick(s,{right:true},480);assert.equal(s.x,224);assert.equal(s.y,0);
  upper(s);
  tick(s,{jump:true});tick(s,{},20);assert.ok(s.y<-48);
  tick(s,{},110);assert.equal(s.y,-48);
  tick(s,{down:true},90);assert.equal(s.y,0);
  tick(s,{jump:true});tick(s,{},90);assert.equal(s.y,-48);
  walk(s,224);tick(s,{},90);assert.equal(s.y,0,'walk off the upper edge without an invisible wall');
});

test('inspection requires E press and use together, a nearby object and standing on the correct tier',()=>{
  const s=state(128);walk(s,-112);
  for(const input of [{press:true},{use:true},{}])tick(s,input);
  assert.equal(s.progress,undefined);
  tick(s,{jump:true});inspect(s);assert.equal(s.progress,undefined);
  tick(s,{},120);inspect(s);assert.equal(s.progress,1);
  walk(s,160);inspect(s);assert.equal(s.progress,1,'upper object is inaccessible from the lower floor');
  const bad=state(999),before=JSON.stringify(bad);
  tickTrailRoom(bad,{right:true,press:true,use:true},1);
  assert.equal(JSON.stringify(bad),before);assert.equal(trailPrompt(bad),null);
  assert.ok(render(bad).data.every(p=>p===0));
});

test('invalid time inputs do not move, jump or inspect, and drawing never changes persistent state',()=>{
  const s=state(136);walk(s,-112);
  const before=JSON.stringify(s);
  for(const time of [0,-1,Infinity,NaN,'1'])tickTrailRoom(s,{jump:true,right:true,press:true,use:true},time);
  assert.equal(JSON.stringify(s),before);
  Object.freeze(s.portal);Object.freeze(s);
  render(s,10);assert.equal(JSON.stringify(s),before);
});

test('the six rooms have distinct pixel environments and exploration changes visible inspection markers',()=>{
  const images=new Set();
  for(const room of rooms) {
    const s=state(room),before=render(s);
    assert.ok(before.data.every(Boolean),'room owns its opaque background');
    images.add([...before.data].join(','));
    walk(s,-112);inspect(s);assert.notDeepEqual(render(s).data,before.data);
    for(const [w,h]of [[640,360],[480,320]]) {
      const b=render(s,1,w,h);assert.equal(b.data.length,w*h);assert.ok(b.data.every(Boolean));
    }
  }
  assert.equal(images.size,6);
  assert.notDeepEqual(render(state(131),0).data,render(state(131),3).data,'spore scenery gently animates');
});

test('jump route remains available with coarse frame steps and persisted upper positions',()=>{
  const s=state(129);s.x=-64;
  tickTrailRoom(s,{jump:true},.1);
  for(let i=0;i<10;i++)tickTrailRoom(s,{},.1);
  assert.equal(s.y,-48);
  const copy=JSON.parse(JSON.stringify(s));
  tickTrailRoom(copy,{down:true},.5);assert.equal(copy.y,0);
  assert.equal(copy.x,-64);
});
