import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,STEP,tick,promptFor,snapshot} from '../game/world.js';
import {place} from '../game/grid.js';
import {blocked,vertical} from '../game/terrain.js';
import {session} from '../game/session.js';
const scene=(seed=42,size='small')=>{
  const g=createGame(undefined,'fox',{seed,size,generatorVersion:8});
  g.used=true;
  const {x,y}=g.greenPortal;
  Object.assign(g.h,{x,y,grounded:true});
  return g;
};
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const use=g=>tick(g,STEP,{press:true,use:true});
const cross=(g,key)=>{for(let i=0;i<295;i++)tick(g,STEP,{[key]:true});};
test('new worlds have a free portal at the first ruins, old maps stay unchanged',()=>{
  for(const size of ['small','medium','large'])for(const seed of [1,42,147,999999]){
    const g=scene(seed,size),p=g.greenPortal;
    assert.ok(Math.abs(p.x-g.recipeSites.cache.x)<=80);
    assert.ok(!blocked(g,p.x,p.y));
    assert.equal(vertical(g,p,p.y),p.y);
    assert.match(promptFor(g).label,/Каменная пещера.*без ключа/);
    const save=snapshot(g);
    delete save.greenPortal;
    assert.ok(!createGame(save).greenPortal);
  }
});
test('resume inside, collect coins and golden key once, leave and revisit',()=>{
  let g=scene();
  use(g);
  const clock=g.clock;
  cross(g,'right');
  assert.equal(g.clock,clock);
  g=reload(g);
  assert.ok(g.expedition.x>150);
  use(g);
  assert.equal(g.coins,10);
  g=reload(g);
  assert.ok(g.greenPortal.claimed);
  use(g);
  cross(g,'left');
  use(g);
  assert.ok(!g.expedition);
  assert.equal(g.h.x,g.greenPortal.x);
  assert.equal(g.h.y,g.greenPortal.y);
  use(g);
  cross(g,'right');
  use(g);
  assert.equal(g.coins,10);
});
test('obstructed return lands on a closest free supported cell',()=>{
  let g=scene();
  use(g);
  const p=g.greenPortal;
  assert.ok(place(g.grid,p.x,p.y-16,'stone','front',g.map.baseAt));
  g=reload(g);
  use(g);
  assert.ok(!g.expedition);
  assert.equal(Math.hypot(g.h.x-p.x,g.h.y-p.y),16);
  assert.ok(!blocked(g,g.h.x,g.h.y));
  assert.equal(vertical(g,g.h,g.h.y),g.h.y);
});
test('session E saves entry and exit immediately and isolates cave controls',()=>{
  const key='foxlight.world.v2',files=new Map([[key,JSON.stringify(snapshot(scene()))],['foxlight.active',key]]);
  const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{enable(){},play(){}}});
  let now=1;
  const frame=()=>play.frame(now+=40,512,288);
  const press=k=>{play.keyDown(k);frame();play.release(k);frame();};
  frame();press('KeyE');
  assert.ok(JSON.parse(files.get(key)).greenPortal.inside);
  press('KeyN');press('KeyB');press('KeyL');
  assert.equal(play.status().mode,'play');
  press('Escape');press('Escape');press('KeyE');
  assert.ok(!JSON.parse(files.get(key)).greenPortal.inside);
});
