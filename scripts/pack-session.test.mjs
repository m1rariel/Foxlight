import test from 'node:test';
import assert from 'node:assert/strict';
import { width } from '../game/type.js';
import { Screen, c } from '../game/art.js';
import { hud } from '../game/ui.js';
import { session } from '../game/session.js';
import { createGame, snapshot, ready, tick, STEP } from '../game/world.js';
import { bindQuick, inventoryView, quickItem } from '../game/inventory.js';
import { editPack, selectSlot } from '../game/pack-controls.js';
import { renderer } from '../game/render.js';

function launch(data) {
  const key=data.version===1?'foxlight.valley.v1':'foxlight.world.v2';
  const files=new Map([[key,JSON.stringify(data)],['foxlight.active',key]]);
  const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{enable(){},play(){}}});
  let now=1;
  const frame=()=>play.frame(now+=60);
  frame();
  function press(key) {
    play.keyDown(key);
    play.release(key);
    frame();
  }
  function click(id,secondary=false,modifiers={}) {
    for(let y=4;y<288;y+=8) for(let x=4;x<512;x+=8) {
      if(play.point(x,y)?.id!==id) continue;
      play.pointerDown(0,x,y,secondary,false,modifiers);
      play.release(0);
      frame();
      return;
    }
    assert.fail('Missing hit '+id+' in '+play.status().mode);
  }
  function read() {
    play.save();
    return JSON.parse(files.get(key));
  }
  return {play,press,click,read,advance(){for(let i=0;i<12;i++) frame();}};
}

for(const version of [1,2]) test('Backpack in save v'+version+' expands, moves and consumes through slot 10 only on success',()=>{
  const spec=version===2?{seed:147,size:'small',generatorVersion:6}:undefined;
  const legacy=snapshot(createGame(undefined,'fox',spec));
  assert.equal(legacy.inventory,undefined);
  delete legacy.hpUnit;
  const p=launch({...legacy,hp:3,fruit:2});
  p.click('pack');
  const before=p.read();
  p.click('expand');
  p.click('cell:0');
  p.press('Digit0');
  p.click('cell:0');
  p.click('cell:29');
  const saved=p.read();
  assert.equal(saved.inventory.version,3);
  assert.equal(saved.inventory.capacity,60);
  assert.deepEqual(saved.inventory.cells[29],{item:'apple',count:2});
  assert.equal(saved.inventory.cells[0],null);
  assert.deepEqual(saved.inventory.quick[9],{slot:29});
  assert.equal(saved.fruit,2);
  assert.equal(saved.clock,before.clock);
  const next=launch(saved);
  next.press('Digit0');
  next.press('KeyJ');
  next.advance();
  assert.equal(next.read().hp,100);
  assert.equal(next.read().fruit,1);
  next.click('slot9');
  next.press('KeyJ');
  next.advance();
  assert.equal(next.read().fruit,1);
  next.press('KeyB');
  next.click('slot9',true);
  next.press('Escape');
  assert.equal(next.read().inventory.quick[9],null);
});

test('All resources survive a full legacy save and remain spendable by the beacon',()=>{
  const old={...snapshot(createGame()),bag:[999,999,999,999],ore:999,rareOre:999,dirt:999};
  const p=launch(old);
  p.press('KeyB');
  p.click('cell:1');
  p.click('slot9');
  p.click('cell:1');
  p.click('cell:14');
  p.click('expand');
  p.click('pack');
  const saved=p.read(),g=createGame(saved);
  assert.equal(quickItem(g,9),'stone');
  assert.equal(inventoryView(g).cells[14].count,999);
  assert.deepEqual(saved.bag,old.bag);
  assert.deepEqual([saved.ore,saved.rareOre,saved.dirt],[999,999,999]);
  assert.ok(ready(g));
});

test('Pack cells fit the viewport and hide gameplay hit targets',()=>{
  const g=createGame(),draw=renderer(),app={mode:'pack'};
  for(const [w,h] of [[512,288],[699,320],[1024,384]]) {
    draw(g,app,w,h);
    assert.equal(app.hits.filter(hit=>hit.id.startsWith('cell:')).length,30);
    assert.equal(app.hits.filter(hit=>hit.id.startsWith('slot')).length,10);
    assert.equal(app.hits.filter(hit=>hit.id==='craft').length,1);
    for(const hit of app.hits) {
      assert.match(hit.id,/^(cell:|filter:|slot|stashMenu$|pack$|expand$|sort$|wear:|chests$|craft$)/);
      assert.ok(hit.x>=0&&hit.y>=0&&hit.x+hit.w<=w&&hit.y+hit.h<=h,hit.id);
    }
  }
});

