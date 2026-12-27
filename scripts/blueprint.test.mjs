import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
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
    {item:'rack',x:64,y:80,display:{item:'sword',instanceId:'secret'}},
    {item:'tank',x:80,y:80,amount:4,fluid:'water'});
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
  assert.doesNotMatch(JSON.stringify(plan),/gold|slots|secret|display|amount|fluid/);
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
