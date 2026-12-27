import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { addStock } from '../game/inventory.js';
import { editBlock } from '../game/terrain.js';
import { doorAt } from '../game/house.js';
import { session } from '../game/session.js';
import { viewport } from '../game/viewport.js';
import { W,H } from '../game/art.js';

function world() {
  const g=createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9});
  Object.assign(g.h,{x:256,y:208,grounded:true});
  g.used=true;
  addStock(g,'door',1);
  assert.ok(editBlock(g,{x:288,y:192,material:'doorBottom',place:true}));
  return g;
}

function play(g) {
  const files=new Map([['foxlight.world.v2',JSON.stringify(snapshot(g))]]);
  const storage={probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)};
  const app=session({storage,sound:{enable(){},play(){}}});
  const cam=viewport(g);
  let now=0;
  function frames(n=1) {for(let i=0;i<n;i++) app.frame(now+=80,W,H);}
  frames();
  assert.equal(app.status().mode,'play');
  function key(k,ch='') {app.keyDown(k,ch);app.release(k);frames();}
  function click(x,y,right=false) {app.pointerDown(0,x,y,right,false);app.release(0);frames();}
  function button(id) {
    for(let y=0;y<H;y+=6) for(let x=0;x<W;x+=6)
      if(app.point(x,y)?.id===id) return click(x,y);
    assert.fail('missing '+id+' in '+app.status().mode);
  }
  function load() {
    app.save();
    return createGame(JSON.parse(files.get('foxlight.world.v2')));
  }
  return {key,button,frames,load,at:(x,y)=>click(x-cam.x,y-cam.y),mode:()=>app.status().mode};
}

test('Equal connects lever to top half, E opens door across sessions',()=>{
  const a=play(world());
  a.key('Equal');
  assert.equal(a.mode(),'circuit');
  a.at(248,200);
  a.button('wire');
  a.at(248,200);
  a.at(296,184);
  a.button('done');
  assert.equal(a.mode(),'play');
  const saved=a.load();
  assert.equal(saved.circuit.links.length,1);
  const b=play(saved);
  b.key('KeyE');
  b.frames(12);
  assert.ok(doorAt(b.load(),288,192)?.open);
});

test('Equal accepts an installed machine or chest without a door',()=>{
  for (const item of ['chest','furnace','tank','pump']) {
    const g=createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9});
    g.used=true;
    Object.assign(g.h,{x:256,y:208,grounded:true});
    if (item==='chest') g.chests.push({id:1,x:280,y:208,slots:[]});
    else if (item==='furnace') g.stations.push({item,x:280,y:208});
    else g.decor.push({item,x:224,y:192});
    const a=play(g);
    a.key('Equal');
    assert.equal(a.mode(),'circuit',item);
    a.button(({chest:'sorter',tank:'water'})[item] ?? item);
    a.at(item==='tank'||item==='pump'?232:280,200);
    a.button('done');
    assert.equal(a.mode(),'play');
    assert.equal(a.load().circuit.nodes.length,1,item);
  }
});
