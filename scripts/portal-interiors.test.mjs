import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { drawGreenPortal, drawStoneCave } from '../game/portal-art.js';
import { drawRealm } from '../game/boss-art.js';
import { drawTrailRoom } from '../game/trail-rooms.js';
import { drawFortress } from '../game/ice-fortress.js';
import { drawPlatformRoom } from '../game/platform-rooms.js';

test('#555 · все цвета сохраняют движение внутри проёма и разные ядра',()=>{
  const cores=new Set();
  for(const color of [undefined,'blue','purple','red','gold','black']) {
    const frames=[0,.75].map(t=>{
      const b=new Screen(64,64);
      drawGreenPortal(b,32,58,t,color);
      return b.data.slice(32*64+25,32*64+40);
    });
    assert.notDeepEqual(...frames);
    cores.add(frames[0].join());
  }
  assert.equal(cores.size,6);
});

test('#555 · в высоком окне под основанием не открывается второй горизонт',()=>{
  for(const room of [130,134,135,137]) {
    const b=new Screen(721,405);
    drawPlatformRoom(b,{portal:{room}},0);
    const bottom=b.data.subarray((Math.floor(b.h/2)+64+112)*b.w);
    assert.equal(new Set(bottom).size,1);
    assert.equal(bottom[0]>>>24,255);
  }
});

test('#555 · смена локации, фазы и размеров не оставляет предыдущий фон',()=>{
  const scenes=[];
  for(const color of [undefined,'blue','purple','gold','black'])
    scenes.push(b=>drawStoneCave(b,1,false,color));
  for(const room of [127,128,129,130,131,132,133,134,135,136,137]) {
    const draw=[130,134,135,137].includes(room)?drawPlatformRoom:drawTrailRoom;
    scenes.push(b=>room===132?drawFortress(b,1):draw(b,{portal:{room}},1));
  }
  for(const id of ['valley','jungle','mushroom','desert','crystal','frost','depths','sky']) {
    scenes.push(b=>drawRealm(b,id,1,1));
    if(id==='sky'||id==='crystal')scenes.push(b=>drawRealm(b,id,1,2));
  }
  const render=(draw,w=512,h=288)=>{
    const b=new Screen(w,h);
    draw(b);
    assert.ok(b.data.every(p=>p>>>24===255));
    const pixels=[];
    for(let y=42;y<145;y+=5)for(let x=80;x<430;x+=7)pixels.push(b.data[y*w+x]);
    return pixels.join();
  };
  const views=scenes.map(draw=>render(draw));
  assert.equal(new Set(views).size,scenes.length);
  scenes.forEach(draw=>render(draw,721,405));
  assert.deepEqual(scenes.map(draw=>render(draw)),views);
});
