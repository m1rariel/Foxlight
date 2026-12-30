import {equipForVein} from './ore-loadout.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,tick,snapshot,STEP} from '../game/world.js';
import {creature} from '../game/encounters.js';
import {addStock,stockCount,removeStock,itemName} from '../game/inventory.js';
import {editPack} from '../game/pack-controls.js';
import {session} from '../game/session.js';
import {ORES} from '../game/ore-veins.js';

const run=(g,n)=>{for(let i=0;i<n;i++)tick(g,STEP);};
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function scene(species='wolf'){
  const g=createGame(undefined,species,{seed:42,size:'small',generatorVersion:8});
  g.used=true;
  Object.assign(g.h,{x:520,y:208,grounded:true,face:1});
  g.slimes=[];g.encounters.remaining=120;
  return g;
}
function enemy(g,x,hp){
  const m=creature('slime',x,g.h.y,'valley');
  Object.assign(m,{hp,freeze:30});
  g.slimes=[m];return m;
}
test('R calls two ghosts, fight, save, expire and wait twenty seconds between calls',()=>{
  let g=scene();
  const m=enemy(g,556,30);
  tick(g,STEP,{ability:true});
  assert.equal(g.wolves.ghosts.length,2);
  run(g,210);
  assert.equal(m.hp,0);
  assert.equal(g.wolves.companion.xp,1);
  assert.equal(g.wolves.rage.value,0);
  g=reload(g);
  assert.equal(g.wolves.ghosts.length,2);
  run(g,750);
  assert.equal(g.wolves.ghosts.length,0);
  assert.ok(g.wolves.alpha);
  tick(g,STEP,{ability:true});
  assert.equal(g.wolves.ghosts.length,0);
  run(g,1438);
  tick(g,STEP,{ability:true});
  assert.equal(g.wolves.ghosts.length,2);
});
test('wolf victories within range level the permanent companion, sword speed increases',()=>{
  let g=scene();
  run(g,180);
  const first=enemy(g,551,1);
  tick(g,STEP,{slash:true});
  run(g,26);
  assert.equal(first.hp,0);
  assert.ok(g.wolves.rage.value>0);
  run(g,45);
  for(let i=1;i<10;i++){
    const m=enemy(g,551,1);
    tick(g,STEP,{slash:true});
    run(g,96);
    assert.equal(m.hp,0);
  }
  assert.equal(g.wolves.companion.level,2);
  g=reload(g);
  assert.equal(g.wolves.companion.xp,10);
  tick(g,STEP,{slash:true});
  assert.ok(g.h.action.t>STEP);
  run(g,420);
  assert.equal(g.wolves.rage.series,0);
});
test('R keyboard only calls wolves for the wolf',()=>{
  const key='foxlight.world.v2',files=new Map([[key,JSON.stringify(snapshot(scene()))],['foxlight.active',key]]);
  const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{enable(){},play(){}}});
  play.frame(1,512,288);play.keyDown('KeyR');play.frame(41,512,288);play.release('KeyR');play.save();
  assert.equal(reload(createGame(JSON.parse(files.get(key)))).wolves.ghosts.length,2);
  assert.ok(!scene('cat').wolves);
});
for(const full of [false,true])for(const ring of [false,true])test('forest mini-boss gives exactly one cat charm, full inventory='+full+', greed ring='+ring,()=>{
  let g=scene('cat');
  if(ring){
    addStock(g,'greedRing',1);
    const app={};
    editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item==='greedRing'));
    assert.ok(editPack(g,app,'wear:ring1'));
  }
  const before=g.coins;
  const p=g.miniSites.find(p=>p.biome==='mushroom');
  Object.assign(g.h,{x:p.x,y:p.y});
  tick(g,STEP,{press:true,use:true});
  const m=g.miniBoss;
  const shots=Math.ceil(m.maxHp/10);
  addStock(g,'bow',1);addStock(g,'arrow',shots+1);
  if(full)addStock(g,'stone',99999);
  for(let i=0;i<shots;i++)tick(g,STEP,{cast:{kind:'arrow',x:m.x,y:m.y-12}});
  run(g,45);
  assert.ok(g.miniWins.has('mushroom'));
  const coins=ring?12:10;
  assert.equal(g.coins-before,coins);
  assert.ok(g.toast.includes('+'+coins+' монет'),g.toast);
  assert.ok(g.toast.includes(itemName('mini-mushroom-armor')),g.toast);
  assert.ok(g.toast.includes(itemName(g.victoryLoot['mini-mushroom'].second)),g.toast);
  assert.match(g.toast,/Кошачий оберег/);
  if(full){
    assert.ok(g.pendingCharm);
    assert.match(g.toast,/Добыча/);
    g=reload(g);
    removeStock(g,'arrow',1);
    tick(g,STEP);
    assert.equal(g.toast,'Кошачий оберег в рюкзаке');
    assert.equal(g.coins-before,coins);
  } else assert.match(g.toast,/Открыт рецепт|Комплект собран/);
  assert.equal(stockCount(g,'catCharm'),1);
  g=reload(g);
  tick(g,STEP,{press:true,use:true});
  assert.equal(stockCount(g,'catCharm'),1);
  assert.ok(!g.miniBoss);
});
test('mining level five gives 1.25x speed only for ore, across reload',()=>{
  for(const material of [...ORES,'ore','rareOre','stone','dirt']){
    for(const xp of [39,40,90]){
      let g=createGame();
      g.used=true;g.professions.mining.xp=xp;
      if(ORES.includes(material))equipForVein(g,material);
      g=reload(g);
      g.map={...g.map,baseAt:(_,y)=>y>=208?material:null,ground:()=>208};
      Object.assign(g.h,{x:504,y:208,grounded:true,tool:1});
      tick(g,STEP,{block:{x:504,y:208}});
      const tier=g.h.seriesTool?.tier ?? -1;
      const rate=(xp>=40 && !['stone','dirt'].includes(material)?1.25:1)*(100/(100-10*(tier+1)));
      assert.equal(g.h.action.t,STEP*rate,material);
      run(g,Math.ceil(.81/(rate*STEP))-1);
      assert.ok(stockCount(g,material)>0,material);
    }
  }
});