test('Clearing a selected apple shortcut stops J from consuming it',()=>{
  const p=launch({...snapshot(createGame()),hp:3});
  p.press('Digit5');
  p.press('KeyB');
  p.click('slot4',true);
  p.press('KeyB');
  p.press('KeyJ');
  p.advance();
  assert.equal(p.read().fruit,2);
  assert.equal(p.read().hp,3);
  assert.equal(p.read().inventory.quick[4],null);
});

test('Exhausting an assigned apple or block resets the active tool and all its links',()=>{
  for (const id of ['apple','stone']) {
    const g=createGame({...snapshot(createGame()),fruit:1,hp:3,bag:[0,Number(id==='stone'),0,0]});
    const app={};
    assert.ok(bindQuick(g,9,{slot:0}));
    assert.ok(selectSlot(g,app,9));
    const input=id==='apple'?{press:true,attack:true}:{block:{x:288,y:176,place:true,material:quickItem(g,g.quickSlot)}};
    tick(g,STEP,input);
    for(let i=0;i<100;i++) tick(g,STEP);
    assert.equal(id==='apple'?g.fruit:g.bag[1],0);
    assert.equal(quickItem(g,9),null);
    assert.equal(quickItem(g,g.quickSlot),'sword');
    assert.equal(g.h.tool,0);
    assert.equal(quickItem(createGame(snapshot(g)),9),null);
  }
});

for (const version of [1,2]) test('Favorite and quick slot follow a sorted item through reload v'+version,()=>{
  const spec=version===2?{seed:147,size:'small',generatorVersion:6}:undefined;
  const initial={...snapshot(createGame(undefined,'fox',spec)),bag:[1,999,100,1],fruit:2};
  const p=launch(initial);
  p.press('KeyB');
  p.click('cell:4',false,{altKey:true});
  p.click('cell:7',false,{altKey:true});
  p.click('sort');
  const saved=p.read();
  assert.deepEqual(saved.bag,initial.bag);
  assert.equal(saved.fruit,2);
  assert.deepEqual(saved.inventory.cells[1],{item:'apple',count:2,favorite:true});
  assert.deepEqual(saved.inventory.cells[0],{item:'axe',count:1,instanceId:'starter:axe',favorite:true});
  const q=launch(saved);
  const g=createGame(q.read());
  assert.equal(quickItem(g,4),'apple');
  assert.equal(quickItem(g,2),'axe');
  assert.equal(inventoryView(g).cells[1].favorite,true);
  q.press('KeyB');
  q.click('cell:1',false,{altKey:true});
  assert.deepEqual(q.read().inventory.cells[1],{item:'apple',count:2});
});

test('Gear exposes all sixteen slots without overlapping pack or world controls',()=>{
  const draw=renderer(),g=createGame(),app={mode:'pack'};
  for (const [w,h] of [[512,288],[699,320],[1024,384]]) {
    draw(g,app,w,h);
    const slots=app.hits.filter(hit=>hit.id.startsWith('wear:'));
    assert.equal(new Set(slots.map(hit=>hit.id)).size,16);
    for(const [i,a] of app.hits.entries()){
      assert.match(a.id,/^(wear:|cell:|filter:|slot|stashMenu$|pack$|expand$|sort$|chests$|craft$)/);
      assert.ok(a.x>=0&&a.y>=0&&a.x+a.w<=w&&a.y+a.h<=h,a.id);
      for(const b of app.hits.slice(i+1))
        assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y,a.id+' overlaps '+b.id);
    }
  }
});

for(const version of [1,2]) test('Hands survive sorting, incompatible changes and world reload v'+version,()=>{
  const spec=version===2?{seed:147,size:'small',generatorVersion:6}:undefined;
  const initial=snapshot(createGame(undefined,'fox',spec));
  assert.equal(initial.gear,undefined);
  const p=launch(initial);
  p.press('KeyB');
  p.click('cell:2');
  p.click('wear:mainHand');
  p.click('cell:3');
  p.click('wear:offHand');
  p.click('cell:1');
  p.click('wear:ring1');
  p.click('sort');
  const save=p.read();
  assert.deepEqual(save.gear,{mainHand:'pickaxe',offHand:'axe'});
  const g=createGame(save);
  assert.equal(g.h.tool,1);
  assert.equal(quickItem(g,g.quickSlot),'pickaxe');
  const q=launch(save);
  q.click('pack');
  q.click('cell:' + g.pack.cells.findIndex(cell => cell?.item === 'sword'));
  q.click('wear:mainHand');
  assert.deepEqual(q.read().gear,{mainHand:'sword',offHand:'axe'});
  q.click('wear:mainHand');
  assert.deepEqual(q.read().gear,{offHand:'axe'});
  q.click('wear:offHand');
  assert.equal(q.read().gear,undefined);
});

