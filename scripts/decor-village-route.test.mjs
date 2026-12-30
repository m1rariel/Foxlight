import { bronzePick } from './pickaxe-route.mjs';
import { takeFromPack } from './held-material.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { stockCount } from '../game/inventory.js';
import { materialAt } from '../game/grid.js';
import { session } from '../game/session.js';
import { viewport } from '../game/viewport.js';
import { renderer } from '../game/render.js';
import { Screen, W, H } from '../game/art.js';
import { text } from '../game/type.js';
import { run, walk, act, craft, logs } from './material-route.mjs';
import { villageSupplies } from './village-supplies.mjs';

function makeFurniture(g) {
  // Eleven logs for pickaxes and alloys, seven for smelting, six for the sawmill and seven for fourteen planks.
  logs(g,31);
  bronzePick(g);
  walk(g,264);
  const needsOre=()=>stockCount(g,'ironOre')<14;
  for(let floor=0;floor<75 && needsOre();floor++) {
    const y=g.h.y;
    if(y>=640) for(const row of [y-16,y]) for(const d of [16,32]) for(const x of [264-d,264+d])
      if(materialAt(g.grid,x,row,'front',g.map.baseAt)) act(g,x,row);
    if(needsOre()) act(g,264,y);
  }
  assert.ok(!needsOre());
  for(let stairs=0;g.h.y>208 && stairs<100;stairs++) act(g,264,g.h.y-16,'stone',true);
  assert.equal(g.h.y,208);
  for(let i=0;i<7;i++) craft(g,'R014');
  walk(g,272);run(g,1,{right:true});run(g,20);
  craft(g,'R004',true);
  craft(g,'R035');
  walk(g,253);run(g,1,{left:true});run(g,20);
  craft(g,'R005',true);
  for(let i=0;i<7;i++) craft(g,'R030');
  for(const id of ['R161','R162','R141','R144']) craft(g,id);
  assert.deepEqual(['plank','nail'].map(k=>stockCount(g,k)),[0,0]);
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
  function right(x,y) {click(x+8-cam.x,y+8-cam.y,true);frames(8);}
  function place(item,x,y) {
    takeFromPack({key,button,load},item.split(':')[0]);
    if(item.startsWith('paint:')) button('decor:'+item);
    right(x,y);
  }
  function load() {
    app.save();
    return createGame(JSON.parse(files.get('foxlight.world.v2')));
  }
  return {key,button,right,place,load};
}

test('v9 small/42: dye bush and waypost to a painted wall, signed home and recoverable exhibits',()=>{
  const g=villageSupplies();
  assert.deepEqual(['paint','sign','berry','coal','plank'].map(k=>stockCount(g,k)),[3,1,0,0,0]);
  assert.ok(g.knownRecipes.has('R038') && g.knownRecipes.has('R154'));
  makeFurniture(g);
  for(let i=0;i<240 && g.h.x<336;i++)run(g,1,{right:true,slash:true});
  run(g,120,{slash:true});run(g,90);
  walk(g,344);
  const p=play(g);
  takeFromPack(p,'stone');
  p.button('wallLayer');
  p.right(320,160);p.right(336,160);
  const wall=p.load();
  for(const x of [320,336]) assert.equal(materialAt(wall.grid,x,160,'back',wall.map.baseAt),'stone');
  const draw=renderer(), cam=viewport(wall);
  // Freeze motion and lighting while comparing the actual composited world cells.
  function cells(finishes) {
    const frame=draw({...wall,finishes},{mode:'play',px:-1,py:-1});
    return [320,336].map(x=>{
      const pixels=[];
      for(let y=160;y<176;y++) {
        const i=(y-cam.y)*W+x-cam.x;
        pixels.push(...frame.data.subarray(i,i+16));
      }
      return pixels;
    });
  }
  let [previous,neighbor]=cells(wall.finishes);
  for(const [i,[color,texture]] of [['teal','brick'],['red','brick'],['red','boards']].entries()) {
    p.place('paint:'+color+':'+texture,320,160);
    const painted=p.load();
    assert.equal(stockCount(painted,'paint'),2-i);
    assert.deepEqual([...painted.finishes.values()],[{x:320,y:160,layer:'back',color,texture}]);
    const [current,adjacent]=cells(painted.finishes);
    assert.notDeepEqual(current,previous);
    assert.deepEqual(adjacent,neighbor);
    previous=current;
  }
  p.key('Digit2');
  p.button('wallLayer'); // Return to the front layer before interacting with exhibits.
  const furniture=[['rack',304,192],['mannequin',320,192],['table',352,192],['shelf',336,160],['sign',368,160]];
  for(const entry of furniture) p.place(...entry);
  p.right(368,160);
  const title='Лисий дом 42!';
  for(const ch of title) p.key('Text',ch);
  p.key('Enter');
  const exhibits=['sword','axe'].map(item=>g.pack.cells.find(c=>c?.item===item));
  for(const [i,stack] of exhibits.entries()) {
    p.right(304+i*16,192);
    p.button('display:'+g.pack.cells.indexOf(stack));
  }
  const saved=p.load();
  assert.deepEqual(saved.decor.map(d=>[d.item,d.x,d.y]),furniture);
  assert.equal(saved.decor[4].text,title);
  assert.deepEqual(saved.decor.slice(0,2).map(d=>d.display),exhibits);
  assert.deepEqual(cells(saved.finishes),[previous,neighbor]);
  for(const [item] of furniture) assert.equal(stockCount(saved,item),0);
  for(const stack of exhibits) assert.ok(!saved.pack.cells.some(c=>c?.instanceId===stack.instanceId));

  // Compare each loaded furnishing to the same frame without it or its exhibit.
  function footprint(decor,d) {
    const frame=draw({...saved,decor},{mode:'play',px:-1,py:-1});
    const pixels=[];
    for(let y=d.y-(d.display?16:0);y<d.y+16;y++) {
      const i=(y-cam.y)*W+d.x-cam.x;
      pixels.push(...frame.data.subarray(i,i+(d.item==='table'?32:16)));
    }
    return pixels;
  }
  for(const d of saved.decor) {
    const visible=footprint(saved.decor,d);
    assert.notDeepEqual(visible,footprint(saved.decor.filter(o=>o!==d),d),d.item);
    if(d.display) {
      const empty=saved.decor.map(o=>o===d?{...d,display:undefined}:o);
      assert.notDeepEqual(visible,footprint(empty,d),d.display.item);
    }
  }
  const frame=draw(saved,{mode:'play',px:376-cam.x,py:168-cam.y});
  const label=new Screen(W,H);
  text(label,title,376-cam.x,145-cam.y,'fff2c5',.5,1,2);
  assert.ok(label.data.some(Boolean));
  for(const [i,pixel] of label.data.entries()) if(pixel) assert.equal(frame.data[i],pixel,'hover text at '+i);

  const again=play(saved);
  for(const x of [304,320]) {again.right(x,192);again.button('decor-take');}
  const returned=again.load();
  assert.ok(returned.decor.every(d=>!d.display));
  for(const stack of exhibits)
    assert.deepEqual(returned.pack.cells.filter(c=>c?.instanceId===stack.instanceId),[stack]);
});
