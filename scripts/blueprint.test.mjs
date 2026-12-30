import test from 'node:test';
import assert from 'node:assert/strict';
import { addStock, removeStock, stockCount } from '../game/inventory.js';
import { CHEST_SIZE } from '../game/chests.js';
import { session } from '../game/session.js';
import { viewport } from '../game/viewport.js';
import { Screen, c, W, H } from '../game/art.js';
import { createGame, snapshot } from '../game/world.js';
import { place } from '../game/grid.js';
import { blueprintCost, blueprintDelta, captureBlueprint, clickBlueprint, openBlueprint,
  previewBlueprint, restoreBlueprint } from '../game/blueprint.js';
import { paintBlueprint } from '../game/blueprint-art.js';

function home() {
  const g=createGame();
  const block=(x,y,item,layer='front')=>assert.ok(place(g.grid,x,y,item,layer,g.map.baseAt).ok);
  block(-16,64,'openDoorTop');
  block(-16,80,'openDoorBottom');
  block(-16,80,'stone','back');
  block(0,64,'doorTop');
  block(0,80,'doorBottom');
  block(16,64,'slopeLeft');
  block(32,64,'slopeRight');
  block(48,96,'wood');
  g.materials.wood.set('48,96','maple');
  g.finishes.set('-16,80,back',{x:-16,y:80,layer:'back',color:'teal',texture:'boards'});
  g.decor.push({item:'table',x:16,y:80},{item:'sign',x:48,y:64,text:'Уют'},
    {item:'rack',x:64,y:80,display:{item:'sword',count:1,instanceId:'secret'}},
    {item:'tank',x:80,y:80,amount:4,liquid:'water'});
  g.chests.push({x:56,y:96,id:1,slots:[{item:'gold',count:4}]});
  return g;
}
const area={x:-1,y:4,width:7,height:3};

test('Слои, отделка, положение дверей и скосов, цена без дублирования содержимого',()=>{
  const g=home(), plan=captureBlueprint(g,area);
  assert.deepEqual(blueprintCost(plan),{door:2,slope:2,stone:1,paint:1,wood:1,table:1,sign:1,rack:1,chest:1,tank:1});
  for (const [x,item] of [[0,'openDoorBottom'],[1,'doorBottom'],[2,'table'],[4,'chest'],[5,'rack']])
    assert.ok(plan.parts.some(p=>p.item===item && p.x===x && p.y===1));
  assert.deepEqual(plan.parts.find(p=>p.layer==='back'),{x:0,y:1,item:'stone',layer:'back',color:'teal',texture:'boards'});
  assert.equal(plan.parts.find(p=>p.item==='sign').text,'Уют');
  assert.equal(plan.parts.find(p=>p.item==='wood').species,'maple');
  assert.deepEqual(plan.parts.filter(p=>p.item.startsWith('slope')).map(p=>p.item),['slopeLeft','slopeRight']);
  assert.doesNotMatch(JSON.stringify(plan),/gold|slots|secret|display|amount|fluid|liquid/);
  assert.equal(g.chests.at(-1).slots[0].count,4);
});

test('Частичные двери и мебель не сохраняются, природная порода не попадает в проект',()=>{
  const g=home();
  for (const [x,y] of [[-1,4],[-1,5],[1,5],[2,5],[4,4],[4,5],[0,25]]) {
    assert.equal(captureBlueprint(g,{x,y,width:1,height:1}),null);
  }
});

test('Перезапуск, независимость снимка и отклонение испорченных данных',()=>{
  const g=home();
  g.blueprint=captureBlueprint(g,area);
  assert.deepEqual(createGame(JSON.parse(JSON.stringify(snapshot(g)))).blueprint,g.blueprint);
  const save=JSON.parse(JSON.stringify(blueprintDelta(g)));
  save.blueprint.parts.at(-1).slots=[{item:'gold',count:100}];
  const next=createGame();
  restoreBlueprint(next,save);
  assert.deepEqual(next.blueprint,g.blueprint);
  assert.equal(openBlueprint(next).stage,'preview');
  save.blueprint.parts[0].item='gold';
  assert.equal(next.blueprint.parts[0].item,'slopeLeft');
  for (const blueprint of [undefined,{},save.blueprint,{...g.blueprint,parts:[null]},
      {...g.blueprint,parts:[...g.blueprint.parts,g.blueprint.parts[0]]}]) {
    restoreBlueprint(next,{blueprint});
    assert.deepEqual(blueprintDelta(next),{});
    assert.equal(openBlueprint(next).stage,'select');
  }
});

test('Под опорой учитываются общие ограничения сундуков и станций, жидкость и герой',()=>{
  const g=home();
  const plan=captureBlueprint(g,{x:3,y:5,width:1,height:2});
  const overAir=captureBlueprint(g,{x:3,y:5,width:1,height:1});
  const blocked=(plan,x,y)=>previewBlueprint(g,plan,{x,y}).conflicts.has('0,0');
  assert.equal(blocked(overAir,18,5),true);
  assert.equal(blocked(plan,18,6),false);
  g.nodes.push({x:296,y:96});
  assert.equal(blocked(plan,18,6),true);
  g.nodes.pop();
  g.water={cells:new Map([['288,80',[288,80]]])};
  assert.equal(blocked(plan,18,6),true);
  g.water.cells.clear();
  g.h.x=290;
  g.h.y=96;
  assert.equal(blocked(plan,18,6),true);
  assert.equal(blocked(plan,Math.floor(g.map.east/16)+1,6),true);
});

