import test from 'node:test';
import { approach } from './resident-route.mjs';
import assert from 'node:assert/strict';
import { W,H,c,surface } from '../game/art.js';
import { drawVillageSellers } from '../game/village-trade-art.js';
import { text } from '../game/type.js';
import { houseProjects } from '../game/blueprint-catalog.js';
import { blueprintCost,previewBlueprint } from '../game/blueprint.js';
import { clockAtMinute } from '../game/calendar.js';
import { CHEST_SIZE } from '../game/chests.js';
import { CELL,materialAt } from '../game/grid.js';
import { addStock,stockCount } from '../game/inventory.js';
import { session } from '../game/session.js';
import { viewport } from '../game/viewport.js';
import { buyBlueprint,openVillageTrade,quoteBlueprint,villageSeller,villageSellersPresent } from '../game/village-trade.js';
import { createGame,promptFor,snapshot } from '../game/world.js';
import { run,walk } from './material-route.mjs';

const key='foxlight.world.v2';
const create=()=>createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9},{mode:0});
const time=(day,hour)=>clockAtMinute((day-1)*1440+hour*60);
const at=(g,p)=>Object.assign(g.h,{x:p.x,y:p.y,grounded:true});
const [watch,workshop,waypost]=houseProjects;
const costs=[
  {stone:16,dirt:12},
  {stone:20,dirt:18,workbench:1},
  {stone:24,dirt:24,workbench:1,chest:1},
];

function approachWest(g) {
  walk(g,-145);
  for (let i=0;i<600;i++) run(g,1,{left:g.h.x>-236,slash:true});
  run(g,90);
}

function interaction(g,type) {
  assert.equal(promptFor(g)?.type,type);
  run(g,1,{press:true,use:true});
  run(g,72);
}

function client(save) {
  const files=new Map([[key,JSON.stringify(save)]]);
  const storage={probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)};
  const app=session({storage,sound:{enable(){},play(){}}});
  let now=0,pixels;
  function frame(n=1) {
    for (let i=0;i<n;i++) {
      const bytes=app.frame(now+=60,W,H);
      pixels=new Uint32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4);
    }
  }
  function press(id) {app.keyDown(id);app.release(id);}
  function click(x,y) {app.pointerDown(0,x,y,false,false);app.release(0);frame();}
  function button(id) {
    for (let y=4;y<H;y+=6) for (let x=4;x<W;x+=6)
      if (app.point(x,y)?.id===id) return click(x,y);
    assert.fail('missing '+id);
  }
  function label(str,x,y,color) {
    const ink=c(color);
    const expected=surface(W,H,b=>text(b,str,x,y,color));
    for (const [i,pixel] of expected.data.entries()) if (pixel===ink)
      assert.equal(pixels[i],ink,str);
  }
  function talk() {press('KeyE');frame(9);assert.equal(app.status().mode,'dialogue');button('talk-service');assert.equal(app.status().mode,'village-trade');}
  frame();
  return {app,frame,press,click,button,label,talk,saved:()=>JSON.parse(files.get(key))};
}

test('The three approved house contours, openings, walls and floor fixtures match the separate material costs',()=>{
  for (const [i,offer] of houseProjects.entries()) {
    const {plan}=offer;
    assert.equal(plan.width,6+2*i);
    assert.equal(plan.height,5);
    assert.deepEqual(blueprintCost(plan),costs[i]);
    for (let y=0;y<5;y++) for (let x=0;x<plan.width;x++) {
      const opening=x===0 && (y===2 || y===3);
      const edge=x===0 || x===plan.width-1 || y===0 || y===4;
      assert.equal(plan.parts.find(p=>p.x===x && p.y===y && p.layer!=='object')?.item,
        opening ? undefined : edge ? 'stone' : 'dirt');
    }
  }
  assert.deepEqual(workshop.plan.parts.filter(p=>p.layer==='object'),[{x:6,y:3,layer:'object',item:'workbench'}]);
  assert.deepEqual(waypost.plan.parts.filter(p=>p.layer==='object'),[
    {x:7,y:3,layer:'object',item:'workbench'},{x:8,y:3,layer:'object',item:'chest'},
  ]);
});

