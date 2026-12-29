import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { nextFang, isFang } from '../game/fang.js';
import { addStock, stockCount } from '../game/inventory.js';
import { editPack } from '../game/pack-controls.js';
import { session } from '../game/session.js';
import { dewBonus } from '../game/property-panel.js';
import { CHEST_SIZE } from '../game/chests.js';
import { pawOptions } from '../game/paws.js';

function scene(species='raccoon'){
  const g=createGame(undefined,species);
  g.used=true;
  Object.assign(g.h,{x:216,y:208});
  g.stations=[{item:'enchanting',x:232,y:208}];
  for(let i=0;i<7;i++)g.pack.cells[g.pack.cells.indexOf(null)]=nextFang(g);
  return g;
}
const slot=(g,tier)=>g.pack.cells.findIndex(c=>c?.rarity===tier);
const save=g=>JSON.stringify(snapshot(g));
function launch(g) {
  const key='foxlight.valley.v1',files=new Map([[key,save(g)]]);
  const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{enable(){},play(){}}});
  let time=1;
  function frame(){play.frame(time++,512,288);}
  frame();
  function press(k){play.keyDown(k);play.release(k);frame();}
  function click(id,n=1){
    for(let y=4;y<288;y+=8)for(let x=4;x<512;x+=8){
      if(play.point(x,y)?.id!==id)continue;
      for(let i=0;i<n;i++){play.pointerDown(0,x,y,false,false);play.release(0);}
      frame();
      return;
    }
    assert.fail('Missing '+id);
  }
  press('KeyB');
  return {click,press,read:()=>createGame(JSON.parse(files.get(key)))};
}

test('raccoon opens paws, cycles only compatible recipients, cancels, then confirms once through session',()=>{
  const g=scene(),from=slot(g,3);
  const targets=g.pack.cells.map((_,i)=>i).filter(i=>pawOptions(g,from,i).length);
  assert.ok(targets.length>=2);
  const to=targets[1],c=g.pack.cells[to];
  const source=pawOptions(g,from,to).at(-1), replace=c.properties.at(-1).id;
  const {click,press,read}=launch(g);
  function select(){
    click('cell:'+from);click('property:open');click('property:paws');
    click('property:cycle:right');click('property:take:'+source);click('property:replace:'+replace);
  }
  select();press('Escape');
  assert.deepEqual(read().pack.cells,g.pack.cells);
  select();click('property:apply',5);
  const restored=read();
  assert.equal(restored.pack.cells[from],null);
  assert.deepEqual(restored.pack.cells[to],{...c,properties:c.properties.map(v=>v.id===replace?{...v,id:source}:v)});
  assert.equal(restored.pack.cells.filter(isFang).length,6);
});

test('enchanting preview changes one stat exactly once, returns bucket, updates wearer and survives save',()=>{
  const g=scene('fox'),i=slot(g,6),c=g.pack.cells[i];
  const before=c.properties.at(-1).id, after=dewBonus(c,before);
  addStock(g,'dewBucket',2);
  const {click,read}=launch(g);
  click('cell:'+i);click('wear:mainHand');
  click('cell:'+i);click('property:open');click('property:replace:'+before);
  assert.deepEqual(read().h.fang,c);
  click('property:apply',4);
  const r=read();
  assert.deepEqual(r.h.fang,{...c,properties:c.properties.map(v=>v.id===before?{...v,id:after}:v)});
  assert.equal(stockCount(r,'bucket'),1);
  assert.equal(stockCount(r,'dewBucket'),1);
  assert.equal(r.equippedFangId,c.instanceId);
});

test('wrong item, no station, insufficient dew, no room, distant chest or stale target costs nothing',()=>{
  const g=scene('fox');
  const app={},cmd=id=>editPack(g,app,id);
  for(const i of [slot(g,0),g.pack.cells.findIndex(c=>c?.item==='sword')]){
    cmd('cell:'+i);cmd('property:open');
    assert.equal(app.properties,undefined);cmd('cell:'+i);
  }
  const i=slot(g,2);
  cmd('cell:'+i);cmd('property:open');cmd('property:paws');
  assert.equal(app.properties.mode,'dew');
  function reject(){
    const before=save(g);
    assert.equal(cmd('property:apply'),false);
    assert.equal(save(g),before);
  }
  reject();
  const slots=Array(CHEST_SIZE).fill(null);slots[0]={item:'dewBucket',count:2};
  g.chests=[{x:520,y:208,id:1,slots}];
  reject();
  g.chests[0].x=200;g.stations[0].x=500;reject();
  g.stations[0].x=232;
  const j=g.pack.cells.indexOf(null);
  g.pack.cells=g.pack.cells.map(c=>c??{item:'stone',count:1});reject();
  g.pack.cells[j]=null;
  [g.pack.cells[i],g.pack.cells[j]]=[g.pack.cells[j],g.pack.cells[i]];reject();
  [g.pack.cells[i],g.pack.cells[j]]=[g.pack.cells[j],g.pack.cells[i]];
  assert.ok(cmd('property:apply'));
  assert.equal(g.chests[0].slots[0].count,1);
  assert.equal(stockCount(g,'bucket'),1);
  assert.equal(slots[0].count,2);
});