test('Накладка только на занятом слое, редактирование не заменяет старый проект до нажатия кнопки',()=>{
  const g=home(), app={cam:0,viewTop:0};
  place(g.grid,160,80,'dirt','back');
  place(g.grid,176,80,'stone','front');
  const wall=captureBlueprint(g,{x:10,y:5,width:1,height:1});
  assert.equal(previewBlueprint(g,wall,{x:11,y:5}).conflicts.size,0);
  assert.equal(previewBlueprint(g,wall,{x:10,y:5}).conflicts.size,1);
  g.blueprint=wall;
  app.blueprint=openBlueprint(g);
  clickBlueprint(g,app,0,0,false,'blueprint-new');
  for (let i=0;i<2;i++) clickBlueprint(g,app,176,80,false);
  assert.equal(app.blueprint.stage,'draft');
  assert.equal(g.blueprint,wall);
  clickBlueprint(g,app,0,0,false,'blueprint-save');
  assert.deepEqual(blueprintCost(g.blueprint),{stone:1});
});

test('Курсор, помехи и отмена не меняют ни источник, ни место примерки, ни запасы',()=>{
  const g=home(), plan=captureBlueprint(g,area);
  g.blueprint=plan;
  const before=snapshot(g);
  assert.equal(previewBlueprint(g,plan,{x:18,y:6}).conflicts.size,0);
  const busy=previewBlueprint(g,plan,{x:-1,y:6});
  for (const key of ['0,0','0,1','3,1','4,1','5,0']) assert.ok(busy.conflicts.has(key));
  assert.ok(previewBlueprint(g,plan,{x:18,y:1}).conflicts.size);
  const app={cam:0,viewTop:0,blueprint:openBlueprint(g),px:290,py:98,hits:[]};
  assert.equal(clickBlueprint(g,app,290,98,false),false);
  assert.equal(clickBlueprint(g,app,290,98,true),true);
  assert.deepEqual(snapshot(g),before);
});

test('Выделение снизу вверх при смещении камеры, сохранение, помехи в кадре и постоянная цена',()=>{
  const g=home(), app={cam:-80,viewTop:32,blueprint:openBlueprint(g)};
  const draw=(px,py)=>{
    const b=new Screen();
    Object.assign(app,{px,py,hits:[]});
    paintBlueprint(b,g,app);
    return b;
  };
  clickBlueprint(g,app,161,129,false);
  clickBlueprint(g,app,65,97,false);
  assert.equal(app.blueprint.stage,'draft');
  assert.equal(g.blueprint??null,null);
  draw(65,97);
  const hit=app.hits.find(h=>h.id==='blueprint-save');
  clickBlueprint(g,app,hit.x,hit.y,false,hit.id);
  assert.deepEqual(g.blueprint,captureBlueprint(g,area));
  const busy=draw(65,129), free=draw(370,129);
  assert.equal(busy.data[100*512+68],c('fff1c8'));
  assert.notEqual(free.data[100*512+68],c('fff1c8'));
  assert.deepEqual(busy.data.slice(255*512),free.data.slice(255*512));
  clickBlueprint(g,app,0,0,false,'blueprint-new');
  assert.equal(clickBlueprint(g,app,0,0,false,'blueprint-close'),true);
  assert.deepEqual(g.blueprint,captureBlueprint(g,area));
});

function readyHome() {
  const g=home();
  g.chests[0].slots[0]={item:'stone',count:9};
  g.blueprint=captureBlueprint(g,area);
  for (const [item,n] of Object.entries(blueprintCost(g.blueprint)))
    assert.equal(addStock(g,item,n,'maple'),n);
  return g;
}

function pin(g) {
  const app={cam:-80,viewTop:32,blueprint:openBlueprint(g)};
  clickBlueprint(g,app,370,129,false);
  assert.deepEqual(app.blueprint.anchor,{x:18,y:6});
  return ()=>clickBlueprint(g,app,260,12,false,'blueprint-build');
}

test('Подтверждение строит весь показанный дом один раз, хранилища независимы',()=>{
  const g=readyHome(), source=structuredClone(g.chests[0]);
  const costs=blueprintCost(g.blueprint);
  const stocks=Object.keys(costs).map(item=>[item,stockCount(g,item)]);
  const build=pin(g);
  assert.equal(build(),true);
  assert.equal(build(),false);
  for (const [item,n] of stocks) assert.equal(stockCount(g,item),n-costs[item]);
  assert.deepEqual(g.chests[0],source);
  const copy=g.chests[1];
  assert.deepEqual(copy,{id:2,x:360,y:96,slots:Array(CHEST_SIZE).fill(null)});
  assert.equal(g.decor.find(d=>d.item==='tank' && d.x>288).amount,0);
  assert.equal(g.decor.find(d=>d.item==='rack' && d.x>288).display,undefined);
  for (const world of [g,createGame(JSON.parse(JSON.stringify(snapshot(g))))]) {
    assert.deepEqual(captureBlueprint(world,{...area,x:18}),g.blueprint);
    const originalTank=world.decor.find(d=>d.item==='tank' && d.x===80);
    assert.equal(originalTank.amount,4);
    assert.equal(originalTank.liquid,'water');
    assert.deepEqual(world.chests[1],copy);
    assert.deepEqual(world.chests[0].slots[0],source.slots[0]);
  }
});