test('Equipping and switching hands activates the actual tool without overwriting shortcuts',()=>{
  const g=createGame(),app={};
  const before=structuredClone(g.pack);
  editPack(g,app,'cell:2');
  editPack(g,app,'wear:mainHand');
  assert.equal(g.h.tool,1);
  editPack(g,app,'cell:3');
  editPack(g,app,'wear:offHand');
  assert.equal(g.h.tool,2);
  editPack(g,app,'wear:mainHand',true);
  assert.equal(g.h.tool,1);
  assert.equal(quickItem(g,g.quickSlot),'pickaxe');
  editPack(g,app,'cell:1');
  editPack(g,app,'wear:ring2');
  assert.equal(g.h.tool,1);
  assert.deepEqual(g.gear,{mainHand:'pickaxe',offHand:'axe'});
  assert.deepEqual(g.pack,before);
});

test('Chest controls fit the viewport and cannot activate hidden pack or world controls',()=>{
  const draw=renderer(),app={mode:'pack',chestOpen:true};
  const g=createGame({...snapshot(createGame()),bag:[999,999,999,999],dirt:999,ore:999,rareOre:999,fruit:99});
  for (const [w,h] of [[512,288],[699,320],[1024,384]]) {
    for(const count of [0,2,3,5]) {
      g.chests=Array.from({length:count},(_,i)=>({id:i+1,x:256+i,y:208,
        slots:Array.from({length:40},()=>({item:'stone',count:99}))}));
      g.h.x=256;
      draw(g,app,w,h);
      if(count) assert.equal(app.hits.filter(hit=>hit.id.startsWith('take:')).length,40);
      for(const [i,a] of app.hits.entries()){
        assert.match(a.id,/^(chest:|deposit:|take:|chests$|chestCraft$|stash$|stashMenu$|lootAll$|depositAll$|restock$|sortChest$|renameChest$|moveChest$|pack$)/);
        assert.ok(a.x>=0&&a.y>=0&&a.x+a.w<=w&&a.y+a.h<=h,a.id);
        for(const b of app.hits.slice(i+1))
          assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y,a.id+' overlaps '+b.id);
      }
    }
  }
});

for(const version of [1,2]) test('Chest input, favorites and remote storage after reload v'+version,()=>{
  const spec=version===2?{seed:147,size:'small',generatorVersion:6}:undefined;
  const initial=snapshot(createGame(undefined,'fox',spec));
  const chests=[240,288,800].map((x,i)=>({id:i+1,x,y:208,slots:Array(40).fill(null)}));
  for(const c of chests.slice(0,2)) for(let i=1;i<40;i++) c.slots[i]={item:'ore',count:999};
  chests[1].slots[0]={item:'stone',count:998};
  chests[1].slots[1]={item:'wood',count:504};
  chests[2].slots[0]={item:'wood',count:3};
  const p=launch({...initial,bag:[0,999,999,0],fruit:2,chests});
  p.press('KeyB');
  p.click('cell:2',false,{altKey:true});
  p.click('chests');
  p.click('chest:2');
  p.click('deposit:stone:0',true);
  p.click('take:0');
  assert.equal(p.read().chests[1].slots[0].count,999);
  p.click('take:0',true);
  p.click('deposit:stone:0');
  p.click('stash');
  const saved=p.read();
  assert.deepEqual(saved.bag,[0,0,504,0]);
  assert.equal(saved.fruit,2);
  assert.deepEqual(saved.chests[2],chests[2]);
  const q=launch(saved);
  q.press('KeyB');
  q.click('chests');
  q.click('take:0',true);
  q.click('deposit::0');
  assert.equal(q.read().bag[1],1);
  q.press('Escape');
  q.click('expand');
  q.click('chests');
  q.click('deposit:stone:0',false,{shiftKey:true});
  assert.equal(q.read().bag[1],0);
});

test('Chest controls deposit each duplicate from its own backpack slot after reload',()=>{
  const slots=[{item:'stone',count:7}];
  const initial={...snapshot(createGame()),bag:[0,999,0,0],chests:[{id:1,x:240,y:208,slots}]};
  let p=launch(initial);
  p.press('KeyB');
  p.click('cell:0',false,{altKey:true});
  p.click('chests');
  p.click('take:0',false,{shiftKey:true});
  const split=p.read();
  assert.equal(split.bag[1],1006);
  assert.deepEqual([0,1,6].map(i=>split.inventory.cells[i]),[
    {item:'stone',count:999,favorite:true},{item:'apple',count:2},{item:'stone',count:7},
  ]);
  p=launch(split);
  p.press('KeyB');
  p.click('chests');
  p.click('deposit:stone:6',true);
  p.click('take:0');
  assert.equal(p.read().inventory.cells[6].count,6);
  p.click('deposit:stone:6',false,{shiftKey:true});
  const saved=p.read();
  assert.deepEqual([0,1,6].map(i=>saved.inventory.cells[i]),[
    {item:'stone',count:999,favorite:true},{item:'apple',count:2},null,
  ]);
  assert.deepEqual(saved.chests[0].slots[0],{item:'stone',count:7});
  p.click('deposit:stone:0',false,{altKey:true});
  p.click('deposit:stone:0',false,{shiftKey:true});
  assert.deepEqual(p.read().chests[0].slots.slice(0,2),[{item:'stone',count:999},{item:'stone',count:7}]);
  assert.equal(p.read().bag[1],0);
});

