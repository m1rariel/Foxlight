import assert from 'node:assert/strict';
import test from 'node:test';
import { c } from '../game/art.js';
import { dawnThread, yesterdayLight } from '../game/ancient-items.js';
import { arenaFloor, bossX } from '../game/boss-fight.js';
import { editPack } from '../game/pack-controls.js';
import { renderer } from '../game/render.js';
import { createGame, snapshot, STEP, tick } from '../game/world.js';

const spec={seed:42,size:'small',generatorVersion:9};
const use={press:true,use:true};
const draw=renderer();
function run(g,frames,input) {
  for(let i=0;i<frames;i++)tick(g,STEP,input);
}
function position(s,x) {
  Object.assign(s,{x,y:arenaFloor(s.portal.biome,x,s.boss?.phase??1),vy:0,grounded:true});
}
function approach(item,id) {
  const g=createGame(undefined,'fox',spec);
  const app={mode:'pack'},slot=g.pack.cells.indexOf(null);
  g.pack.cells[slot]={item,count:1,instanceId:'test:'+item,rarity:6};
  editPack(g,app,'cell:'+slot);
  assert.ok(editPack(g,app,'wear:mainHand'));
  Object.assign(g,{lit:true,knowsSpark:true,grimoire:true,knowsIce:true,knowsBarrier:true,combatSeed:1});
  const portal=g.gates.find(p=>p.biome===id);
  Object.assign(g.h,{x:portal.x,y:portal.y,grounded:true});
  g.miniWins.add(id);
  return g;
}
function begin(g) {
  tick(g,STEP,use);
  const s=g.expedition;
  assert.ok(s);
  position(s,-96);
  tick(g,STEP,use);
  assert.ok(s.boss.intro>1);
  run(g,170);
  return s;
}
function swing(g) {
  tick(g,STEP,{slash:true});
  for(let i=0;g.h.action && i<180;i++)tick(g,STEP);
  assert.equal(g.h.action,null);
}
function charge(g) {
  run(g,84,{charge:true});
  assert.equal(g.h.charge,.7);
  tick(g,STEP);
  assert.ok(g.h.action?.heavy);
  run(g,23);
}
function painted(g,color) {
  return draw(g,{mode:'play'},512,288).data.includes(c(color));
}

for(const [x,reaches] of [[70,true],[69,false]]) {
  test('#106 · арена Долины: повтор из '+x+' на границе удара',()=>{
    const g=approach(yesterdayLight,'valley'),s=begin(g);
    position(s,x);
    swing(g);swing(g);
    assert.equal(s.ancient.echo,undefined);
    swing(g);
    assert.equal(s.ancient.echo.x,x);
    assert.deepEqual(s.ancient.echo.strokes.map(a=>a.index),[1,2,3]);
    position(s,-30);
    assert.ok(painted(g,'84d9cd'));
    const before=s.boss.hp;
    charge(g);
    assert.equal(s.ancient.echo,undefined);
    assert.equal(s.ancient.replay.x,x);
    assert.ok(painted(g,'84d9cd'));
    run(g,130);
    assert.equal(s.ancient.replay,undefined);
    assert.equal(s.ancient.echo,undefined);
    assert.equal(s.boss.hp,before-(reaches?3:0));
  });
}

test('#106 · смена фазы и выход не переносят местные записи в мир или новый бой',()=>{
  const g=approach(yesterdayLight,'valley');
  g.ancient={echo:{x:2400},strokes:[{}],replay:{at:g.t}};
  const s=begin(g);
  assert.equal(g.ancient.strokes,undefined);
  assert.equal(g.ancient.replay,undefined);
  assert.equal(s.ancient,undefined);
  s.boss.hp=12;
  position(s,106);
  swing(g);swing(g);swing(g);
  assert.equal(s.boss.phase,2);
  assert.equal(s.ancient.echo.x,106);
  const loaded=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.ok(loaded.expedition?.boss);
  assert.equal(loaded.expedition.ancient,undefined);
  position(s,-176);
  tick(g,STEP,use);
  assert.equal(g.expedition,null);
  assert.equal(g.ancient.echo.x,2400);
  assert.equal(begin(g).ancient,undefined);
});

test('#107 · на арене обычный удар и заряд создают нить, замедляют босса и дают дорожку',()=>{
  const g=approach(dawnThread,'valley'),s=begin(g);
  position(s,106);
  swing(g);
  tick(g,STEP,{special:true});
  assert.equal(s.ancient.bridge,undefined);
  charge(g);
  assert.ok(s.ancient.thread);
  assert.equal(s.ancient.burst,undefined);
  position(s,76);
  assert.ok(painted(g,'ffe8a2'));
  run(g,60);
  s.boss.time=0;
  const before=s.boss.hp;
  run(g,80);
  assert.ok(s.boss.time<80*STEP);
  assert.equal(s.boss.hp,before-1);
  tick(g,STEP,{special:true});
  assert.ok(s.ancient.bridge);
  assert.equal(s.ancient.thread,undefined);
  assert.ok(painted(g,'92576f'));
});

test('#107 · заряд вне досягаемости руки всё равно взрывает готовую нить на боссе',()=>{
  const g=approach(dawnThread,'valley'),s=begin(g);
  position(s,106);
  swing(g);swing(g);
  assert.ok(s.ancient.thread);
  position(s,-30);
  // Arm the charge before the next periodic tick to isolate the explosion.
  run(g,84,{charge:true});
  const before=s.boss.hp;
  tick(g,STEP);
  run(g,23);
  assert.equal(s.ancient.thread,undefined);
  assert.equal(s.ancient.mark,undefined);
  assert.ok(s.ancient.burst?.fired);
  assert.equal(s.boss.hp,before-3);
  assert.ok(painted(g,'fff6b8'));
});

test('#107 · опора пропускает героя снизу, поддерживает сверху и отпускает по Down',()=>{
  const g=approach(dawnThread,'valley'),s=begin(g);
  s.ancient={bridge:{a:{x:-120,y:-24},b:{x:-60,y:-24},at:g.t}};
  position(s,-100);
  run(g,65,{jump:true});
  assert.ok(s.y<=-24);
  run(g,24);
  assert.equal(s.y,-24);
  assert.ok(s.grounded);
  run(g,20,{right:true});
  assert.ok(s.x>-90);
  assert.equal(s.y,-24);
  run(g,32,{down:true});
  assert.equal(s.y,0);
});
