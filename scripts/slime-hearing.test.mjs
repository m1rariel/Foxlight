import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, tick, STEP} from '../game/world.js';
import {materialAt} from '../game/grid.js';

// Flat terrain isolates hearing from the valley's ledges.
function setup({x=600,heroX=710,shadow=0}={}) {
  const g=createGame(), m=g.slimes[3];
  g.map={...g.map,ground:()=>208,baseAt:(_x,y)=>y>=208?'dirt':null};
  g.slimes=[m];
  Object.assign(m,{x,home:x,y:208,phase:0,grounded:true,vy:0,dir:-1});
  Object.assign(g.h,{x:heroX,y:208,grounded:true,vx:0,vy:0,inv:100,shadow});
  return {g,m};
}
function run(g,frames) { for(let i=0;i<frames;i++) tick(g,STEP); }
function step(g) {
  Object.assign(g.h,{stride:0.49,vx:140});
  tick(g,STEP,{right:true});
  assert.ok(g.sounds.includes('step'));
}
function land(g) {
  Object.assign(g.h,{y:207,grounded:false,vy:150});
  tick(g,STEP);
  assert.ok(g.sounds.includes('land'));
}
function dig(g,x=720,y=208) {
  g.h.tool=1;
  tick(g,STEP,{block:{x,y,place:false}});
  run(g,100);
}
const heardX=m=>m.heard?.x??null;

for(const [name,noise] of [['running',step],['landing',land]]) {
  test(`${name} beyond attack range turns the slime toward a temporary target`,()=>{
    const {g,m}=setup();
    noise(g);
    assert.equal(heardX(m),g.h.x);
    assert.equal(m.dir,1);
    assert.equal(m.warning,false);
    run(g,140);
    assert.equal(m.attacking,false);
    assert.ok(m.x>600,'peaceful hop toward the sound');
    run(g,300);
    assert.equal(heardX(m),null,'temporary target expires');
  });
  for(const options of [{heroX:740},{shadow:4},{x:144,heroX:254}]) {
    test(`${name} ignored for ${JSON.stringify(options)}`,()=>{
      const {g,m}=setup(options);
      noise(g);
      assert.equal(heardX(m),null);
      assert.equal(m.warning,false);
    });
  }
}

test('successful pick mining is heard from the block centre within 128 px',()=>{
  const {g,m}=setup({x:608});
  dig(g);
  assert.equal(materialAt(g.grid,720,208,'front',g.map.baseAt),null);
  assert.ok(g.sounds.includes('mine'));
  assert.equal(heardX(m),728);
  assert.equal(m.dir,1);
  assert.equal(m.warning,false);
});

test('successful mining outside 128 px does not alert the slime',()=>{
  const {g,m}=setup({x:599});
  dig(g);
  assert.equal(materialAt(g.grid,720,208,'front',g.map.baseAt),null);
  assert.equal(heardX(m),null);
});

for(const options of [{shadow:4},{x:144,heroX:254}]) {
  test(`successful mining ignored for ${JSON.stringify(options)}`,()=>{
    const {g,m}=setup(options), x=options.x===144?256:720;
    dig(g,x);
    assert.equal(materialAt(g.grid,x,208,'front',g.map.baseAt),null);
    assert.equal(heardX(m),null);
  });
}

for(const [x,y] of [[720,160],[900,208]]) {
  test(`unsuccessful pick action at ${x},${y} produces no hearing target`,()=>{
    const {g,m}=setup();
    const before=materialAt(g.grid,x,y,'front',g.map.baseAt);
    dig(g,x,y);
    assert.equal(materialAt(g.grid,x,y,'front',g.map.baseAt),before);
    assert.equal(heardX(m),null);
    assert.equal(g.sounds.includes('mine'),false);
  });
}

test('landing is heard at exactly 128 px from the slime feet',()=>{
  const {g,m}=setup({x:582});
  land(g);
  assert.equal(heardX(m),710);
});

test('a quiet player outside attack range produces no hearing target',()=>{
  const {g,m}=setup();
  run(g,140);
  assert.equal(heardX(m),null);
  assert.equal(m.x,600);
  assert.equal(m.attacking,false);
});