test('Cycle to the fifth nearby chest and withdraw its stack',()=>{
  const chests=Array.from({length:5},(_,i)=>({id:i+1,x:256+i,y:208,slots:[]}));
  chests[4].slots.push({item:'wood',count:33});
  const p=launch({...snapshot(createGame()),chests});
  p.press('KeyB');
  p.click('chests');
  for(const id of [2,3,4,5]) p.click('chest:'+id);
  p.click('take:0',false,{shiftKey:true});
  assert.equal(p.read().bag[2],33);
  assert.equal(p.read().chests[4].slots[0],null);
  p.click('chest:1');
  p.click('chest:5');
});

for(const version of [1,2]) test('Switching tools between the rock and tree at x=418 preserves both harvests v'+version,()=>{
  const spec=version===2?{seed:147,size:'small',generatorVersion:6}:undefined;
  const p=launch({...snapshot(createGame(undefined,'fox',spec)),x:418});
  // Both targets are in reach. Use J, which acts with the selected tool.
  for(const [key,expected] of [['Digit2',[0,1,0,0]],['Digit3',[0,1,1,0]]]){
    p.press(key);
    p.play.keyDown('KeyJ');
    for(let i=0;i<3;i++) p.advance();
    p.play.release('KeyJ');
    assert.deepEqual(p.read().bag,expected);
  }
  const reloaded=createGame(launch(p.read()).read());
  assert.equal(quickItem(reloaded,1),'pickaxe');
  assert.equal(quickItem(reloaded,2),'axe');
  assert.deepEqual(reloaded.bag,[0,1,1,0]);
  for (const x of [390,447]) assert.ok(reloaded.nodes.find(n=>n.x===x).respawn>0);
});

test('A saved chest kit can be placed once and stores a resource and a workbench kit',()=>{
  const p=launch({...snapshot(createGame()),chestKits:1,workbenchKits:1});
  p.press('KeyB');
  p.click('chests');
  p.click('chestCraft');
  p.click('recipe:R002');
  p.click('placeChest');
  p.click('recipe:R002');
  p.click('placeChest');
  p.press('Escape');
  p.click('deposit:apple:0',true);
  p.click('take:0');
  p.click('deposit:workbench:1',false,{shiftKey:true});
  const saved=p.read();
  assert.equal(saved.chestKits,undefined);
  assert.equal(saved.workbenchKits,undefined);
  assert.equal(saved.chests.length,1);
  assert.equal(saved.chests[0].x,280);
  assert.equal(saved.chests[0].slots[0].count,1);
  assert.deepEqual(saved.chests[0].slots[1],{item:'workbench',count:1});
  const q=launch(saved);
  q.press('KeyB');
  q.click('chests');
  q.click('take:0',false,{shiftKey:true});
  assert.equal(q.read().fruit,2);
  q.click('take:1',false,{shiftKey:true});
  assert.equal(q.read().workbenchKits,1);
  assert.equal(q.read().chests[0].slots[1],null);
});

for (const version of [1,2]) test('R001 and R002 through pack controls, restart between making and placing v'+version,()=>{
  const spec=version===2?{seed:147,size:'small',generatorVersion:6}:undefined;
  const initial={...snapshot(createGame(undefined,'fox',spec)),x:264,bag:[1,3,10,2]};
  function workshop(save) {
    const p=launch(save);
    p.press('KeyB');
    p.click('craft');
    return p;
  }
  let p=workshop(initial);
  p.click('recipe:R002');
  p.click('makeChest');
  assert.deepEqual(p.read().bag,initial.bag);
  p.click('recipe:R001');
  p.click('makeWorkbench');
  const kit=p.read();
  assert.equal(kit.workbenchKits,1);
  assert.deepEqual(kit.bag,[1,3,6,2]);
  p=workshop(kit);
  p.click('recipe:R002');
  p.click('makeChest');
  assert.deepEqual(p.read().bag,kit.bag);
  p.click('recipe:R001');
  p.click('placeWorkbench');
  const station=p.read();
  assert.deepEqual(station.workbenches,[{x:280,y:208}]);
  assert.equal(station.workbenchKits,undefined);
  p=workshop(station);
  p.click('recipe:R002');
  p.click('makeChest');
  p.click('recipe:R002');
  p.click('makeChest');
  const made=p.read();
  assert.deepEqual(made.bag,[1,3,0,2]);
  assert.equal(made.chestKits,1);
  p=workshop(made);
  p.click('recipe:R002');
  p.click('placeChest');
  p.press('Escape');
  p.click('chests');
  p.click('deposit:stone:0',true);
  p.click('take:0');
  const loaded=launch(p.read()).read();
  assert.equal(loaded.chestKits,undefined);
  assert.deepEqual(loaded.workbenches,station.workbenches);
  assert.equal(loaded.chests[0].x,296);
  assert.deepEqual(loaded.chests[0].slots[0],{item:'stone',count:1});
  assert.deepEqual(loaded.bag,[1,2,0,2]);
});

