import { bronzePick } from './pickaxe-route.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, promptFor, STEP, dark } from '../game/world.js';
import { stockCount } from '../game/inventory.js';
import { materialAt } from '../game/grid.js';
import { renderer } from '../game/render.js';
import { houseTile } from '../game/house-art.js';
import { run, walk, act, craft, logs } from './material-route.mjs';

const reload = g => createGame(JSON.parse(JSON.stringify(snapshot(g))));
const at = (g,x,y) => materialAt(g.grid,x,y,'front',g.map.baseAt);
const plans = ['R136','R137','R138','R139','R152','R171'];

function use(g,type) {
  assert.equal(promptFor(g)?.type,type);
  run(g,1,{press:true,use:true});
  run(g,90);
}

function travel(g,x) {
  for(let i=0;i<9000 && Math.abs(g.h.x-x)>10;i++)
    run(g,1,{left:g.h.x>x,right:g.h.x<x,jump:g.h.grounded,slash:true});
  run(g,100,{slash:true});
  assert.ok(Math.abs(g.h.x-x)<16);
}

function gather(g) {
  const sand = g.workshopSites.find(s=>s.item==='sand');
  travel(g,sand.x);
  for(let i=0;i<2;i++) {
    if(i) run(g,53/STEP,{slash:true});
    run(g,100);
    assert.equal(promptFor(g)?.entity,sand);
    use(g,'workshop');
  }
  assert.equal(stockCount(g,'sand'),2);
  travel(g,32);
  logs(g,39);
}

function mine(g) {
  for(let floor=0;floor<70 && stockCount(g,'ironOre')<14;floor++) {
    const y=g.h.y;
    if(y>=640) for(const row of [y-16,y]) for(const dx of [-16,-32,16,32]) {
      if(at(g,264+dx,row)) act(g,264+dx,row);
    }
    // The fourteenth ore is beyond pickaxe reach from the shaft.
    if(y===672) {
      act(g,264,y);
      walk(g,248);
      act(g,216,656);
      walk(g,264);
      continue;
    }
    if(stockCount(g,'ironOre')>=14) break;
    act(g,264,y);
  }
  assert.ok(stockCount(g,'ironOre')>=14,String(stockCount(g,'ironOre')));
  for(let i=0;g.h.y>208 && i<100;i++) act(g,264,g.h.y-16,'stone',true);
  assert.equal(g.h.y,208);
}

test('v7 small/42: restore the model, gather supplies and build a house that survives loading',()=>{
  let g=createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:7});
  const x=g.recipeSites.abandoned.x;
  walk(g,x+10);
  use(g,'abandoned');
  walk(g,x-14);
  use(g,'modelLadder');
  g=reload(g);
  assert.ok(g.modelLadder && plans.every(id=>!g.knownRecipes.has(id)));
  walk(g,x+10);
  use(g,'abandoned');
  g=reload(g);
  assert.ok(!g.modelLadder && plans.every(id=>g.knownRecipes.has(id)));
  gather(g);
  walk(g,264);
  craft(g,'R001',true);
  bronzePick(g);
  mine(g);
  for(let i=0;i<7;i++) craft(g,'R014');
  craft(g,'R032');
  craft(g,'R034');
  walk(g,272);
  run(g,1,{right:true});
  run(g,20);
  craft(g,'R004',true);
  craft(g,'R035');
  for(let i=0;i<7;i++) craft(g,'R030');
  walk(g,256);
  run(g,1,{left:true});
  run(g,20);
  craft(g,'R005',true);

  for(const id of plans) craft(g,id);
  assert.equal(stockCount(g,'wood'),0);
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
  travel(g,344);
  walk(g,344);
  run(g,300,{slash:true});
  run(g,90);
  act(g,320,192,'doorBottom');
  for(const y of [160,176,192]) act(g,352,y,'ladder');
  for(const x of [320,336,352]) act(g,x,144,'platform');
  walk(g,360);
  act(g,384,176,'window');
  act(g,368,144,'platform');
  run(g,150,{up:true});
  assert.equal(g.h.y,144);
  walk(g,344);
  act(g,304,96,'slopeRight');
  walk(g,360);
  act(g,384,96,'slopeLeft');
  for(const x of [320,336,352,368]) act(g,x,96,'roof');
  run(g,150,{down:true});
  assert.equal(g.h.y,208);
  run(g,60,{left:true});
  assert.equal(g.h.x,342);
  use(g,'openDoor');
  run(g,65,{left:true});
  assert.ok(g.h.x<314);
  run(g,102,{right:true});
  assert.ok(g.h.x>342);
  // Leave the facade clear of the hero and wait out the night tint.
  // Keep the camera at the same inspection point regardless of athletics level.
  walk(g,200);
  run(g,100);
  for(let i=0;i<288/STEP && dark(g)>0;i++) run(g,1);
  g=reload(g);
  assert.equal(dark(g),0);
  assert.equal(at(g,320,192),'openDoorBottom');
  assert.equal(at(g,320,176),'openDoorTop');
  for(const y of [160,176,192]) assert.equal(at(g,352,y),'ladder');
  for(const x of [320,336,352,368]) assert.equal(at(g,x,144),'platform');
  const app={mode:'play',px:-1,py:-1};
  const b=renderer()(g,app);
  const visible = [
    [304,96,'slopeRight'],[384,96,'slopeLeft'],[384,176,'window'],
    ...[320,336,352,368].map(x=>[x,96,'roof']),
  ];
  for(const [x,y,part] of visible) {
    assert.equal(at(g,x,y),part);
    const tile=houseTile(part);
    let same=0;
    for(let i=0;i<256;i++) {
      const pixel=b.data[(y+app.viewTop+Math.floor(i/16))*b.w+x-app.cam+i%16];
      if(tile.data[i] && pixel===tile.data[i]) same++;
    }
    // Allow a few ambient motes to cross an otherwise intact silhouette.
    const opaque=tile.data.filter(Boolean).length;
    assert.ok(same>=opaque-4,part+' at '+x+','+y+': '+same+'/'+opaque);
  }
});
