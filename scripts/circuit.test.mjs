import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, tick, STEP, promptFor } from '../game/world.js';
import { addStock } from '../game/inventory.js';
import { editBlock } from '../game/terrain.js';
import { doorAt } from '../game/house.js';
import { surface } from '../game/art.js';
import { includes } from '../game/ui.js';
import {
  restoreCircuit, circuitDelta, openCircuit, paintCircuit, clickCircuit, circuitPrompt,
  useCircuit, tickCircuit, wiredDoor, canWire,
} from '../game/circuit.js';

const door=[296,184], a=[248,200], b=[280,200], gate=[264,168];
const opened=g=>doorAt(g,288,192)?.open;

function setup(spec) {
  const g=createGame(undefined,'fox',spec);
  Object.assign(g.h,{x:264,y:208,grounded:true});
  g.used=true;
  restoreCircuit(g,null);
  assert.equal(canWire(g),false);
  addStock(g,'door',2);
  assert.ok(editBlock(g,{x:288,y:192,material:'doorBottom',place:true}));
  assert.equal(canWire(g),true);
  const app={cam:23,viewTop:-12,hits:[],circuit:openCircuit(g),px:0,py:0};
  const screen=surface(512,288);
  function click(action,secondary=false) {
    app.hits=[];
    paintCircuit(screen,g,app);
    let x,y;
    if (typeof action==='string') {
      const target=app.hits.find(h=>h.id===action);
      assert.ok(target,action);
      x=target.x+target.w/2;
      y=target.y+target.h/2;
    } else {
      x=action[0]-app.cam;
      y=action[1]+app.viewTop;
    }
    const hit=app.hits.find(h=>includes(h,x,y));
    assert.equal(hit?.id,typeof action==='string'?action:undefined);
    return clickCircuit(g,app,x,y,secondary,hit?.id);
  }
  function build(...steps) { for (const action of steps) click(action); }
  function press(x) {
    g.h.x=x;
    const prompt=circuitPrompt(g);
    assert.equal(prompt?.type,'circuit');
    assert.ok(useCircuit(g,prompt.entity));
  }
  return {g,app,click,build,press};
}

for (const kind of ['button','lever','switch']) test(kind+' works through either door half and does not close on the player',()=>{
  const {g,build,press,click}=setup();
  build(kind,a,'wire',a,kind==='lever'?[296,200]:door);
  assert.equal(click('done'),true);
  assert.ok(wiredDoor(g,doorAt(g,288,192)));
  press(248);
  assert.ok(opened(g));
  if (kind!=='button') press(248);
  else tickCircuit(g,2);
  assert.equal(opened(g),false);
  press(248);
  g.h.x=296;
  if (kind==='button') tickCircuit(g,2);
  else {
    g.circuit.nodes[0].on=false;
    tickCircuit(g,0);
  }
  assert.ok(opened(g));
  g.h.x=316;
  tickCircuit(g,.01);
  assert.equal(opened(g),false);
  assert.equal(useCircuit(g,g.circuit.nodes[0]),false);
});

test('crossing red and blue lines stay independent through switching and disconnection',()=>{
  const {g,build,press}=setup({seed:42,size:'small',generatorVersion:7});
  assert.ok(editBlock(g,{x:224,y:192,material:'doorBottom',place:true}));
  build('lever',a,'switch',b,'color0',a,door,'color1',b,[232,184]);
  const left=()=>doorAt(g,224,192).open;
  press(248);
  assert.deepEqual([left(),opened(g)],[false,true]);
  press(280);
  assert.deepEqual([left(),opened(g)],[true,true]);
  g.h.x=264;
  build('color1',a,door);
  assert.equal(g.circuit.links.length,2);
  build('color0',a,door);
  assert.deepEqual([left(),opened(g)],[true,false]);
  assert.equal(wiredDoor(g,doorAt(g,288,192)),false);
  assert.equal(g.circuit.links[0].color,1);
});

for (const kind of ['and','or','not']) test(kind+' truth table through the editor',()=>{
  const {g,build,press}=setup();
  build('lever',a,b,kind,gate,'wire',gate,door,a,gate);
  if (kind!=='not') build(b,gate);
  for (const [x,y] of [[false,false],[true,false],[true,true],[false,true]]) {
    if (x!==g.circuit.nodes[0].on) press(248);
    if (y!==g.circuit.nodes[1].on) press(280);
    assert.equal(opened(g),kind==='and'?x&&y:kind==='or'?x||y:!x);
  }
});

test('pressure needs feet on the plate, motion uses the configured radius',()=>{
  const {g,build,click}=setup();
  build('pressure',a,'wire',a,door);
  assert.equal(opened(g),false);
  g.h.x=248;
  g.h.grounded=false;
  tickCircuit(g,0);
  assert.equal(opened(g),false);
  g.h.grounded=true;
  tickCircuit(g,0);
  assert.ok(opened(g));
  click(a,true);
  assert.equal(opened(g),false);
  g.h.x=264;
  build('motion',a,'minus','minus','wire',a,door);
  assert.equal(opened(g),false);
  g.h.x=248;
  tickCircuit(g,0);
  assert.ok(opened(g));
});

test('daily clock pulse at chosen hour and minute repeats on the next day',()=>{
  const {g,build}=setup();
  build('time',a,'hourPlus','plus','wire',a,door);
  assert.equal(g.circuit.nodes[0].value,1141);
  for (const day of [0,1]) {
    for (const minutes of [1140,1141,1142]) {
      g.clock=(minutes-1040)/5+day*288;
      tickCircuit(g,0);
      assert.equal(opened(g),minutes===1141);
    }
  }
});

