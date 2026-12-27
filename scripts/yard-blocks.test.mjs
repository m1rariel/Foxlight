import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, promptFor, tick, STEP } from '../game/world.js';
import { addStock, stockCount } from '../game/inventory.js';
import { materialAt, place } from '../game/grid.js';
import { gateAt, toggleDoor } from '../game/house.js';
import { editBlock, horizontal, solid, vertical } from '../game/terrain.js';
import { captureBlueprint, blueprintCost, clickBlueprint, openBlueprint } from '../game/blueprint.js';
import { Screen } from '../game/art.js';
import { drawTerrain } from '../game/grid-art.js';
import { houseTile } from '../game/house-art.js';

const reload = g => createGame(JSON.parse(JSON.stringify(snapshot(g))));
const read = (g,layer='front') => materialAt(g.grid,288,192,layer,g.map.baseAt);
const edit = (g,material,layer='front') => editBlock(g,{x:288,y:192,material,layer,place:!!material});
function scene(spec) {
  const g=createGame(undefined,'fox',spec);
  g.used=true;
  Object.assign(g.h,{x:264,y:208,grounded:true,face:1});
  return g;
}
function use(g) {
  tick(g,STEP,{press:true,use:true});
  for (let i=0;i<65;i++) tick(g,STEP);
}

for (const spec of [undefined,{seed:42,size:'small',generatorVersion:7}]) {
  const version=spec?.generatorVersion ?? 1;
  test('R134–135, R150–151, R153 · слой, опора, отказ, снятие и возврат v'+version,()=>{
    for (const item of ['floor','fence','gate','paving']) {
      let g=scene(spec);
      for (const id of [item,'wall']) assert.ok(addStock(g,id,2));
      assert.equal(edit(g,'wall'),null);
      assert.equal(edit(g,item,'back'),null);
      assert.ok(edit(g,'wall','back'));
      assert.equal(solid(g,296,200),false);
      assert.ok(edit(g,item));
      assert.equal(edit(g,item),null);
      assert.equal(edit(g,'wall','back'),null);
      g=reload(g);
      for (const id of [item,'wall']) assert.equal(stockCount(g,id),1);
      assert.equal(read(g),item);
      assert.equal(read(g,'back'),'wall');
      assert.equal(horizontal(g,g.h,320),282);
      assert.equal(vertical(g,{x:296,y:176},208),192);
      assert.ok(edit(g));
      assert.equal(edit(g),null);
      assert.equal(read(g,'back'),'wall');
      assert.equal(horizontal(g,g.h,320),320);
      assert.ok(edit(g,null,'back'));
      assert.equal(edit(g,null,'back'),null);
      for (const id of [item,'wall']) assert.equal(stockCount(g,id),2);
      assert.ok(edit(g,item));
      assert.ok(edit(g,'wall','back'));
    }
  });

  test('R151 · E, проход в обе стороны, герой в проёме, сохранение и снятие v'+version,()=>{
    let g=scene(spec);
    assert.ok(addStock(g,'gate',1));
    assert.ok(edit(g,'gate'));
    g.h.x=280;
    const closed=gateAt(g,288,192);
    assert.match(promptFor(g).label,/Открыть калитку/);
    use(g);
    g=reload(g);
    assert.equal(toggleDoor(g,closed),false);
    assert.equal(read(g),'openGate');
    assert.equal(horizontal(g,g.h,320),320);
    g.h.x=296;
    use(g);
    assert.equal(read(g),'openGate');
    g.h.x=312;
    g.h.face=-1;
    assert.equal(horizontal(g,g.h,264),264);
    assert.match(promptFor(g).label,/Закрыть калитку/);
    use(g);
    assert.equal(horizontal(g,g.h,264),310);
    use(g);
    assert.equal(read(g),'openGate');
    assert.ok(edit(g));
    assert.equal(stockCount(g,'gate'),1);
    assert.equal(edit(g,'openGate'),null);
    assert.ok(edit(g,'gate'));
    assert.equal(read(g),'gate');
  });

  test('R135 · открытая калитка оставляет видимой фоновую стену v'+version,()=>{
    const g=scene(spec);
    assert.ok(place(g.grid,288,192,'wall','back',g.map.baseAt).ok);
    for (const front of [null,'openGate']) {
      if (front) assert.ok(place(g.grid,288,192,front,'front',g.map.baseAt).ok);
      const b=new Screen(64,64);
      b.offsetY=-176;
      drawTerrain(b,g,272);
      for (let i=0;i<256;i++) {
        const pixel=b.data[(16+(i>>4))*64+16+(i%16)];
        assert.equal(pixel,houseTile(front)?.data[i] || houseTile('wall').data[i]);
      }
    }
  });
}

test('Чертёж различает три фона, сохраняет проход и один раз списывает каждый блок',()=>{
  let g=scene();
  const parts=['floor','fence','openGate','paving'];
  for (const [i,id] of parts.entries()) assert.ok(place(g.grid,i*16,80,id,'front').ok);
  for (const [i,id] of ['wall','stone','dirt'].entries()) assert.ok(place(g.grid,i*16,80,id,'back').ok);
  g.blueprint=captureBlueprint(g,{x:0,y:5,width:4,height:1});
  g=reload(g);
  const cost={floor:1,fence:1,gate:1,paving:1,wall:1,stone:1,dirt:1};
  assert.deepEqual(blueprintCost(g.blueprint),cost);
  for (const id of Object.keys(cost)) if (id!=='wall') assert.ok(addStock(g,id,1));
  const app={blueprint:{...openBlueprint(g),anchor:{x:-2,y:6}}};
  const build=()=>clickBlueprint(g,app,0,0,false,'blueprint-build');
  const before=JSON.stringify([g.grid,g.pack]);
  assert.equal(build(),false);
  assert.equal(JSON.stringify([g.grid,g.pack]),before);
  assert.ok(addStock(g,'wall',1));
  const counts=Object.keys(cost).map(id=>stockCount(g,id));
  assert.equal(build(),true);
  assert.equal(build(),false);
  g=reload(g);
  assert.deepEqual(captureBlueprint(g,{x:-2,y:6,width:4,height:1}),g.blueprint);
  Object.keys(cost).forEach((id,i)=>assert.equal(stockCount(g,id),counts[i]-1,id));
});

test('Полный рюкзак сохраняет на месте открытую калитку и стену',()=>{
  const g=scene();
  for (const [id,layer] of [['openGate','front'],['wall','back']])
    assert.ok(place(g.grid,288,192,id,layer,g.map.baseAt).ok);
  addStock(g,'stone',999*g.pack.cells.length);
  for (const layer of ['front','back']) assert.equal(edit(g,null,layer),null);
  assert.equal(read(g),'openGate');
  assert.equal(read(g,'back'),'wall');
});

test('Калитка под станцией сохраняет опору при попытке открыть или снять',()=>{
  const g=scene();
  addStock(g,'gate',1);
  assert.ok(edit(g,'gate'));
  g.h.x=280;
  g.stations.push({x:296,y:192,item:'sawmill'});
  assert.equal(toggleDoor(g,gateAt(g,288,192)),false);
  assert.equal(edit(g),null);
  assert.equal(read(g),'gate');
  assert.equal(stockCount(g,'gate'),0);
});
