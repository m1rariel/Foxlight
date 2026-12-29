import test from 'node:test';
import assert from 'node:assert/strict';
import atlas from '../assets/foxlight/creatures/atlas.json' with {type:'json'};
import {createGame, snapshot, STEP, tick} from '../game/world.js';
import {tickEncounters} from '../game/encounters.js';
import {rates} from '../game/encounter-rates.js';
import {blocked,editBlock} from '../game/terrain.js';
import {tickCaveLife} from '../game/cave-life.js';
import {addStock} from '../game/inventory.js';

const world=seed=>createGame(undefined,'fox',{size:'small',seed,generatorVersion:9});

// #123. Separate checkpoints on generated terrain. Clear the population between
// samples, but keep the normal species roll, habitat checks and spawn timer.
const stops={
  valley:[[42,400,208],[42,980,192]],
  mushroom:[[42,-2000,144]],
  jungle:[[42,2320,160]],
  desert:[[147,4179,224]],
  frost:[[42,-5400,128],[0,-4424,752]],
  crystal:[[42,-6656,1104]],
  depths:[[42,-6992,1440]],
  sky:[[42,-5984,-256]],
};

test('#123: eight habitats spawn exactly the 48 ordinary atlas species',()=>{
  const all=new Set();
  for(const [zone,route] of Object.entries(stops)){
    const seen=new Set();
    for(const [seed,x,y] of route){
      const g=world(seed);
      assert.equal(blocked(g,x,y),false,zone);
      assert.equal(g.map.biomeAt(x,y-1),zone);
      Object.assign(g.h,{x,y});
      g.cam=x-256;
      g.camY=y-144;
      g.used=true;
      g.encounters.initial=0;
      for(let i=0;i<45000 && seen.size<6;i++){
        g.slimes.length=0;
        tickEncounters(g,1/60);
        const m=g.slimes[0];
        if(!m || m.zone!==zone || m.elite || m.tutorial || m.awakened)continue;
        assert.equal(g.map.biomeAt(m.x,m.y-1),zone,m.id);
        if(!seen.has(m.id)){
          const saved=JSON.parse(JSON.stringify(snapshot(g)));
          const reloaded=createGame(saved);
          assert.deepEqual(snapshot(reloaded).encounters.live,saved.encounters.live,m.id);
        }
        seen.add(m.id);
      }
    }
    assert.deepEqual(seen,new Set(Object.keys(rates[zone].weights)),zone);
    assert.equal(seen.size,6,zone);
    for(const id of seen){
      assert.ok(!all.has(id),id);
      all.add(id);
    }
  }
  assert.equal(all.size,48);
  assert.deepEqual(all,new Set(atlas.creatures.map(a=>a.id)));
});

// #113 residents are independent of the 48 combat species.
test('#123: four torch routes at generated v9 cave sites',()=>{
  function checkpoint(id,x,y){
    const g=world(42);
    assert.equal(blocked(g,x,y),false);
    Object.assign(g.h,{x,y,grounded:true});
    addStock(g,'torch',1);
    const m=g.caveLife.find(c=>c.id===id);
    const edit=(x,y,material)=>assert.ok(editBlock(g,{x,y,place:!!material,material}),id);
    return {g,m,edit,step:()=>tickCaveLife(g,STEP)};
  }
  {
    const {m,edit,step}=checkpoint('shade',648,784);
    step();assert.equal(m.mode,'approach');
    edit(640,768,'torch');step();assert.equal(m.mode,'retreat');
    edit(640,768);step();assert.equal(m.mode,'approach');
  }
  {
    const {g,edit,step}=checkpoint('eater',728,800);
    edit(752,784,'torch');step();
    const torch=g.decor.find(d=>d.x===752 && d.y===784);
    assert.equal(torch.out,5);
    for(let i=0;i<599;i++)step();
    assert.ok(torch.out>0);
    step();assert.equal(torch.out,undefined);
  }
  {
    const {m,edit,step}=checkpoint('moth',1064,928);
    edit(1056,912,'torch');step();assert.equal(m.dir,-1);
    edit(1056,912);edit(1088,912,'torch');step();assert.equal(m.dir,1);
  }
  {
    const {g,m,edit}=checkpoint('watcher',1784,1680);
    g.used=true;
    const run=(steps,input)=>{for(let i=0;i<steps;i++)tick(g,STEP,input);};
    run(60);
    edit(1744,1664,'torch');
    const initial=m.x;
    run(18,{right:true});run(40);
    assert.ok(g.h.x-initial>20);
    assert.equal(m.mode,'still');
    assert.equal(m.x,initial);
    addStock(g,'stone',1);
    edit(1760,1664,'stone');run(60);
    assert.equal(m.mode,'approach');
    assert.ok(m.x>initial+10 && m.x<g.h.x);
    const stop=m.x;
    edit(1760,1664);run(60);
    assert.equal(m.mode,'still');
    assert.equal(m.x,stop);
  }
});
