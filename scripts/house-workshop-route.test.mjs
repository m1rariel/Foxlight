import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, promptFor, STEP, dark } from '../game/world.js';
import { materialAt } from '../game/grid.js';
import { Screen } from '../game/art.js';
import { drawDrop } from '../game/station-art.js';
import { renderer } from '../game/render.js';
import { houseTile } from '../game/house-art.js';
import { run, walk, act } from './material-route.mjs';
import { buildWorkshopSupplies, travel, use } from './workshop-house-route.mjs';

const reload = g => createGame(JSON.parse(JSON.stringify(snapshot(g))));
const at = (g,x,y) => materialAt(g.grid,x,y,'front',g.map.baseAt);

test('v7 small/42: build and traverse a house with all six parts crafted from the old workshop',()=>{
  let g=buildWorkshopSupplies();
  // Cross both slopes without jumping, then reuse the pair on the roof.
  walk(g,136);
  act(g,160,192,'stone');
  act(g,144,192,'slopeRight');
  for(let i=0;i<60 && g.h.x<168;i++) run(g,1,{right:true});
  assert.equal(g.h.y,192);
  act(g,176,192,'slopeLeft');
  for(let i=0;i<60 && g.h.x<200;i++) run(g,1,{right:true});
  assert.equal(g.h.y,208);
  assert.ok(g.h.x>=200);
  run(g,20);
  act(g,176,192);
  act(g,160,192);
  walk(g,168);
  act(g,144,192);
  travel(g,311);
  use(g,'fire');
  travel(g,344);
  act(g,320,192,'doorBottom');
  // Clear approaching enemies before placing the ladder without interruption.
  run(g,300,{slash:true});
  run(g,90);
  travel(g,344);
  for(const y of [160,176,192]) act(g,352,y,'ladder');
  for(const x of [320,336,352]) act(g,x,144,'platform');
  travel(g,360);
  act(g,384,176,'window');
  act(g,368,144,'platform');
  run(g,150,{up:true});
  assert.equal(g.h.y,144);
  travel(g,344);
  act(g,304,96,'slopeRight');
  travel(g,360);
  act(g,384,96,'slopeLeft');
  for(const x of [320,336,352,368]) act(g,x,96,'roof');
  run(g,150,{down:true});
  assert.equal(g.h.y,208);
  run(g,60,{left:true});
  assert.equal(g.h.x,342);
  use(g,'openDoor');
  run(g,65,{left:true});
  assert.ok(g.h.x<314);
  for(let i=0;i<180 && g.h.x<=342;i++) run(g,1,{right:true});
  assert.ok(g.h.x>342,JSON.stringify({x:g.h.x,y:g.h.y,hp:g.h.hp,door:at(g,320,192),time:g.t}));
  // Leave the facade clear of the hero and wait out the night tint.
  travel(g,190);
  run(g,100);
  for(let i=0;i<288/STEP && dark(g)>0;i++) run(g,1);
  g=reload(g);
  assert.equal(dark(g),0);
  assert.equal(at(g,320,192),'openDoorBottom');
  assert.equal(at(g,320,176),'openDoorTop');
  for(const y of [160,176,192]) assert.equal(at(g,352,y),'ladder');
  for(const x of [320,336,352,368]) assert.equal(at(g,x,144),'platform');
  const app={mode:'play',px:-1,py:-1};
  // A defeated enemy can leave a coin resting on the window. Verify both
  // the unobstructed facade and the actual composite after reload.
  const b=renderer()({...g,coinDrops:[]},app);
  const actual=renderer()(g,{...app});
  const drops=new Screen(b.w,b.h);
  for(const drop of g.coinDrops)
    drawDrop(drops,drop,Math.round(drop.x-app.cam),Math.round(drop.y)-5+app.viewTop,g.t);
  const visible = [
    [304,96,'slopeRight'],[384,96,'slopeLeft'],[384,176,'window'],
    ...[320,336,352,368].map(x=>[x,96,'roof']),
  ];
  for(const [x,y,part] of visible) {
    assert.equal(at(g,x,y),part);
    const tile=houseTile(part);
    let same=0;
    for(let i=0;i<256;i++) {
      const index=(y+app.viewTop+Math.floor(i/16))*b.w+x-app.cam+i%16;
      const pixel=b.data[index];
      assert.equal(actual.data[index],drops.data[index] || pixel,part+' composite '+i);
      if(tile.data[i] && pixel===tile.data[i]) same++;
    }
    // Allow a few ambient motes to cross an otherwise intact silhouette.
    const opaque=tile.data.filter(Boolean).length;
    assert.ok(same>=opaque-4,part+' at '+x+','+y+': '+same+'/'+opaque);
  }
});
