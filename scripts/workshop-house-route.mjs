import assert from 'node:assert/strict';
import { createGame, snapshot, promptFor, STEP } from '../game/world.js';
import { stockCount } from '../game/inventory.js';
import { materialAt } from '../game/grid.js';
import { workshopPlans } from '../game/workshop.js';
import { run, walk, act, craft, logs } from './material-route.mjs';

const reload = g => createGame(JSON.parse(JSON.stringify(snapshot(g))));
const at = (g,x,y) => materialAt(g.grid,x,y,'front',g.map.baseAt);
const plans = workshopPlans;

export function use(g,type) {
  assert.equal(promptFor(g)?.type,type);
  run(g,1,{press:true,use:true});
  run(g,90);
}

export function travel(g,x) {
  for(let i=0;i<9000;i++) {
    const dx=x-g.h.x;
    const enemy=g.slimes.find(m=>m.respawn<=0 && Math.hypot(m.x-g.h.x,m.y-g.h.y)<60);
    if (Math.abs(dx)<1 && g.h.grounded && !g.h.vx && !g.h.action && !enemy) return;
    const stop=g.h.vx*Math.abs(g.h.vx)/(2*960);
    run(g,1,{left:dx-stop<-.5,right:dx-stop>.5,jump:Math.abs(dx)>32 && g.h.grounded,
      slash:!!enemy,aim:enemy?.x});
  }
  assert.fail(JSON.stringify({x:g.h.x,y:g.h.y,target:x}));
}

function gather(g) {
  const sand = g.workshopSites.find(s=>s.item==='sand');
  travel(g,sand.x);
  for(let i=0;i<2;i++) {
    if(i) { travel(g,190); run(g,53/STEP); travel(g,sand.x); }
    run(g,100);
    assert.equal(promptFor(g)?.entity,sand);
    use(g,'workshop');
  }
  assert.equal(stockCount(g,'sand'),2);
  travel(g,32);
  logs(g,28);
}

function mine(g) {
  for(let floor=0;floor<70 && stockCount(g,'ironOre')<14;floor++) {
    const y=g.h.y;
    if(y>=640) for(const row of [y-16,y]) for(const dx of [-16,-32,16,32]) {
      if(at(g,264+dx,row)) act(g,264+dx,row);
    }
    // The fourteenth ore is beyond pickaxe reach from the shaft.
    if(y===672) {
      act(g,264,y);
      walk(g,248);
      act(g,216,656);
      walk(g,264);
      continue;
    }
    if(stockCount(g,'ironOre')>=14) break;
    act(g,264,y);
  }
  assert.ok(stockCount(g,'ironOre')>=14,String(stockCount(g,'ironOre')));
  for(let i=0;g.h.y>208 && i<100;i++) act(g,264,g.h.y-16,'stone',true);
  assert.equal(g.h.y,208);
}

export function buildWorkshopSupplies() {
  let g=createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:7},{mode:0});
  const x=g.recipeSites.abandoned.x;
  travel(g,x+10);
  use(g,'abandoned');
  travel(g,x-14);
  use(g,'modelLadder');
  g=reload(g);
  assert.ok(g.modelLadder && plans.every(id=>!g.knownRecipes.has(id)));
  travel(g,x+10);
  use(g,'abandoned');
  g=reload(g);
  assert.ok(!g.modelLadder && plans.every(id=>g.knownRecipes.has(id)));
  gather(g);
  walk(g,264);
  craft(g,'R001',true);
  mine(g);
  run(g,1,{left:g.workbenches[0].x>g.h.x,right:g.workbenches[0].x<g.h.x});
  run(g,20);
  craft(g,'R003',true);
  for(let i=0;i<7;i++) craft(g,'R014');
  craft(g,'R032');
  craft(g,'R034');
  walk(g,272);
  run(g,1,{right:true});
  run(g,20);
  craft(g,'R004',true);
  craft(g,'R035');
  for(let i=0;i<7;i++) craft(g,'R030');
  walk(g,256);
  run(g,1,{left:true});
  run(g,20);
  craft(g,'R005',true);

  for(const id of plans) craft(g,id);
  assert.equal(stockCount(g,'wood'),0);
  return reload(g);
}
