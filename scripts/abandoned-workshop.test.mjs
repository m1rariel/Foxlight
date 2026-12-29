import test from 'node:test';
import assert from 'node:assert/strict';
import { abandonedWorkshop, paintAbandonedWorkshop } from '../game/abandoned-workshop.js';
import { Screen, c } from '../game/art.js';
import { GENERATOR_VERSION, SIZES } from '../game/generator.js';
import { stockCount } from '../game/inventory.js';
import { buildWorkshopSupplies, use } from './workshop-house-route.mjs';
import { blocked, solid } from '../game/terrain.js';
import { createGame, fires, snapshot } from '../game/world.js';

test('the ruined workshop has a clear, dry approach on the eastern valley shelf', () => {
  for (const size of Object.keys(SIZES)) for (const seed of [0,42,999999]) {
    const g = createGame(undefined,'fox',{size,seed,generatorVersion:GENERATOR_VERSION});
    const site = abandonedWorkshop(g);
    assert.ok(site && site.x>900);
    const {x,y} = site;
    for (let u=x-24; u<=x+24; u+=8) {
      assert.equal(g.map.biomeAt(u,y-1),'valley');
      assert.equal(blocked(g,u,y),false);
      assert.ok(solid(g,u,y));
    }
    for (const p of [...g.nodes,...g.workshopSites])
      assert.ok(Math.hypot(p.x-x,p.y-y)>30);
    assert.ok(fires.every(u=>Math.abs(u-x)>30));
  }
});

test('the workshop stays put on reload and is absent in worlds without biomes', () => {
  assert.equal(abandonedWorkshop(createGame()),null);
  for (let generatorVersion=1; generatorVersion<=GENERATOR_VERSION; generatorVersion++) {
    const g = createGame(undefined,'fox',{size:'small',seed:42,generatorVersion});
    const site = abandonedWorkshop(g);
    if (generatorVersion<3) assert.equal(site,null);
    else {
      assert.ok(site);
      assert.deepEqual(abandonedWorkshop(createGame(snapshot(g))),site);
    }
  }
});

test('the workshop animates, unrolls the plans and reveals low windows, and respects the camera', () => {
  const g = {recipeSites:{abandoned:{x:1072,y:208}},knownRecipes:new Set()};
  function frame(t,cam=1032,offsetY=-144) {
    const b = new Screen(80,72);
    b.offsetY = offsetY;
    g.t = t;
    paintAbandonedWorkshop(b,g,cam);
    return b.data;
  }
  const first = frame(0);
  assert.ok(first.includes(c('f3cd94')) && first.includes(c('ad3944')));
  assert.ok(!first.includes(c('ffec87')));
  assert.notDeepEqual(frame(.5),first);
  const pixel = (data,u,v) => data[(64+v)*80+40+u];
  assert.equal(pixel(first,-14,-5),c('ffda86'));
  g.modelLadder = true;
  assert.ok(!frame(0).includes(c('ffda86')));
  g.knownRecipes=new Set(['R136','R137','R138','R139','R152','R171']);
  g.villageFx = {type:'abandoned',start:2};
  const lifting = frame(2.5);
  assert.equal(pixel(lifting,10,-34),c('e06c4a'));
  assert.equal(pixel(lifting,17,-19),c('ffda86'));
  assert.ok(frame(2).includes(c('ad3944')));
  const complete = frame(3);
  assert.ok(lifting.filter(p=>p===c('e2ffff')).length < complete.filter(p=>p===c('e2ffff')).length);
  delete g.villageFx;
  assert.deepEqual(complete,frame(3));
  const studied = frame(0);
  assert.ok(studied.includes(c('e2ffff')) && !studied.includes(c('ad3944')));
  assert.equal(studied.filter(pixel=>pixel===c('ffec87')).length,8);
  for (const u of [6,12]) assert.equal(studied[(64-17)*80+40+u],c('ffec87'));
  assert.notDeepEqual(studied,frame(.5));
  assert.ok(!frame(0,0).some(Boolean));
  assert.ok(!frame(0,1032,0).some(Boolean));
  g.recipeSites.abandoned = null;
  assert.ok(!frame(0).some(Boolean));
});


test('complete the model, collect all materials through game input and craft six parts that survive loading',()=>{
  const g=buildWorkshopSupplies();
  assert.deepEqual(['window','door','ladder','slope','roof','platform']
    .map(item=>stockCount(g,item)),[1,1,3,2,4,4]);
  assert.equal(stockCount(g,'brick'),1);
  assert.ok(!g.knownRecipes.has('R038'));
});

test('a partial set of blueprints never locks the missing plans away',()=>{
  const mapSpec={size:'small',seed:42,generatorVersion:GENERATOR_VERSION};
  const main=createGame(undefined,'fox',mapSpec);
  const {x,y}=main.recipeSites.abandoned;
  const g=createGame({...snapshot(main),x:x+10,y,knownRecipes:['R136','R137','R138','R139','R171'],modelLadder:true});
  use(g,'abandoned');
  assert.ok(g.newRecipes.has('R152'));
  assert.ok(!g.modelLadder);
});