test('Merchant hours and day parity are rechecked against an outstanding quote; architect works daily',()=>{
  const g=create();
  const merchant=villageSeller(g,'merchant');
  at(g,merchant);
  g.coins=30;
  for (const [day,hour,available] of [[3,5.99,false],[3,6,true],[3,19.99,true],[3,20,false],[4,12,false],[5,12,true]]) {
    g.clock=time(day,hour);
    assert.equal(villageSellersPresent(g).some(p=>p.role==='merchant'),available);
    assert.equal(promptFor(g)?.type==='villageTrade',available);
    assert.equal(!!openVillageTrade(g,'merchant'),available);
  }
  g.clock=time(3,19.99);
  const last=quoteBlueprint(g,merchant,workshop.id);
  assert.ok(last);
  g.clock=time(3,20);
  assert.equal(buyBlueprint(g,last).status,'unavailable');
  assert.equal(g.coins,30);
  assert.deepEqual([...g.acquiredBlueprints],[]);
  at(g,villageSeller(g,'architect'));
  for (const [day,hour] of [[2,1],[3,22],[5,12]]) {
    g.clock=time(day,hour);
    assert.equal(promptFor(g)?.entity.role,'architect');
  }
});

test('Conditions and wallet are validated at confirmation; old known discoveries count',()=>{
  const g=create();
  const architect=villageSeller(g,'architect');
  at(g,architect);
  g.coins=10;
  const paid=quoteBlueprint(g,architect,watch.id);
  g.coins=9;
  assert.equal(buyBlueprint(g,paid).status,'insufficient');
  assert.equal(g.coins,9);
  assert.equal(quoteBlueprint(g,architect,waypost.id),null);
  g.knownRecipes.add('R154');
  assert.equal(quoteBlueprint(g,architect,waypost.id),null);
  const old=createGame({...snapshot(g),knownRecipes:['R154','R038'],coins:0});
  const seller=villageSeller(old,'architect');
  const reward=quoteBlueprint(old,seller,waypost.id);
  assert.ok(reward);
  old.h.x+=10;
  assert.equal(buyBlueprint(old,reward).status,'unavailable');
  at(old,seller);
  const again=quoteBlueprint(old,seller,waypost.id);
  old.knownRecipes.delete('R038');
  assert.equal(buyBlueprint(old,again).status,'unavailable');
  old.knownRecipes.add('R038');
  assert.equal(buyBlueprint(old,quoteBlueprint(old,seller,waypost.id)).status,'bought');
  assert.equal(old.coins,0);
  assert.equal(buyBlueprint(old,quoteBlueprint(old,seller,waypost.id)).status,'owned');
});

