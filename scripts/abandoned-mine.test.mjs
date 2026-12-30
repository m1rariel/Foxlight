import {walk} from './material-route.mjs';
import {act} from './route-actions.mjs';
import {session} from '../game/session.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, tick, snapshot, STEP, promptFor} from '../game/world.js';
import {portalPrompt} from '../game/portal.js';
import {blocked,vertical} from '../game/terrain.js';
import {place} from '../game/grid.js';
import {reachDungeonRoom} from './dungeon-travel.mjs';

const scene=(seed=42,size='small',generatorVersion=9)=>createGame(undefined,'fox',{seed,size,generatorVersion});
const gate=g=>g.gates.find(p=>p.room===126);
const use=g=>tick(g,STEP,{press:true,use:true});
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function run(g,count,input={}) {
  for(let i=0;i<count;i++) tick(g,STEP,input);
}
function enter() {
  const g=scene(), p=gate(g);
  Object.assign(g.h,{x:p.x,y:p.y,grounded:true});
  assert.match(promptFor(g).label,/Заброшенная шахта.*без ключа/);
  use(g);
  assert.equal(g.expedition.portal,p);
  reachDungeonRoom(g);
  run(g,48,{right:true});
  assert.match(portalPrompt(g),/Сесть/);
  use(g);
  assert.ok(g.expedition.riding);
  return g;
}
function exit(g) {
  for(let i=0;i<400 && g.expedition.x>-176;i++)tick(g,STEP,{left:true});
  assert.match(portalPrompt(g),/Вернуться/);
  use(g);
  assert.equal(g.expedition,null);
  assert.equal(g.h.x,gate(g).x);
  assert.equal(g.h.y,gate(g).y);
  assert.equal(g.coins,0);
  assert.ok(!g.greenPortal.claimed);
}

test('green mine gate stands alone on crystal ground and never changes an old gate list',()=>{
  for (const size of ['small','medium','large']) for(const version of [8,9]) {
    const g=scene(42,size,version), p=gate(g);
    assert.equal(g.map.biomeAt(p.x,p.y-1),'crystal');
    assert.ok(!blocked(g,p.x,p.y) && vertical(g,p,p.y)===p.y);
    assert.ok(g.gates.every(q=>q===p || Math.hypot(p.x-q.x,p.y-q.y)>=72));
    const old=snapshot(g);
    old.gates=old.gates.filter(q=>q.room!==126);
    assert.deepEqual(createGame(old).gates,old.gates);
  }
});

test('ride to the adit, resume in motion, return by cart and revisit',()=>{
  let g=enter();
  run(g,110);
  const before=g.expedition;
  assert.ok(before.cart>-120 && before.cart<168 && before.speed>0);
  g=reload(g);
  assert.ok(g.expedition.riding);
  assert.equal(g.expedition.x,before.cart);
  assert.equal(g.expedition.speed,before.speed);
  run(g,300);
  assert.ok(g.expedition.roomSeen);
  assert.equal(g.expedition.cart,168);
  assert.match(portalPrompt(g),/Дальняя штольня/);
  use(g);
  run(g,320);
  assert.equal(g.expedition.cart,-120);
  assert.equal(g.expedition.speed,0);
  exit(g);
  use(g);
  reachDungeonRoom(g);
  assert.equal(g.expedition.cart,-120);
  exit(g);
});

test('early exit brakes the cart, player can jump and walk back or ride from the stop',()=>{
  for(const ride of [true,false]) {
    let g=enter();
    run(g,122);
    use(g);
    const stop=g.expedition.x;
    assert.ok(stop>-120 && stop<168);
    assert.ok(!g.expedition.riding);
    g=reload(g);
    run(g,20);
    assert.equal(g.expedition.cart,stop);
    if(ride) {
      use(g);
      run(g,230);
      assert.equal(g.expedition.cart,-120);
    } else {
      tick(g,STEP,{jump:true});
      assert.ok(g.expedition.y<0);
      run(g,120);
    }
    exit(g);
  }
});

test('blocked mine return uses a safe adjacent tile and invalid ride data cannot strand the hero',()=>{
  const g=enter(), p=gate(g);
  assert.ok(place(g.grid,p.x,p.y-16,'stone','front',g.map.baseAt));
  const save=snapshot(g);
  Object.assign(save.greenPortal.inside,{cart:500,riding:true,speed:1e20,x:-176});
  const next=createGame(save);
  assert.equal(next.expedition.riding,false);
  assert.equal(next.expedition.cart,-120);
  use(next);
  assert.equal(next.expedition,null);
  assert.ok(!blocked(next,next.h.x,next.h.y));
  assert.equal(vertical(next,next.h,next.h.y),next.h.y);
  assert.notEqual(next.h.y+','+next.h.x,p.y+','+p.x);
});

test('v9 small/7: run from spawn, dig down to the entrance and complete the round trip',()=>{
  const g=scene(7),p=gate(g);
  walk(g,p.x);
  for(let i=0;i<100 && g.h.y<p.y;i++) {
    assert.ok(g.h.grounded && g.h.hp>0 && !g.respawn);
    act(g,p.x,g.h.y);
  }
  assert.match(promptFor(g).label,/Заброшенная шахта/);
  use(g);
  reachDungeonRoom(g);
  run(g,48,{right:true});
  use(g);
  run(g,320);
  assert.equal(g.expedition.cart,168);
  assert.ok(g.expedition.roomSeen);
  exit(g);
  assert.ok(g.h.hp>0 && !g.respawn);
});

test('keyboard boarding, save mid-ride, right-click dismount and exit in a fresh session',()=>{
  const g=scene();
  Object.assign(g.h,{x:gate(g).x,y:gate(g).y,grounded:true});
  const key='foxlight.world.v2',files=new Map([[key,JSON.stringify(snapshot(g))]]);
  const storage={probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)};
  let state;
  const open=()=>session({storage,sound:{enable(){},play(){}},draw(game){state=game;return {bytes:[]};}});
  let now=0, app=open();
  const frame=(ms=40)=>app.frame(now+=ms,512,288);
  const hold=(key,count)=>{
    app.keyDown(key);
    for(let i=0;i<count;i++) frame();
    app.release(key);
    frame();
  };
  const inside=()=>JSON.parse(files.get(key)).greenPortal.inside;
  frame();
  hold('KeyE',1);
  assert.equal(inside().id,126);
  const held=new Set();
  reachDungeonRoom(state,input=>{
    for(const [action,code] of [['right','KeyD'],['jump','Space'],['use','KeyE']]){
      if(input[action] && !held.has(code)){
        app.keyDown(code);
        held.add(code);
      }else if(!input[action] && held.delete(code))app.release(code);
    }
    frame(1000*STEP);
  });
  app.release('KeyE');
  hold('KeyD',10);
  hold('KeyE',15);
  app.save();
  assert.ok(inside().riding && inside().cart>-120 && inside().cart<168);
  app=open();
  frame();
  app.pointerDown(0,280,180,true,false);
  app.release(0);
  frame();
  app.save();
  const stop=inside();
  assert.equal(stop.riding,false);
  hold('KeyA',Math.round((stop.x+176)/5.6));
  hold('KeyE',1);
  assert.equal(inside(),undefined);
});
