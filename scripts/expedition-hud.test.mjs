import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../game/world.js';
import { renderer } from '../game/render.js';
import { restoreFight } from '../game/boss-fight.js';
import { c } from '../game/art.js';

function scene(){
  const g=createGame(undefined,'cat',{size:'small',seed:42,generatorVersion:9});
  const draw=renderer();
  function frame(scale,persistence=true,mode='play'){
    return draw(g,{scale,mode,persistence,managed:true},512,288).data.slice();
  }
  return {g,frame};
}

test('#281 · save failure is visible on the surface, in rooms and on pause until recovery',()=>{
  const {g,frame}=scene();
  for(const room of [0,126,130,132,137]){
    if(room)g.expedition={portal:{room},x:-176,y:0,vy:0,grounded:true};
    for(const scale of [80,90,100]){
      const normal=frame(scale);
      assert.notDeepEqual(frame(scale,false),normal);
      assert.deepEqual(frame(scale),normal);
      assert.notDeepEqual(frame(scale,false,'help'),frame(scale,true,'help'));
    }
  }
});

test('#282 · expedition headings and prompts scale independently of the scene',()=>{
  const {g,frame}=scene();
  for(const room of [126,130,132,137]){
    g.expedition={portal:{room},x:-176,y:0,vy:0,grounded:true};
    const normal=frame(100);
    for(const scale of [80,90]){
      const small=frame(scale);
      assert.notDeepEqual(small.subarray(0,512*42),normal.subarray(0,512*42));
      assert.notDeepEqual(small.subarray(512*250),normal.subarray(512*250));
      assert.deepEqual(small.subarray(512*45,512*250),normal.subarray(512*45,512*250));
    }
  }
});

test('#282 · the arena health bar follows the selected scale',()=>{
  const {g,frame}=scene();
  const s=g.expedition={portal:{biome:'valley',color:'red'},x:-40,y:0,grounded:true,vy:0};
  restoreFight(s,{hp:10},g);
  for(const scale of [80,90,100]){
    const pixels=frame(scale);
    const y=Math.round(48*scale/100);
    const n=pixels.subarray(y*512,(y+1)*512).filter(v=>v===c('251729')).length;
    assert.ok(Math.abs(n-184*scale/100)<=2,[scale,n].join(' '));
  }
});

test('#281 #282 · pausing a room shows the save warning only inside the pause panel',()=>{
  const {g,frame}=scene();
  g.expedition={portal:{room:126},x:-176,y:0,vy:0,grounded:true};
  for(const scale of [80,90,100]){
    const normal=frame(scale,true,'help'),failed=frame(scale,false,'help');
    assert.ok(normal.some((v,i)=>failed[i]!==v));
    assert.ok(normal.subarray(0,512*26).every((v,i)=>failed[i]===v));
  }
});
