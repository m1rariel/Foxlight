import {prepare} from './arena-tactics.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, dark, promptFor, snapshot } from '../game/world.js';
import { BEACON, ground } from '../game/valley.js';
import { W,H } from '../game/art.js';
import { session } from '../game/session.js';
import { viewport } from '../game/viewport.js';
import { unlocked } from '../game/gates.js';
import { materialAt } from '../game/grid.js';
import { addStock } from '../game/inventory.js';
import { levelFor, MAX_LEVEL, PROFESSION_IDS } from '../game/professions.js';
import { dailyRareEvent, rareEventAt } from '../game/rare-event.js';
import { finaleDestination, finaleRoute, hasStoryVictory } from '../game/finale.js';
import { drawFinaleRunes, storyEclipseVisible } from '../game/finale-art.js';
import { act, run, walk } from './material-route.mjs';
import { clearMini, playSurfacePair, pressE, reachSite, reachSky, reloadFinale, towerColumn, use } from './finale-route.mjs';

const beacon={x:BEACON,y:ground(BEACON)};
const create=(size,seed=0)=>createGame(undefined,'fox',{size,seed,generatorVersion:9},{mode:0});
const sizes=['small','medium','large'];
const required=finaleRoute.map(p=>p.biome);
const finds=(g,biome)=>[g.miniSites.find(p=>p.biome===biome),g.gates.find(p=>p.biome===biome)];
const saveAt=(g,point,data)=>createGame({...snapshot(g),x:point.x,y:point.y,...data});

function litRunes(g) {
  const lit=[];
  drawFinaleRunes({w:W,h:H,offsetY:0,r(){},stamp(){},glow:x=>lit.push(x)},g,BEACON-100);
  return lit;
}

for (const size of sizes) {
  test(size+' · the three pairs, rebuilt beacon approach, finale and a skipped dungeon after reload',t=>{
    const world=create(size);
    // Checkpoint with steel equipment and potions, four starter resources and dirt. Gathering
    // those four from scratch is covered by story.test.mjs.
    let g=saveAt(world,{x:820,y:beacon.y},{bag:[1,1,1,1],dirt:50,keeperNoteRead:true});
    prepare(g,3,false);
    addStock(g,'healingPotion',5);
    assert.equal(g.finale.completed,false);
    use(g,'beacon');
    assert.ok(g.lit && g.knowsSpark);
    assert.deepEqual(litRunes(g),[]);

    assert.equal(hasStoryVictory(g),false);
    for (const [i,biome] of required.entries()) {
      walk(g,109);
      use(g,'home');
      const [site,gate]=finds(g,biome);
      assert.ok(site && gate && !unlocked(g,gate));
      assert.equal(finaleDestination(g).x,site.x);
      if (biome==='sky') {
        const column=towerColumn(g,site,gate);
        walk(g,column);
        g=reachSky(g,site,gate,column);
      } else g=playSurfacePair(g,site,gate);
      assert.equal(hasStoryVictory(g),true);
      assert.ok(unlocked(g,g.gates.find(p=>p.biome===biome)));
      assert.deepEqual(litRunes(g),[90,100,110].slice(0,i+1));
      assert.equal(g.finale.completed,false);
      assert.equal(snapshot(g).finale,undefined);
    }
    assert.deepEqual([...g.bossWins],required);
    assert.deepEqual([...g.miniWins],required);
    assert.equal(unlocked(g,g.gates.find(p=>p.color==='black')),false);
    assert.equal(finaleDestination(g).x,BEACON);
    const levels=Object.fromEntries(PROFESSION_IDS.map(id=>[id,levelFor(g.professions[id].xp)]));
    t.diagnostic(JSON.stringify(levels));
    assert.ok(Object.values(levels).some(level=>level<MAX_LEVEL));
    for (const id of ['fishing','smithing','alchemy','cooking','magic']) assert.equal(levels[id],1,id);
    assert.equal(Object.keys(g.h.choices).length,0);
    assert.equal(g.greenPortal.claimed,false);

    reachSite(g,beacon);
    // The beacon interaction radius can leave another dirt tile in the
    // way. Walk to the exposed edge before swinging the pickaxe.
    walk(g,812);
    act(g,784,160);
    act(g,832,144,'dirt');
    g=reloadFinale(g);
    assert.equal(materialAt(g.grid,784,160,'front',g.map.baseAt),null);
    assert.equal(materialAt(g.grid,832,144,'front',g.map.baseAt),'dirt');
    assert.equal(g.finale.completed,false);
    assert.deepEqual(litRunes(g),[90,100,110]);
    reachSite(g,beacon);
    use(g,'studyFire');
    assert.equal(g.finale.completed,false);
    use(g,'storyFinale');
    assert.match(g.toast,/Затмение снято/);
    assert.deepEqual(snapshot(g).finale,{completed:true});
    const coins=g.coins;
    g=reloadFinale(g);
    assert.equal(g.finale.completed,true);
    assert.deepEqual(litRunes(g),[90,100,110]);
    assert.ok(g.knownRecipes.has('R157'));
    assert.equal(g.coins,coins);

    walk(g,109);
    use(g,'home');
    reachSite(g,g.gates.find(p=>p.color==='blue'));
    pressE(g);
    assert.equal(g.expedition?.portal.color,'blue');
    g=reloadFinale(g);
    assert.equal(g.finale.completed,true);
    assert.equal(g.expedition?.portal.color,'blue');
    pressE(g);
    assert.ok(!g.expedition);
  });

  test(size+' · all three signs and red gates on five seeds',()=>{
    for (const seed of [0,1,42,147,999999]) {
      const g=create(size,seed);
      assert.ok(g.finale);
      for (const biome of required) {
        const [site,gate]=finds(g,biome);
        assert.ok(site && gate,biome+' / '+seed);
        assert.equal(unlocked(g,gate),false);
        const atSign=saveAt(g,site,{});
        assert.equal(promptFor(atSign)?.type,'miniSign');
        pressE(atSign);
        assert.equal(atSign.miniBoss?.biome,biome);
        const atGate=saveAt(g,gate,{});
        pressE(atGate);
        assert.ok(!atGate.expedition);
      }
    }
  });
}

