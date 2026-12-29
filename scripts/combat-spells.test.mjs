import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,snapshot,tick,STEP,promptFor} from '../game/world.js';
import {addStock,stockCount} from '../game/inventory.js';
import {creature} from '../game/encounters.js';
import {learnIce,learnAdvanced} from '../game/grimoire.js';
import {place} from '../game/grid.js';
import {session} from '../game/session.js';

const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const run=(g,n)=>{for(let i=0;i<n;i++)tick(g,STEP);};
function scene(species='fox'){
  const g=createGame(undefined,species,{seed:147,size:'small',generatorVersion:8});
  g.used=true;
  g.slimes=[];
  Object.assign(g.h,{x:500,y:208,grounded:true});
  g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
  return g;
}
function enemy(g,x=608,hp=4){
  const m=creature('slime',x,208,'valley');
  Object.assign(m,{hp,freeze:60});
  g.slimes=[m];
  return m;
}
const cast=(g,kind,x=608,y=192)=>tick(g,STEP,{cast:{kind,x,y}});
function use(g,site){
  Object.assign(g.h,{x:site.x,y:site.y,grounded:true,vx:0,vy:0});
  tick(g,STEP,{press:true,use:true});
  run(g,85);
}
for(const species of ['fox','rabbit']){
  test(species+' shoots beyond sword range and poison needs direct impact',()=>{
    for(const kind of ['arrow','poisonArrow']){
      const g=scene(species),m=enemy(g);
      addStock(g,kind,3);
      cast(g,kind);
      assert.equal(stockCount(g,kind),3);
      addStock(g,'bow',1);
      cast(g,kind,608,80);
      run(g,130);
      assert.equal(m.hp,4);
      cast(g,kind);
      run(g,170);
      assert.equal(m.hp,kind==='arrow'?3:2);
      assert.equal(g.h.x,500);
      assert.equal(g.h.mana,5);
      assert.equal(stockCount(g,kind),1);
      place(g.grid,544,192,'stone','front',g.map.baseAt);
      cast(g,kind);
      run(g,170);
      assert.equal(m.hp,kind==='arrow'?3:2);
      assert.equal(g.sparkHits,0);
    }
  });
  test(species+' learns from the ruins, ten actual hits, altar and table, then combines spells',()=>{
    let g=scene(species);
    g.lit=g.knowsSpark=true;
    g=reload(g);
    g.slimes=[];
    use(g,g.recipeSites.cache);
    assert.equal(promptFor(g)?.type,'grimoire');
    use(g,g.recipeSites.cache);
    assert.equal(g.grimoire,true);
    use(g,g.workshopSites.find(s=>s.item==='altar'));
    assert.ok(g.knownRecipes.has('R010'));
    g=reload(g);
    const arena=scene(species);
    g.map=arena.map;
    Object.assign(g.h,{x:500,y:208,grounded:true});
    enemy(g,608,30);
    cast(g,'ice');
    assert.equal(g.h.mana,5);
    for(let i=0;i<10;i++){
      cast(g,'spark');
      run(g,365);
    }
    assert.equal(g.sparkHits,10);
    assert.equal(g.professions.magic.xp,10);
    g=reload(g);
    Object.assign(g.h,{x:264,y:208});
    g.stations.push({item:'enchanting',x:232,y:208});
    addStock(g,'crystal',8);
    addStock(g,'ice',1);
    addStock(g,'fiber',2);
    assert.ok(learnIce(g));
    for(const id of ['summon','heal','barrier']) assert.ok(learnAdvanced(g,id));
    g=reload(g);
    assert.ok(g.knowsIce && g.knowsSummon && g.knowsBarrier && g.knowsHeal);
    assert.equal(stockCount(g,'crystal'),0);
    g.map=arena.map;
    Object.assign(g.h,{x:500,y:208,mana:4});
    const m=enemy(g);
    cast(g,'spark');
    cast(g,'ice');
    cast(g,'ice');
    run(g,50);
    assert.equal(g.h.mana,1);
    assert.equal(m.hp,1);
  });
  test(species+' can command the spirit and switch back during pursuit',()=>{
    const g=scene(species),m=enemy(g);
    cast(g,'summon');
    assert.ok(!g.spirit);
    g.knowsSummon=true;
    cast(g,'summon');
    assert.equal(g.h.mana,3);
    cast(g,'target');
    run(g,20);
    m.x=662;
    run(g,100);
    assert.equal(m.hp,3);
    cast(g,'summon');
    run(g,130);
    assert.equal(g.spirit.target,null);
    assert.ok(g.spirit.x<500);
    assert.equal(m.hp,3);
    run(g,2146);
    assert.ok(g.spirit);
    tick(g,STEP);
    assert.equal(g.spirit,null);
  });
  test(species+' halves damage for five seconds and heals up to the health limit',()=>{
    const g=scene(species);
    g.knowsBarrier=g.knowsHeal=true;
    g.encounters.remaining=60;
    const hit=()=>{
      g.enemyShots.push({x:g.h.x+3,y:g.h.y-16,vx:-1,vy:0,gravity:0,life:.3,kind:'bubble'});
      tick(g,STEP);
    };
    cast(g,'barrier');
    hit();
    assert.equal(g.h.hp,90);
    run(g,599);
    hit();
    assert.equal(g.h.hp,70);
    cast(g,'heal');
    assert.equal(g.h.hp,100);
    g.h.hp=95;
    cast(g,'heal');
    assert.equal(g.h.hp,100);
    g.h.mana=1;g.h.hp=80;
    cast(g,'heal');
    assert.equal(g.h.hp,80);
    assert.equal(g.h.mana,1);
  });
}

test('keyboard and pointer open the book, learn, resume, aim and save in the app session',()=>{
  const g=scene();
  Object.assign(g.h,{x:264,y:208});
  Object.assign(g,{grimoire:true,lit:true,knowsSpark:true,sparkHits:10});
  g.professions.magic.xp=10;
  g.knownRecipes.add('R010');
  g.stations.push({item:'enchanting',x:232,y:208});
  for(const [item,count] of Object.entries({crystal:8,ice:1,fiber:2,arrow:1,poisonArrow:1,bow:1}))addStock(g,item,count);
  const key='foxlight.world.v2';
  const files=new Map([[key,JSON.stringify(snapshot(g))],['foxlight.active',key]]);
  const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{enable(){},play(){}}});
  let now=1;
  const frame=()=>play.frame(now+=40,512,288);
  const press=k=>{play.keyDown(k);frame();play.release(k);frame();};
  frame();
  press('KeyL');
  assert.equal(play.status().mode,'grimoire');
  for(const [id,x,y] of [['ice',100,250],['summon',400,105],['barrier',400,137],['heal',400,169]]){
    assert.equal(play.point(x,y)?.id,'learn-'+id);
    play.pointerDown(0,x,y,false,false);play.release(0);frame();
  }
  press('KeyL');
  assert.equal(play.status().mode,'play');
  play.point(400,160);
  for(const key of ['KeyZ','KeyV','KeyI','KeyU'])press(key);
  play.save();
  const next=createGame(JSON.parse(files.get(key)));
  assert.ok(next.knowsIce && next.knowsSummon && next.knowsBarrier && next.knowsHeal);
  assert.equal(next.h.mana,1);
  assert.equal(stockCount(next,'arrow')+stockCount(next,'poisonArrow'),0);
});