test('timer shared by two targets advances once per step, pauses on low input and survives reload',()=>{
  const {g,build,press}=setup();
  build('timer',gate,'minus','lever',a,'not',b,'wire',gate,door,gate,b,a,gate);
  tickCircuit(g,4);
  assert.equal(opened(g),false);
  press(248);
  for(let i=0;i<180;i++) tickCircuit(g,1/60);
  const save=JSON.parse(JSON.stringify(circuitDelta(g)));
  restoreCircuit(g,save);
  assert.equal(opened(g),false);
  tickCircuit(g,1);
  assert.ok(opened(g));
  assert.equal(g.circuit.nodes[2].on,false);
  tickCircuit(g,4);
  assert.equal(opened(g),false);
  tickCircuit(g,4);
  assert.ok(opened(g));
  press(248);
  assert.equal(opened(g),false);
});

test('cycle, stale door, invalid coordinates, corrupt links and remote edits are rejected',()=>{
  const {g,app,build}=setup();
  build('not',a,b,[488,120],'wire',a,b,b,a);
  assert.equal(app.circuit.hint,'Петля в схеме');
  assert.equal(g.circuit.nodes.length,2);
  build(b,door);
  const save=circuitDelta(g);
  save.circuit.nodes.push(null,{kind:'__proto__',x:208,y:192},{kind:'lever',x:16000000,y:192});
  save.circuit.links.push(null,{from:1,to:0,color:0},{from:0,to:0,color:3},{from:999,to:0,color:0});
  restoreCircuit(g,save);
  assert.equal(g.circuit.nodes.length,3);
  assert.equal(g.circuit.links.length,2);
  assert.ok(editBlock(g,{x:288,y:192}));
  tickCircuit(g,.01);
  assert.equal(g.circuit.links.length,1);
  assert.equal(opened(g),undefined);
  assert.ok(canWire(g));
});

for (const spec of [undefined,{seed:42,size:'small',generatorVersion:7}]) {
  test('E operates a connected lever after saving and loading v'+(spec?.generatorVersion??1),()=>{
    const {g,build}=setup(spec);
    build('lever',a,'wire',a,door);
    const reload=source=>createGame(JSON.parse(JSON.stringify(snapshot(source))));
    const play=reload(g);
    assert.equal(promptFor(play).type,'circuit');
    tick(play,STEP,{press:true,use:true});
    for(let i=0;i<65;i++) tick(play,STEP);
    assert.ok(opened(play));
    const loaded=reload(play);
    assert.ok(opened(loaded));
    assert.equal(loaded.circuit.links[0].from.on,true);
    assert.equal(loaded.circuit.links[0].to.kind,'door');
    loaded.h.x=312;
    assert.notEqual(promptFor(loaded)?.type,'closeDoor');
    assert.deepEqual(circuitDelta(loaded),circuitDelta(play));
  });
}

test('a dismantled door does not transfer its connection to a replacement',()=>{
  const {g,click,build}=setup();
  build('lever',a,'wire',a,door);
  assert.ok(editBlock(g,{x:288,y:176}));
  tickCircuit(g,STEP);
  assert.equal(g.circuit.links.length,0);
  assert.equal(g.circuit.nodes.length,1);
  assert.ok(canWire(g));
  build('motion',door);
  assert.ok(editBlock(g,{x:288,y:192,material:'doorBottom',place:true}));
  tickCircuit(g,STEP);
  assert.equal(wiredDoor(g,doorAt(g,288,192)),false);
  click(door,true);
  assert.equal(g.circuit.nodes.length,1);
  click(a,true);
  assert.deepEqual(circuitDelta(g),{});
  assert.ok(editBlock(g,{x:288,y:192}));
  assert.equal(canWire(g),false);
});

test('reject oversized wire data without changing the state of a manual door',()=>{
  const {g}=setup();
  restoreCircuit(g,{circuit:{nodes:[{x:0,y:192,kind:'lever',on:true},{x:288,y:192,kind:'door'}],
    links:[{from:0,to:1,color:2}]}});
  assert.equal(g.circuit.links.length,0);
  assert.equal(opened(g),false);
  assert.equal(wiredDoor(g,doorAt(g,288,192)),false);
});

test('reversed chains resample live inputs and follow rewiring without a change in link count',()=>{
  const a={kind:'lever',on:true}, b={kind:'lever',on:false};
  const timer={kind:'timer',elapsed:0,value:1}, gate={kind:'not'};
  const source={from:a,to:timer}, output={from:timer,to:gate};
  const g={circuit:{nodes:[gate,timer,a,b],links:[output,source]}};
  tickCircuit(g,1);
  assert.equal(gate.on,false);
  source.from=b;
  tickCircuit(g,0);
  assert.equal(timer.elapsed,0);
  assert.equal(gate.on,true);
  b.on=true;
  tickCircuit(g,1);
  assert.equal(gate.on,false);
  source.to=gate;
  output.to=timer;
  output.from=gate;
  g.circuit.nodes.reverse();
  tickCircuit(g,0);
  assert.equal(timer.elapsed,0);
  const replacement={kind:'timer',elapsed:0,value:2};
  g.circuit.nodes[g.circuit.nodes.indexOf(timer)]=replacement;
  output.to=replacement;
  b.on=false;
  tickCircuit(g,2);
  assert.equal(replacement.on,true);
  assert.equal(timer.on,false);
});