test('the blocked Valley sign explains E after reload and recovers when the player clears the wall',()=>{
  const original=create('small');
  const [site]=finds(original,'valley');
  assert.deepEqual([site.x,site.y],[512,208]);
  let g=saveAt(original,site,{dirt:2});
  assert.match(promptFor(g)?.label,/Вызвать мини-босса/);
  act(g,544,192,'dirt');
  act(g,544,176,'dirt');
  g=reloadFinale(g);
  for(const y of [192,176]) assert.equal(materialAt(g.grid,544,y,'front',g.map.baseAt),'dirt');
  assert.equal(g.dirt,0);

  const blocked= /Освободи и выровняй площадку/;
  assert.match(promptFor(g)?.label,blocked);
  const idle=reloadFinale(g);
  run(idle,1);
  pressE(g);
  assert.match(g.toast,blocked);
  assert.ok(g.toastTime>0 && !g.miniBoss && !g.miniHealth.has('valley'));
  assert.deepEqual(snapshot(g),snapshot(idle));
  assert.equal(unlocked(g,g.gates.find(p=>p.biome==='valley')),false);

  run(g,1,{jump:true});
  assert.equal(g.h.grounded,false);
  assert.match(promptFor(g)?.label,/приземлись/);
  pressE(g);
  assert.match(g.toast,/приземлись/);
  assert.ok(!g.miniBoss);
  run(g,96);
  assert.ok(g.h.grounded);

  act(g,544,176);
  act(g,544,192);
  assert.equal(g.dirt,2);
  assert.match(promptFor(g)?.label,/Вызвать мини-босса/);
  clearMini(g,site);
  g=reloadFinale(g);
  const gate=g.gates.find(p=>p.biome==='valley');
  assert.ok(unlocked(g,gate));
  reachSite(g,gate);
  pressE(g);
  assert.equal(g.expedition?.portal,gate);
});