for (const version of [1,2]) test('World clicks select the actual fixture and respect reach v'+version,()=>{
  const spec=version===2?{seed:147,size:'small',generatorVersion:6}:undefined;
  const initial={...snapshot(createGame(undefined,'fox',spec)),x:264,bag:[0,3,6,0],
    chests:[248,296,392].map((x,i)=>({x,y:208,id:i+1,slots:[]})),
    workbenches:[{x:312,y:208},{x:360,y:208}]};
  const p=launch(initial);
  function right(x,mode) {
    p.play.pointerDown(1,x-8,200,true,false);
    p.play.release(1);
    p.advance();
    assert.equal(p.play.status().mode,mode);
  }
  p.press('Digit2');
  right(392,'play');
  right(360,'play');
  right(296,'pack');
  p.click('deposit:stone:0',true);
  p.click('take:0');
  p.click('deposit:wood:1',false,{shiftKey:true});
  const saved=p.read();
  assert.equal(saved.chests[0].slots[0],null);
  assert.deepEqual(saved.chests[1].slots.slice(0,2),[{item:'stone',count:1},{item:'wood',count:6}]);
  assert.deepEqual(saved.bag,[0,2,0,0]);
  assert.deepEqual(saved.grid,initial.grid);
  p.press('Escape');
  assert.equal(p.play.status().mode,'play');
  right(312,'pack');
  p.click('recipe:R002');
  p.click('makeChest');
  const made = p.read();
  assert.equal(made.chestKits,1);
  assert.equal(made.chests[1].slots[1],null);
  assert.deepEqual(made.chests[1].slots[0],{item:'stone',count:1});
  p.click('recipe:R002');
  p.click('makeChest');
  assert.deepEqual(p.read(),made);
  p.press('Escape');
  assert.equal(p.play.status().mode,'play');
  p.press('KeyB');
  p.click('craft');
  p.press('Escape');
  p.click('chests');
  p.press('Escape');
  p.press('Escape');
  assert.equal(p.play.status().mode,'play');
});

test('Tab and B toggle the same backpack, including from storage, without unpausing menus',()=>{
  const p=launch(snapshot(createGame()));
  for (const [key,mode] of [['Tab','pack'],['Tab','play'],['KeyB','pack'],['Tab','play']]) {
    p.press(key);
    assert.equal(p.play.status().mode,mode);
  }
  p.click('pack');
  p.click('chests');
  p.press('Tab');
  assert.equal(p.play.status().mode,'play');
  p.press('Escape');
  p.press('Tab');
  assert.equal(p.play.status().mode,'help');
});

test('World colours show faintly through backpack and empty cells, while filled cells stay opaque',()=>{
  const g=createGame();
  function draw(color) {
    const b=new Screen();
    b.data.fill(c(color));
    const app={mode:'pack',px:-1,py:-1};
    hud(b,g,0,app);
    const pixel=(x,y)=>b.data[y*b.w+x]&255;
    function center(id) {
      const hit=app.hits.find(h=>h.id===id);
      return pixel(hit.x+Math.floor(hit.w/2),hit.y+Math.floor(hit.h/2));
    }
    return [pixel(25,95),center('cell:14'),center('cell:1')];
  }
  const dark=draw('000000'),light=draw('ffffff');
  for(const i of [0,1]) assert.ok(light[i]-dark[i]>=12 && light[i]-dark[i]<=40);
  assert.equal(light[2],dark[2]);
});

