import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,tick,snapshot,STEP} from '../game/world.js';
import {addStock} from '../game/inventory.js';
import {xp} from '../game/progression.js';

const spec={seed:42,size:'small',generatorVersion:9};
const saved=g=>JSON.parse(JSON.stringify(snapshot(g)));
const reload=g=>createGame(saved(g));
function run(g,n,input={}) {for(let i=0;i<n;i++)tick(g,STEP,input);}
function duel(zone,species='fox'){
  const g=createGame(undefined,species,spec);
  const p=g.miniSites.find(p=>p.biome===zone);
  g.slimes=[];
  g.encounters.remaining=60;
  Object.assign(g.h,{x:p.x,y:p.y,grounded:true});
  tick(g,STEP,{press:true,use:true});
  assert.equal(g.miniBoss.biome,zone);
  return g;
}
function shoot(g,kind){
  const m=g.miniBoss,hp=m.hp;
  if(kind==='ice')Object.assign(g,{lit:true,knowsSpark:true,grimoire:true,knowsIce:true});
  else {
    addStock(g,'bow',1);
    addStock(g,kind,1);
  }
  tick(g,STEP,{cast:{kind,x:m.x,y:m.y-12}});
  for(let i=0;i<35 && m.hp===hp;i++)tick(g,STEP);
  assert.equal(hp-m.hp,kind==='ice'?20:10);
}
const zones=createGame(undefined,'fox',spec).miniSites.map(p=>p.biome);
for(const zone of zones){
  test('#607 · '+zone+' poison deals one delayed hit across two loads',()=>{
    const g=duel(zone);
    shoot(g,'poisonArrow');
    const hp=g.miniBoss.hp;
    run(g,118);
    assert.equal(g.miniBoss.hp,hp);
    const r=reload(reload(g));
    assert.equal(r.miniBoss.arrowPoison,g.miniBoss.arrowPoison);
    for(const w of [g,r]){
      tick(w,STEP);
      assert.equal(w.miniBoss.hp,hp-10);
      run(w,135);
      assert.equal(w.miniBoss.hp,hp-10);
      assert.equal(w.professions.combat.xp,1);
    }
  });
  test('#608 · '+zone+' ice slows the attack clock only while chilled',()=>{
    const g=duel(zone);
    shoot(g,'ice');
    const m=g.miniBoss,t=m.time;
    run(g,30);
    assert.ok(Math.abs(m.time-t-30*STEP*.6)<1e-8);
    run(g,149);
    assert.equal(m.chill,0);
    const after=m.time;
    tick(g,STEP);
    assert.ok(Math.abs(m.time-after-STEP)<1e-8);
  });
  test('#609 · '+zone+' does not acquire an invisible Cat, resumes on reveal',()=>{
    const g=duel(zone,'cat');
    tick(g,STEP,{ability:true});
    run(g,360);
    assert.ok(g.h.shadow>0);
    assert.equal(g.h.hp,100);
    assert.equal(g.miniBoss.phase,'idle');
    assert.ok(!g.miniBoss.attack);
    run(g,200);
    assert.equal(g.h.shadow,0);
    assert.equal(g.miniBoss.phase,'warning');
  });
}
test('#607 · lethal poison pays once and never revives a defeated mini-boss',()=>{
  let g=duel('valley');
  g.miniBoss.hp=20;
  shoot(g,'poisonArrow');
  g=reload(g);
  const before=xp(g);
  run(g,119);
  assert.equal(g.miniBoss,null);
  assert.ok(g.miniWins.has('valley'));
  assert.equal(xp(g),before+80);
  assert.equal(g.coins,10);
  const loot=saved(g).victoryLoot;
  assert.ok(loot['mini-valley']);
  const r=reload(reload(g));
  run(r,140);
  assert.equal(r.coins,10);
  assert.equal(xp(r),xp(g));
  assert.deepEqual(saved(r).victoryLoot,loot);
  assert.ok(!r.miniBoss);
});
test('#608 · water spirit upgrade and remaining slow survive reload',()=>{
  const g=duel('frost');
  g.trials.ice={casts:3,learned:true};
  shoot(g,'ice');
  run(g,40);
  const r=reload(g);
  assert.equal(r.miniBoss.chill,g.miniBoss.chill);
  run(r,60);
  assert.ok(Math.abs(r.miniBoss.time-30*STEP)<1e-8);
});
test('#609 · first strike ends concealment, fired frost shards still hit',()=>{
  const g=duel('valley','cat');
  tick(g,STEP,{ability:true});
  run(g,90);
  tick(g,STEP,{slash:true});
  assert.equal(g.h.shadow,0);
  run(g,90); // The sword hit briefly stops simulation.
  assert.equal(g.miniBoss.phase,'warning');
  const r=duel('frost','cat');
  for(let i=0;i<220 && r.miniBoss.phase!=='attack';i++)tick(r,STEP);
  assert.equal(r.miniBoss.phase,'attack');
  tick(r,STEP,{ability:true});
  run(r,55);
  assert.ok(r.h.shadow>0 && r.h.hp<100);
});

test('#609 · hidden movement does not steer a hunter away from the last sighting',()=>{
  const path=direction=>{
    const g=duel('desert','cat'),m=g.miniBoss;
    run(g,25);
    const last=m.read.x;
    tick(g,STEP,{ability:true});
    run(g,20,{[direction]:true});
    run(g,100);
    assert.ok(g.h.shadow>0 && Math.abs(last-g.h.x)>16);
    assert.equal(m.read.x,last);
    assert.equal(m.phase,'idle');
    return [m.x,m.y,m.dir];
  };
  assert.deepEqual(path('left'),path('right'));
});

test('#607 #608 · poison keeps its own clock during chill and damaged timers are ignored',()=>{
  const g=duel('desert');
  shoot(g,'ice');
  shoot(g,'poisonArrow');
  const hp=g.miniBoss.hp;
  const data=saved(g),p=data.miniSites.find(p=>p.biome==='desert');
  Object.assign(p,{arrowPoison:5,chill:'1'});
  const bad=createGame(data);
  assert.ok(bad.used && !bad.miniBoss.arrowPoison && !bad.miniBoss.chill);
  const r=reload(g);
  run(r,118);
  assert.equal(r.miniBoss.hp,hp);
  tick(r,STEP);
  assert.equal(r.miniBoss.hp,hp-10);
  assert.ok(r.miniBoss.chill>0);
});
