import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,tick,snapshot,STEP} from '../game/world.js';
import {presets} from '../game/difficulty.js';
import {addStock,stockCount} from '../game/inventory.js';
import {editPack} from '../game/pack-controls.js';
import {selectedBow,durability} from '../game/bow.js';

const saved=g=>JSON.parse(JSON.stringify(snapshot(g)));
const reload=g=>createGame(saved(g));
function run(g,n,input={}) {for(let i=0;i<n;i++)tick(g,STEP,input);}
function shoot(kind,species='fox',legacy=false) {
  const g=legacy?createGame():createGame(undefined,species,{size:'small',seed:42,generatorVersion:9},presets[3]);
  addStock(g,'bow',1);
  addStock(g,'arrow',12);
  addStock(g,'poisonArrow',3);
  for(const [item,slot] of [['sword','mainHand'],['bow','offHand']]){
    const app={};
    editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
    assert.ok(editPack(g,app,'wear:'+slot));
  }
  for(let i=0;i<(legacy?42:190);i++)tick(g,STEP,{right:true,jump:i===130});
  if(species==='cat')tick(g,STEP,{ability:true});
  if(kind==='charged')run(g,84,{charge:true});
  const m=g.slimes[legacy?2:0],aim={x:m.x,y:m.y-12};
  tick(g,STEP,kind==='charged'?{bowAim:aim}:{cast:{kind,...aim}});
  assert.equal(g.sparks.length,1);
  return g;
}
const costs=g=>[stockCount(g,'arrow'),stockCount(g,'poisonArrow'),durability(selectedBow(g)),g.h.stamina];

for (const kind of ['arrow','poisonArrow','charged'])for(const species of ['fox','cat'])
test('#596 · '+species+' '+kind+' reaches the first slime after two reloads without a second payment',()=>{
  const g=shoot(kind,species),r=reload(reload(g));
  assert.deepEqual(r.sparks,g.sparks);
  assert.deepEqual(costs(r),costs(g));
  assert.equal(r.sparks[0].power,(species==='cat'?3:1)*(kind==='charged'?2:1));
  const target=g.slimes[0],restored=r.slimes[0];
  run(g,180);
  run(r,180);
  assert.equal(r.sparks.length,0);
  assert.ok(target.hp<54);
  assert.equal(restored.hp,target.hp);
  assert.deepEqual(costs(r),costs(g));
  assert.equal(r.professions.combat.xp,1);
});

test('#596 · old saves and malformed arrows do not spawn shots or invalidate a good neighbour',()=>{
  const data=saved(shoot('arrow')), [shot]=data.surfaceArrows;
  for(const patch of [{power:3,fromShadow:true},{charged:true,kind:'poisonArrow',power:2},
    {dx:0,dy:0},{age:.8},{age:-1},{x:1e9},{y:null},{protectedOrigin:1},{kind:'spark'}]){
    const r=createGame({...data,surfaceArrows:[null,{...shot,...patch},shot]});
    assert.ok(r.used);
    assert.deepEqual(r.sparks,[shot]);
  }
  delete data.surfaceArrows;
  assert.deepEqual(createGame(data).sparks,[]);
});

for(const legacy of [false,true])test('#597 · poison keeps its remaining interval and ticks only once, legacy='+legacy,()=>{
  const g=shoot('poisonArrow','fox',legacy),i=legacy?2:0;
  for(let j=0;j<90 && !g.slimes[i].arrowPoison;j++)tick(g,STEP);
  run(g,46);
  const hp=g.slimes[i].hp;
  assert.ok(g.slimes[i].arrowPoison>0);
  let r=reload(reload(g));
  for(let j=0;j<90;j++){
    assert.equal(r.slimes[i].arrowPoison,g.slimes[i].arrowPoison);
    assert.equal(r.slimes[i].hp,g.slimes[i].hp);
    tick(r,STEP);
    tick(g,STEP);
  }
  r=reload(r);
  run(r,125);
  assert.equal(r.slimes[i].hp,hp-10);
  assert.equal(r.professions.combat.xp,1);
});

test('#597 · damaged poison timers cannot schedule another hit',()=>{
  const g=shoot('poisonArrow');
  run(g,65);
  const data=saved(g),m=data.encounters.live[0];
  assert.ok(m.arrowPoison>0);
  for(const timer of [-1,2,'1',null,undefined]){
    m.arrowPoison=timer;
    const r=createGame(data);
    run(r,130);
    assert.equal(r.slimes[0].hp,m.hp);
  }
});