for (const [i,project] of houseProjects.entries()) {
  test(project.id+' · ordinary E, confirmation, restart, free reopening and construction',()=>{
    const g=create();
    g.clock=time(3,8);
    const merchant=project===workshop, role=merchant?'merchant':'architect';
    const seller=villageSeller(g,role);
    if (merchant || project===waypost) approachWest(g);
    if (project===waypost) {
      approach(g,g.recipeSites.villager.x-10);interaction(g,'waypost');
      approach(g,g.recipeSites.dyer.x+14);interaction(g,'dyeBush');
      assert.ok(g.knownRecipes.has('R154') && g.knownRecipes.has('R038'));
    }
    approach(g,seller.x);
    assert.equal(promptFor(g)?.entity.role,role);
    g.coins=project.price;
    for (const [item,count] of Object.entries(costs[i])) addStock(g,item,count);

    const initial=client(snapshot(g));
    initial.talk();
    const title=merchant?'Странствующий торговец':'Архитектор';
    const menuTop=merchant?68:34, row=menuTop+44+(project===waypost?69:0);
    initial.label(title,79,menuTop+13,'ffcb62');
    if (merchant) initial.label('Нечётные дни · 06:00–20:00',79,menuTop+26,'d9b28e');
    initial.label(project.price?'Цена проекта · '+project.price+' монет':'Награда · бесплатно',79,row+12,'ffcb62');
    const materials=['Камень 16 · Земля 12','Камень 20 · Земля 18 · Верстак 1','Камень 24 · Земля 24 · Верстак 1 · Сундук 1'];
    initial.label('Стройка · '+materials[i],79,row+24,'d9b28e');
    initial.button('trade-project:'+project.id);
    assert.equal(initial.app.status().mode,'village-trade');
    assert.equal(initial.app.needsTimedFrame(),false);
    assert.equal(initial.saved().coins??0,project.price);
    if (merchant) initial.button('trade-confirm:'+project.id);
    else {initial.press('Enter');initial.frame();}
    assert.equal(initial.app.status().mode,'blueprint');
    assert.equal(initial.app.needsTimedFrame(),false);
    const bought=initial.saved();
    assert.equal(bought.coins??0,0);
    assert.deepEqual(bought.acquiredBlueprints,[[project.id,project.plan]]);
    const owned=createGame(bought);
    for (const [item,count] of Object.entries(costs[i])) assert.equal(stockCount(owned,item),count);

    const reopened=client(bought);
    reopened.talk();
    reopened.button('trade-project:'+project.id);
    assert.equal(reopened.app.status().mode,'blueprint');
    const anchor=merchant?{x:-14,y:11}:{x:-4,y:12};
    assert.equal(previewBlueprint(owned,project.plan,anchor).conflicts.size,0);
    const camera=viewport(owned);
    reopened.click(anchor.x*CELL+8-camera.x,anchor.y*CELL+8-camera.y);
    reopened.button('blueprint-build');
    assert.equal(reopened.app.status().mode,'play');

    const built=createGame(reopened.saved());
    assert.equal(built.coins,0);
    assert.deepEqual([...built.acquiredBlueprints],[[project.id,project.plan]]);
    for (const item of Object.keys(costs[i])) assert.equal(stockCount(built,item),0,item);
    const left=anchor.x*CELL, top=(anchor.y-4)*CELL;
    for (const part of project.plan.parts) {
      const x=left+part.x*CELL, y=top+part.y*CELL;
      if (part.item==='workbench') assert.ok(built.workbenches.some(s=>s.x===x+8 && s.y===y+CELL));
      else if (part.item==='chest') {
        const found=built.chests.find(s=>s.x===x+8 && s.y===y+CELL);
        assert.deepEqual(found?.slots,Array(CHEST_SIZE).fill(null));
      } else assert.equal(materialAt(built.grid,x,y,part.layer),part.item);
    }
    for (const y of [top+2*CELL,top+3*CELL])
      assert.equal(materialAt(built.grid,left,y,'front',built.map.baseAt),null);
  });
}

test('#357 · rendering distant sellers skips terrain but a visible stall still checks it',()=>{
  const g=create(),b=surface(W,H),base=g.map.baseAt;
  let reads=0;
  g.map.baseAt=(...args)=>{reads++;return base(...args);};
  g.clock=time(1,10);
  drawVillageSellers(b,g,-3000);
  b.offsetY=-500;
  drawVillageSellers(b,g,0);
  assert.equal(reads,0);
  assert.ok(!b.data.some(Boolean));
  b.offsetY=0;
  drawVillageSellers(b,g,0);
  assert.ok(reads>0 && b.data.some(Boolean));
  g.map.baseAt=()=>'stone';
  b.data.fill(0);
  drawVillageSellers(b,g,0);
  assert.ok(!b.data.some(Boolean));
});