test('Space and movement survive a refused KeyE in the same keyboard frame',()=>{
  const original=create('small');
  const [site]=finds(original,'valley');
  const g=saveAt(original,site,{dirt:2});
  act(g,544,192,'dirt');
  act(g,544,176,'dirt');
  const blocked=JSON.stringify(snapshot(g));

  function replay(keys) {
    const key='foxlight.world.v2';
    const files=new Map([[key,blocked],['foxlight.active',key]]);
    const sounds=[];
    const app=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},
      sound:{enable(){},play(id){sounds.push(id);}}});
    const saved=()=>{
      app.save();
      return JSON.parse(files.get(key));
    };
    app.frame(1,W,H);
    for (const code of keys) app.keyDown(code);
    app.frame(51,W,H);
    const first=saved();
    for (let now=101;now<=851;now+=50) app.frame(now,W,H);
    return {first,last:saved(),sounds};
  }

  for (const keys of [['Space'],['Space','KeyA']]) {
    const control=replay(keys);
    const refused=replay([...keys,'KeyE']);
    assert.ok(Math.abs(control.first.y-194.9)<.1,control.first.y);
    if (keys.includes('KeyA')) assert.ok(control.first.x<site.x);
    assert.deepEqual(refused.first,control.first);
    assert.deepEqual(refused.last,control.last);
    assert.deepEqual(refused.sounds,control.sounds);
  }
});

for (const reset of ['release','pause','blur']) {
  test(`the next physical KeyE summons immediately after ${reset} between frames`,()=>{
    const original=create('small');
    const [site]=finds(original,'valley');
    const g=saveAt(original,site,{dirt:2});
    act(g,544,192,'dirt');
    act(g,544,176,'dirt');
    const key='foxlight.world.v2';
    const files=new Map([[key,JSON.stringify(snapshot(g))],['foxlight.active',key]]);
    const app=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},
      sound:{enable(){},play(){}}});
    let now=0;
    const frame=(ms=50)=>app.frame(now+=ms,W,H);
    const saved=()=>{
      app.save();
      return JSON.parse(files.get(key));
    };
    const valleyFight=()=>saved().miniSites.find(p=>p.biome==='valley').hp;
    frame();
    app.keyDown('KeyE');
    frame();
    assert.equal(valleyFight(),undefined);
    app.keyDown('Digit2');
    app.release('Digit2');
    frame();
    for (const y of [176,192]) {
      const current=createGame(saved());
      const cam=viewport(current,W,H);
      app.pointerDown('mouse',552-cam.x,y+8-cam.y,false,false);
      for (let i=0;i<17;i++) frame();
      app.release('mouse');
      for (let i=0;i<12;i++) frame();
      const cleared=createGame(saved());
      assert.equal(materialAt(cleared.grid,544,y,'front',cleared.map.baseAt),null);
    }
    const cleared=createGame(saved());
    assert.equal(cleared.dirt,2);
    assert.match(promptFor(cleared)?.label,/Вызвать мини-босса/);
    app.keyDown('KeyE'); // A repeated keydown while still held cannot summon.
    frame(10);
    assert.equal(valleyFight(),undefined);

    if (reset==='release') app.release('KeyE');
    else {
      if (reset==='pause') app.keyDown('Escape');
      else app.blur();
      assert.equal(app.status().mode,'help');
      app.keyDown('Escape');
      frame(1); // Restore the frame clock without advancing simulation.
    }
    app.keyDown('KeyE');
    frame(10);
    assert.ok(valleyFight()>0);
  });
}