test('Hammer beside Sort opens hand crafting in both backpack sizes',()=>{
  const g=createGame(),app={mode:'pack'};
  const p=launch({...snapshot(g),bag:[0,0,4,0]});
  p.press('Tab');
  for(const capacity of [30,60]) {
    if(capacity===60) {
      editPack(g,app,'expand');
      p.click('expand');
    }
    for(const [w,h] of [[512,288],[699,320],[1024,384]]) {
      const b=new Screen(w,h);
      hud(b,g,0,app);
      const row=app.hits.filter(hit=>['sort','craft','expand','pack'].includes(hit.id)).sort((a,b)=>a.x-b.x);
      assert.deepEqual(row.map(hit=>hit.id),capacity===30?['sort','craft','expand','pack']:['sort','craft','pack']);
      const [sort,hammer]=row;
      assert.equal(hammer.y,sort.y);
      assert.equal(hammer.h,sort.h);
      assert.ok(row.every((hit,i)=>!i||row[i-1].x+row[i-1].w<=hit.x));
      assert.ok(b.data.some((pixel,i)=>pixel===c('c5e1ed') && i%w>=hammer.x && i%w<hammer.x+hammer.w &&
        Math.floor(i/w)>=hammer.y && Math.floor(i/w)<hammer.y+hammer.h));
    }
    assert.equal(p.play.point(267,capacity===30?188:227)?.id,undefined);
    p.click('craft');
    if(capacity===60) {
      p.click('recipe:R001');
      p.click('makeWorkbench');
      assert.equal(p.read().workbenchKits,1);
    }
    p.press('Escape');
    assert.equal(p.play.status().mode,'pack');
  }
});

test('Chest page two transfers the actual last backpack stack without disturbing page one',()=>{
  const p=launch({...snapshot(createGame()),bag:[0,999,0,0],chests:[{id:1,x:280,y:208,slots:[{item:'stone',count:5}]}]});
  p.press('Tab');
  p.click('expand');
  p.click('chests');
  p.click('take:0',false,{shiftKey:true});
  p.press('Escape');
  p.click('cell:6');
  p.click('cell:59');
  p.click('chests');
  p.click('packPage');
  p.click('deposit:stone:59',true);
  p.click('take:0');
  const saved=p.read();
  assert.equal(saved.inventory.cells[59].count,4);
  assert.equal(saved.inventory.cells[0].count,999);
  assert.equal(saved.chests[0].slots[0].count,1);
  p.click('packPage');
  p.click('deposit:stone:0',false,{shiftKey:true});
  const loaded=launch(p.read()).read();
  assert.equal(loaded.inventory.cells[59].count,4);
  assert.equal(loaded.inventory.cells[0],null);
  assert.equal(loaded.chests[0].slots[0].count,999);
  assert.equal(loaded.chests[0].slots[1].count,1);
});

for(const version of [1,2]) test('Chest actions, text isolation and atomic relocation v'+version,()=>{
  const spec=version===2?{seed:147,size:'small',generatorVersion:6}:undefined;
  const p=launch({...snapshot(createGame(undefined,'fox',spec)),x:264,bag:[0,3,0,0],
    chests:[{id:7,x:296,y:208,slots:[{item:'stone',count:5}]},{id:8,x:800,y:208,slots:[]}],
    workbenches:[{x:280,y:208}]});
  p.press('Tab');
  p.click('chests');
  p.click('renameChest');
  p.play.keyDown('KeyB','и');
  assert.equal(p.play.commandEnabled('Backspace'),true);
  p.press('Escape');
  assert.equal(p.play.commandEnabled('Backspace'),false);
  assert.equal(p.read().chests[0].name,undefined);
  p.click('renameChest');
  p.play.point(-1,-1);
  for(const ch of 'Клад QG-1K') p.play.keyDown('лK'.includes(ch)?'KeyK':'Text',ch);
  p.press('Enter');
  p.click('restock');
  assert.equal(p.read().bag[1],8);
  p.click('depositAll');
  assert.equal(p.read().chests[0].slots[0].count,8);
  p.click('sortChest');
  p.click('lootAll');
  p.click('moveChest');
  p.play.wheel(1);
  assert.equal(p.play.status().mode,'pack');
  p.press('Escape');
  assert.equal(p.read().chests[0].x,296);
  p.click('moveChest');
  p.play.wheel(-1);
  for(const x of [272,256,480,288]) {
    p.play.pointerDown(0,x,200,false,false);
    p.play.release(0);
    p.advance();
    assert.equal(p.play.status().mode,'pack');
    assert.equal(p.read().chests[0].x,296);
  }
  p.play.pointerDown(0,240,200,false,false);
  p.play.release(0);
  assert.equal(p.play.status().mode,'play');
  const saved=launch(p.read()).read();
  assert.equal(saved.chests.length,2);
  assert.equal(saved.chests[0].id,7);
  assert.equal(saved.chests[0].x,248);
  assert.equal(saved.chests[0].name,'Клад QG-1K');
  assert.equal(saved.chests[1].x,800);
  assert.equal(saved.bag[1],8);
  assert.equal(saved.chestKits,undefined);
});