test('Позднее препятствие, недостача и исчерпание номеров сундуков отклоняют всё',()=>{
  for (const change of [
    g=>assert.ok(place(g.grid,352,96,'stone','front').ok),
    g=>assert.equal(removeStock(g,'chest',1),1),
    g=>{g.chests[0].id=Number.MAX_SAFE_INTEGER;},
  ]) {
    const g=readyHome(), build=pin(g);
    change(g);
    const before=JSON.stringify(snapshot(g));
    assert.equal(build(),false);
    assert.equal(JSON.stringify(snapshot(g)),before);
  }
});

test('Купленный проект загружается отдельно, проверяется и не выдаётся при старте',()=>{
  const save=snapshot(createGame());
  const plan={width:1,height:1,parts:[{item:'chest',x:0,y:0,layer:'object'}]};
  for (const purchasedBlueprint of [undefined,{}, {...plan,parts:[...plan.parts,...plan.parts]}]) {
    const g=createGame({...save,purchasedBlueprint});
    assert.equal(openBlueprint(g).stage,'select');
    assert.equal('purchasedBlueprint' in snapshot(g),false);
  }
  const g=createGame({...save,purchasedBlueprint:{...plan,parts:[{...plan.parts[0],slots:[{item:'gold',count:4}]}]}});
  assert.deepEqual(openBlueprint(g).plan,plan);
  assert.deepEqual(snapshot(g).purchasedBlueprint,plan);
  assert.equal(g.blueprint,null);
});

test('Minus → выбор ранее купленного проекта → фиксация → кнопка строительства → автосохранение',()=>{
  const g=createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9});
  Object.assign(g.h,{x:256,y:208,grounded:true});
  g.used=true;
  g.blueprint={width:1,height:1,parts:[{x:0,y:0,layer:'front',item:'stone'}]};
  const purchasedBlueprint={width:2,height:2,parts:[
    {x:0,y:1,layer:'front',item:'openDoorBottom'},
    {x:1,y:0,layer:'object',item:'sign',text:'Дом'},
  ]};
  addStock(g,'door',2);
  addStock(g,'sign',2);
  const key='foxlight.world.v2';
  const files=new Map([[key,JSON.stringify({...snapshot(g),purchasedBlueprint})]]);
  const storage={probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)};
  const app=session({storage,sound:{enable(){},play(){}}});
  let now=0;
  const frame=()=>app.frame(now+=80,W,H);
  function click(x,y) {app.pointerDown(0,x,y,false,false);app.release(0);frame();}
  function button(id) {
    for (let x=0;x<W;x++) if (app.point(x,12)?.id===id) return click(x,12);
    assert.fail(id);
  }
  frame();
  app.keyDown('Minus');app.release('Minus');frame();
  button('blueprint-purchased');
  button('blueprint-previous');
  button('blueprint-purchased');
  const cam=viewport(g);
  click(296-cam.x,184-cam.y);
  button('blueprint-move');
  click(328-cam.x,184-cam.y);
  assert.equal(app.status().mode,'blueprint');
  button('blueprint-build');
  assert.equal(app.status().mode,'play');
  const saved=createGame(JSON.parse(files.get(key)));
  assert.deepEqual(saved.blueprint,g.blueprint);
  assert.deepEqual(saved.purchasedBlueprint,purchasedBlueprint);
  assert.deepEqual(captureBlueprint(saved,{x:20,y:10,width:2,height:2}),purchasedBlueprint);
  assert.equal(stockCount(saved,'door'),1);
  assert.equal(stockCount(saved,'sign'),1);
});

test('Два отдельных сундука, верстак и печь на запланированном основании после загрузки',()=>{
  const g=createGame();
  const items=['chest','chest','workbench','furnace'];
  g.blueprint={width:4,height:2,parts:[
    ...items.map((item,x)=>({x,y:1,layer:'front',item:'dirt'})),
    ...items.map((item,x)=>({x,y:0,layer:'object',item})),
  ]};
  for (const [item,n] of Object.entries(blueprintCost(g.blueprint))) addStock(g,item,n);
  assert.equal(pin(g)(),true);
  assert.notEqual(g.chests[0].slots,g.chests[1].slots);
  const saved=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.deepEqual(saved.chests.map(c=>c.id),[1,2]);
  assert.deepEqual(captureBlueprint(saved,{x:18,y:5,width:4,height:2}),g.blueprint);
});