test('E prioritizes ignition and all existing beacon lessons over the ready finale',()=>{
  const original=create('small');
  let g=saveAt(original,beacon,{bag:[1,1,1,1],bossWins:required});
  assert.ok(addStock(g,'lens',1));
  use(g,'beacon');
  assert.equal(g.finale.completed,false);
  // Migrate a lit save created before Spark was taught by ignition.
  g=saveAt(g,beacon,{knowsSpark:false});
  use(g,'learnSpark');
  use(g,'studyLens');
  use(g,'studyFire');
  assert.equal(g.finale.completed,false);
  assert.ok(g.knowsSpark && g.knownRecipes.has('R120') && g.knownRecipes.has('R157'));
  use(g,'storyFinale');
  assert.equal(g.finale.completed,true);
  g=reloadFinale(g);
  use(g,'beaconMenu');
  assert.equal(g.openBeaconMenu,true);
  assert.equal(snapshot(g).rareCall,undefined);
});

test('E finalizes an existing save in any victory order and persists before the periodic save',()=>{
  const original=create('small');
  const victories=['sky','frost','mushroom','valley'];
  const g=saveAt(original,beacon,{lit:true,knowsSpark:true,bossWins:victories,knownRecipes:['R157']});
  assert.deepEqual(litRunes(g),[90,100,110]);
  assert.equal(g.finale.completed,false);
  const key='foxlight.world.v2';
  const files=new Map([[key,JSON.stringify(snapshot(g))],['foxlight.active',key]]);
  let now=1;
  const app=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},
    sound:{enable(){},play(){}}});
  app.frame(now,W,H);
  app.keyDown('KeyQ');app.release('KeyQ');app.frame(now+=40,W,H);
  assert.equal(app.status().mode,'quest');
  app.keyDown('KeyQ');app.release('KeyQ');app.frame(now+=40,W,H);
  app.keyDown('KeyE');app.release('KeyE');
  for (let i=0;i<10;i++) app.frame(now+=55,W,H);
  const save=JSON.parse(files.get(key));
  assert.deepEqual(save.finale,{completed:true});
  assert.deepEqual(save.bossWins,victories);
  assert.equal(app.status().mode,'play');
  assert.equal(createGame(save).finale.completed,true);
  app.keyDown('KeyE');app.release('KeyE');
  for (let i=0;i<10;i++) app.frame(now+=55,W,H);
  assert.equal(app.status().mode,'beacon');
  assert.equal(JSON.parse(files.get(key)).rareCall,undefined);
});

test('the story eclipse and the rare eclipse follow separate state',()=>{
  const world=create('small'),conditions={lit:true,knowsSpark:true,bossWins:required,knownRecipes:['R157']};
  const normal=saveAt(world,beacon,conditions);
  assert.equal(rareEventAt(normal),null);
  assert.equal(storyEclipseVisible(normal,dark(normal)),true);
  use(normal,'storyFinale');
  assert.equal(storyEclipseVisible(normal,dark(normal)),false);

  let event;
  for (let day=1;day<365 && !event;day++) {
    const rolled=dailyRareEvent(world.mapSpec.seed,day);
    if(rolled?.id==='eclipse')event=rolled;
  }
  assert.ok(event);
  const rare=saveAt(world,beacon,{...conditions,clock:event.begins+1});
  assert.equal(rareEventAt(rare)?.id,'eclipse');
  use(rare,'storyFinale');
  assert.equal(rareEventAt(reloadFinale(rare))?.id,'eclipse');
  assert.equal(dark(rare),.92);
  rare.clock=event.ends;
  run(rare,1);
  assert.equal(rareEventAt(rare),null);
  assert.equal(rare.finale.completed,true);
});

test('completion requires all three named victories and a lit beacon',()=>{
  const original=create('small');
  for (const data of [{bossWins:required,lit:false},{bossWins:['valley','mushroom','frost'],lit:true}]) {
    const g=saveAt(original,beacon,{knowsSpark:true,finale:{completed:true},...data});
    assert.equal(g.finale.completed,false);
    assert.notEqual(promptFor(g)?.type,'storyFinale');
    pressE(g);
    run(g,72);
    assert.equal(snapshot(g).finale,undefined);
  }
  const valley=createGame();
  assert.equal(valley.finale,null);
  assert.equal(snapshot(valley).finale,undefined);
});
