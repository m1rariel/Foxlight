import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, promptFor, snapshot } from '../game/world.js';
import { yardSites } from '../game/yard-discovery.js';
import { blocked } from '../game/terrain.js';
import { dialogueView, dialogueAction } from '../game/dialogue.js';
import { followTrails, meet, speaker } from '../game/resident-journal.js';
import { addStock } from '../game/inventory.js';
import { noteHarvest } from '../game/professions.js';
import { beds } from '../game/valley.js';
import { run } from './material-route.mjs';
import { approach } from './resident-route.mjs';

const world=seed=>createGame(undefined,'fox',{seed,size:'small',generatorVersion:9});
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const person=(g,role)=>g.residents.find(p=>p.role===role);
const point=(g,id)=>yardSites(g).find(p=>p.id===id);
function stand(g,{x,y=g.map.ground(x)}) {
  assert.equal(blocked(g,x,y),false,String(x));
  Object.assign(g.h,{x,y,vx:0,vy:0,grounded:true});
  return promptFor(g);
}
function use(g,id) {
  assert.equal(promptFor(g)?.entity?.id,id);
  run(g,1,{press:true,use:true});
  run(g,60);
}
function enterBlue(g,gate) {
  assert.deepEqual(g.gates.find(p=>p.color==='blue'),gate);
  g.lit=true;
  assert.equal(stand(g,gate)?.type,'portal');
  run(g,1,{press:true,use:true});
  assert.deepEqual(g.expedition?.portal,gate);
}

test('small/12: the relocated carpenter sells the chair after reload and the blue gate still opens',()=>{
  let g=world(12);
  const gate=g.gates.find(p=>p.color==='blue');
  g.residentJournal.carpenter={step:6};
  g.workbenches.push({x:248,y:208});
  g.knownRecipes.add('R150');
  g.coins=10;
  stand(g,point(g,'R155'));
  use(g,'R155');
  const {site,home}=person(g,'carpenter');
  assert.equal(site.x,home.x);
  assert.equal(stand(g,point(g,'R142'))?.entity?.id,'R142');
  g=reload(g);
  assert.equal(speaker(stand(g,home)),'carpenter');
  stand(g,point(g,'R142'));
  use(g,'R142');
  assert.equal(g.coins,10);
  assert.ok(!g.knownRecipes.has('R142'));
  use(g,'R142');
  g=reload(g);
  assert.equal(g.coins,6);
  assert.ok(g.knownRecipes.has('R142'));
  enterBlue(g,gate);
});

for(const seed of [306,463])test('small/'+seed+': the latch and blue gate both work after reload',()=>{
  let g=world(seed);
  const gate=g.gates.find(p=>p.color==='blue'),latch=point(g,'R151').x;
  g=reload(g);
  assert.equal(point(g,'R151').x,latch);
  approach(g,latch);
  use(g,'R151');
  g=reload(g);
  assert.ok(g.knownRecipes.has('R151'));
  assert.equal(point(g,'R151').x,latch);
  assert.equal(stand(g,point(g,'R156'))?.entity?.id,'R156');
  enterBlue(g,gate);
});

for(const seed of [195,256,334,384,453])test('small/'+seed+': jungle gardener, six chapters, diary and relocation',()=>{
  let g=world(seed);
  const gardener=()=>person(g,'gardener');
  const location=()=>dialogueView(g,{mode:'resident-book'}).location;
  assert.equal(g.residents.length,9);
  const {camp,home}=gardener();
  assert.equal(g.map.biomeAt(camp.x,camp.y-1),'jungle');
  assert.equal(speaker(stand(g,camp)),'gardener');
  const app={mode:'dialogue',talk:{role:'gardener',greetings:meet(g,'gardener')}};
  const act=(id='talk-main')=>dialogueAction(g,app,id);
  function finish(step) {
    assert.equal(dialogueView(g,app).primary,'Завершить');
    act();
    assert.equal(g.residentJournal.gardener.step,step);
    act();
  }
  assert.equal(location(),'Джунгли · X '+camp.x);
  act();
  act('talk-answer:1');
  act();
  act();
  addStock(g,'mintSeeds',2);
  finish(2);
  act();
  stand(g,g.workshopSites.find(s=>s.item==='mintSeeds'));
  followTrails(g);
  stand(g,{x:beds[1]});
  followTrails(g);
  stand(g,camp);
  finish(3);
  act();
  addStock(g,'mint',1);
  noteHarvest(g.professions,0);
  use(g,'R133');
  stand(g,point(g,'R158'));
  use(g,'R158');
  stand(g,camp);
  finish(4);
  act();
  assert.ok(meet(g,'merchant').length);
  finish(5);
  act();
  g=reload(g);
  assert.deepEqual(gardener().camp,camp);
  assert.equal(location(),'Джунгли · X '+camp.x);
  assert.equal(speaker(stand(g,camp)),'gardener');
  addStock(g,'flowerBox',1);
  finish(6);
  assert.equal(location(),'Лисья долина · X '+home.x);
  assert.equal(speaker(stand(g,home)),'gardener');
  g=reload(g);
  assert.equal(location(),'Лисья долина · X '+home.x);
  assert.equal(speaker(stand(g,home)),'gardener');
  assert.notEqual(speaker(stand(g,camp)),'gardener');
});