for(const version of [1,2]) test('Quick stash from backpack remembers mode at chest, cancel and reload v'+version,()=>{
  const spec=version===2?{seed:147,size:'small',generatorVersion:6}:undefined;
  const p=launch({...snapshot(createGame(undefined,'fox',spec)),x:264,bag:[0,7,9,3],
    chests:[{id:1,x:280,y:208,slots:[{item:'stone',count:998}]},
      {id:2,x:800,y:208,slots:[{item:'spark',count:1}]}]});
  p.press('Tab');
  p.click('stashMenu');
  p.press('Escape');
  assert.deepEqual(p.read().bag,[0,7,9,3]);
  p.click('stashMenu');
  p.click('stash:item');
  assert.deepEqual(p.read().bag,[0,0,9,3]);
  p.click('chests');
  p.click('stash');
  assert.deepEqual(p.read().bag,[0,0,9,3]);
  p.click('stashMenu');
  p.click('stash:category');
  const saved=launch(p.read()).read();
  assert.deepEqual(saved.bag,[0,0,0,3]);
  assert.equal(saved.fruit,2);
  assert.deepEqual(saved.chests[0].slots.slice(0,3),[
    {item:'stone',count:999},{item:'stone',count:6},{item:'wood',count:9}]);
  assert.equal(saved.chests[1].slots[0].count,1);
  p.click('stashMenu');
  p.click('stash:all');
  assert.deepEqual(p.read().bag,[0,0,0,0]);
});

test('Quick stash menu is isolated at both capacities and without reachable storage',()=>{
  const g=createGame(), draw=renderer(), app={mode:'pack',stashMenu:true};
  for (const [w,h] of [[512,288],[640,360],[1024,480]]) {
    draw(g,app,w,h);
    assert.deepEqual(app.hits.map(hit=>hit.id),['stash:all','stash:item','stash:category','stashCancel']);
    for (const [i,a] of app.hits.entries()){
      assert.ok(a.x>=0 && a.x+a.w<=w && a.y>=0 && a.y+a.h<=h);
      if (i) assert.ok(app.hits[i-1].y+app.hits[i-1].h<=a.y);
    }
    app.stashMenu=false;
    editPack(g,app,'expand');
    editPack(g,app,'stashMenu');
  }
  assert.equal(editPack(g,app,'stash:item'),false);
  assert.equal(app.packHint,'Сундуков рядом нет');
});

test('Recipe return restores the selected world chest and backpack filter',()=>{
  const p=launch({...snapshot(createGame()),x:264,bag:[0,0,1,0],
    chests:[248,296].map((x,i)=>({x,id:i+1,y:208,slots:[]}))});
  p.play.pointerDown(1,288,200,true,false);
  p.play.release(1);
  p.advance();
  p.click('chestCraft');
  p.click('recipes:hand');
  p.press('Escape');
  p.click('deposit:wood:0',false,{shiftKey:true});
  assert.equal(p.read().chests[1].slots[0].count,1);
  assert.equal(p.read().chests[0].slots[0],null);
  p.press('Escape');
  assert.equal(p.play.status().mode,'play');
  p.press('Tab');
  p.click('filter:equipment');
  p.click('craft');
  p.click('recipes:bench');
  p.press('Escape');
  assert.equal(p.play.point(71,83)?.id,undefined);
  p.click('filter:all');
  assert.equal(p.play.point(71,83)?.id,'cell:1');
});

test('#613 · workbench tool and lip open crafting, with priority for an adjacent station and no extra reach',()=>{
  const p=launch({...snapshot(createGame()),x:264,bag:[0,0,6,0],knownRecipes:['R012'],
    workbenches:[{x:296,y:208},{x:328,y:208}],stations:[{x:280,y:208,item:'furnace'}]});
  p.press('Digit2');
  for (const [x,y,id] of [[285,185],[332,185],[300,185,'R002'],[307,196,'R002'],[285,196,'R012']]) {
    p.play.pointerDown(1,x-8,y,true,false);
    p.play.release(1);
    p.advance();
    assert.equal(p.play.status().mode,id?'pack':'play',x+','+y);
    if (id) {
      p.click('recipe:'+id);
      p.press('Escape');
    }
  }
});

test('#613 · overlapping tools select the last painted station, with workbenches drawn on top',()=>{
  const alchemy={x:280,y:208,item:'alchemy'}, jeweler={x:296,y:208,item:'jeweler'};
  for (const [stations,workbenches,id] of [
    [[alchemy,jeweler],[],'R037'], [[jeweler,alchemy],[],'R124'],
    [[alchemy],[{x:296,y:208}],'R002'],
  ]) {
    const p=launch({...snapshot(createGame()),x:264,knownRecipes:['R037','R124'],stations,workbenches});
    p.play.pointerDown(1,287-8,189,true,false);
    p.play.release(1);
    p.advance();
    p.click('recipe:'+id);
  }
});

test('Right click isolates adjacent stations and the backpack reopens the whole book',()=>{
  const p=launch({...snapshot(createGame()),x:264,bag:[0,0,6,0],knownRecipes:['R035','R012'],
    workbenches:[{x:296,y:208}],stations:[{x:248,y:208,item:'anvil'},{x:280,y:208,item:'furnace'}]});
  function visible() {
    const ids=new Set();
    for(let y=4;y<288;y+=8) for(let x=4;x<512;x+=8) ids.add(p.play.point(x,y)?.id);
    return ids;
  }
  for(const [x,expected] of [[248,'make:R035'],[280,'make:R012'],[296,'makeChest']]) {
    p.play.pointerDown(1,x-8,200,true,false);
    p.play.release(1);
    p.advance();
    p.click('recipe:'+(expected==='makeChest'?'R002':expected.slice(5)));
    const ids=visible();
    assert.ok(ids.has(expected),expected);
    for(const id of ['make:R035','make:R012','makeChest','recipes:hand','recipes:bench'])
      if(id!==expected) assert.ok(!ids.has(id),id);
    p.press('Escape');
    assert.equal(p.play.status().mode,'play');
  }
  p.press('KeyB');
  p.click('craft');
  p.click('recipes:hand');
  p.click('recipes:bench');
  p.click('recipe:R002');
  p.click('makeChest');
  assert.equal(p.read().chestKits,1);
});

test('long nearby chest numbers use the full selector and withdraw from the selected chest',()=>{
  const max=Number.MAX_SAFE_INTEGER;
  const chests=[9999,max-1,max].map((id,i)=>({id,x:256+i,y:208,slots:[{item:'wood',count:10+i}]}));
  const g=createGame({...snapshot(createGame()),chests,x:256});
  const app={mode:'pack',chestOpen:true,chestId:max};
  hud(new Screen(),g,0,app);
  const arrows=app.hits.filter(h=>h.id.startsWith('chest:'));
  assert.deepEqual(arrows.map(h=>h.id),['chest:'+(max-1),'chest:9999']);
  assert.ok(arrows[1].x-arrows[0].x-arrows[0].w>=width('Сундук '+max)+6);
  const p=launch(snapshot(g));
  p.press('KeyB');
  p.click('chests');
  p.click('chest:'+max);
  p.click('take:0',false,{shiftKey:true});
  assert.equal(p.read().bag[2],12);
  assert.equal(p.read().chests[1].slots[0].count,11);
  assert.equal(p.read().chests[2].slots[0],null);
});

test('wheel starts at either end when the current tool has no shortcut',()=>{
  const g=createGame();
  assert.ok(bindQuick(g,0,null));
  assert.ok(bindQuick(g,9,g.pack.quick[2]));
  for(const [direction,expected] of [[-1,9],[1,1]]){
    let state;
    const raw=JSON.stringify(snapshot(g));
    const play=session({
      storage:{probe(){},getItem:k=>k==='foxlight.valley.v1'?raw:null,setItem(){}},
      sound:{enable(){},play(){}},
      draw(game){state=game;return {bytes:[]};}
    });
    play.frame(1);
    assert.equal(state.quickSlot,-1);
    play.wheel(direction);
    assert.equal(state.quickSlot,expected);
    play.wheel(-direction);
    assert.equal(state.quickSlot,direction<0?1:9);
  }
});

for (const digit of ['install','1','2','3','4','5','6','7','8','9','0']) test('#577 · crafted bench aimed from '+digit,()=>{
  const p=launch({...snapshot(createGame()),x:264,bag:[0,0,4,0]});
  p.press('KeyB');
  p.click('craft');
  p.click('recipe:R001');
  p.click('makeWorkbench');
  p.press('Escape');
  const g=createGame(p.read());
  const slot=g.pack.cells.findIndex(c=>c?.item==='workbench');
  p.click('cell:'+slot,digit==='install');
  if (digit==='install') p.click('install');
  else {
    p.press('Digit'+digit);
    p.press('KeyB');
    p.press('Digit'+digit);
  }
  assert.equal(p.play.status().mode,'play');
  const aim=x=>{
    p.play.point(x-8,200);
    p.play.pointerDown(1,x-8,200,true,false);
    p.play.release(1);
    p.advance();
  };
  aim(264);
  assert.equal(p.read().workbenchKits,1);
  aim(248);
  const loaded=createGame(p.read());
  assert.deepEqual(loaded.workbenches,[{x:248,y:208}]);
  assert.equal(loaded.workbenchKits,0);
  if (digit==='install') assert.deepEqual(loaded.pack.quick,g.pack.quick);
});
