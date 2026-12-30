import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, readableProgress, STEP, tick } from '../game/world.js';
import { bossNames } from '../game/gates.js';
import { arenaFloor, restoreFight } from '../game/boss-fight.js';
import { damageMini, summonMini } from '../game/mini-sites.js';
import { addStock, removeStock, stockCount, canStore, itemName } from '../game/inventory.js';
import { deposit, take } from '../game/chest-transfer.js';
import { RECIPES, makeFixture } from '../game/craft.js';
import { recipeHint } from '../game/recipe-discovery.js';
import { editPack } from '../game/pack-controls.js';
import { locateRecipe } from '../game/recipe-book.js';
import { regaliaRows, miniNames } from '../game/regalia-table.js';
import { regalia, regaliaPairActive } from '../game/regalia.js';
import { secondPrize, collectVictoryLoot, grantVictoryLoot, waitingPrizes } from '../game/victory-loot.js';

const fresh=(seed=42,version=9)=>createGame(undefined,'fox',{seed,size:'small',generatorVersion:version});
function reload(g) {
  const saved=JSON.parse(JSON.stringify(snapshot(g)));
  assert.ok(readableProgress(saved));
  const next=createGame(saved);
  assert.ok(next.used);
  return next;
}
function winMini(g,zone) {
  const site=g.miniSites.find(s=>s.biome===zone);
  Object.assign(g.h,{x:site.x,y:site.y,grounded:true});
  assert.equal(summonMini(g),true,zone);
  const m=g.miniBoss;
  assert.equal(damageMini(g,m,m.hp-1),undefined);
  assert.ok(!g.victoryLoot['mini-'+zone]);
  assert.ok(damageMini(g,m,1));
  assert.equal(damageMini(g,m,1),undefined);
  assert.ok(g.miniWins.has(zone));
  assert.equal(summonMini(g),false);
}
function finishArena(g,zone) {
  const portal=g.gates.find(p=>p.biome===zone);
  assert.ok(portal);
  const s=g.expedition={portal,x:106,y:arenaFloor(zone,106,2),vy:0,grounded:true};
  restoreFight(s,{hp:1,phase:2,time:.45,change:1,enhanced:g.bossWins.has(zone)},g);
  Object.assign(g.h,{face:1,action:null,charge:0});
  for(let i=0;i<60 && s.boss;i++)tick(g,STEP,{slash:true});
  assert.equal(s.boss,null,zone);
  assert.ok(g.bossWins.has(zone));
}

test('#570 · a decisive counterattack preserves the victory summary and full-bag instructions',()=>{
  for(const full of [false,true]) {
    const g=fresh(), site=g.miniSites.find(s=>s.biome==='valley');
    Object.assign(g.h,{x:site.x,y:site.y,grounded:true});
    assert.equal(summonMini(g),true);
    if(full)addStock(g,'stone',99999);
    const m=g.miniBoss;
    damageMini(g,m,m.hp-1);
    Object.assign(g.h,{counterUntil:g.t+1,face:Math.sign(m.x-g.h.x)});
    tick(g,STEP,{special:true});
    for(let i=0;i<22;i++)tick(g,STEP);
    assert.ok(g.miniWins.has('valley'));
    assert.match(g.toast,/Контратака/);
    assert.ok(g.toast.includes(itemName('mini-valley-armor')),g.toast);
    assert.match(g.toast,full?/Добыча/:/Открыт рецепт|Комплект собран/);
    assert.equal(g.victoryLoot['mini-valley'].taken,full?0:2);
  }
});

test('#570 · one exclusive part and recipe per encounter, independent rolls fixed by seed',()=>{
  assert.deepEqual(Object.keys(miniNames).sort(),Object.keys(bossNames).sort());
  const items=new Set();
  for(const [i,row] of regaliaRows.entries()) {
    const {source,zone,weapon,armor,part,material,percent,guaranteed,extra,mini}=row;
    assert.ok(Object.hasOwn(bossNames,zone));
    assert.equal(source,(mini?'mini-':'boss-')+zone);
    assert.equal(row.recipe,'R'+(186+i));
    assert.deepEqual([guaranteed,extra],mini?[armor,weapon]:[weapon,armor]);
    assert.equal(itemName(part),material);
    for(const id of [weapon,armor,part]) {
      assert.ok(canStore(id));
      assert.notEqual(itemName(id),id);
      items.add(id);
    }
    assert.equal(regalia[weapon].source,source);
    assert.equal(regalia[armor].source,source);
    const uses=RECIPES.filter(r=>r.inputs.some(p=>p.item===part));
    assert.deepEqual(uses.map(r=>r.id),[row.recipe]);
    assert.deepEqual(uses[0].inputs[0],{item:part,count:1});
    assert.deepEqual(uses[0].output,{item:extra,count:1});
    assert.ok(recipeHint(row.recipe).includes(material));
    assert.ok(!RECIPES.some(r=>[part,guaranteed].includes(r.output.item)));
    const n=25000;
    let both=0;
    for(let seed=0;seed<n;seed++){
      const drop=secondPrize(seed,row);
      assert.ok(drop===extra || drop===part);
      if(drop===extra)both++;
    }
    const p=percent/100;
    assert.ok(Math.abs(both-n*p)<5*Math.sqrt(n*p*(1-p)),source);
    if(mini)assert.ok(regaliaRows[i+1].percent>percent);
  }
  assert.equal(items.size,48);
});

for(const zone of Object.keys(bossNames))test('#570 · '+zone+' sign → normal → enhanced → repeat, one payout and no new XP',()=>{
  let g=fresh();
  winMini(g,zone);
  assert.equal(g.coins,10);
  const mini='mini-'+zone,boss='boss-'+zone;
  assert.equal(stockCount(g,mini+'-armor'),1);
  assert.equal(stockCount(g,g.victoryLoot[mini].second),1);
  assert.equal(g.victoryLoot[mini].taken,2);
  assert.ok(!g.victoryLoot[boss]);
  g=reload(g);
  finishArena(g,zone);
  assert.equal(g.coins,40);
  assert.ok(g.expedition.lootNotice.text.includes(itemName(boss+'-weapon')));
  const state=snapshot(g);
  assert.equal(stockCount(g,boss+'-weapon'),1);
  assert.equal(stockCount(g,g.victoryLoot[boss].second),1);
  assert.deepEqual(Object.keys(state.victoryLoot),[mini,boss]);
  assert.equal(g.bossRematchWins.size,0);
  g=reload(g);
  finishArena(g,zone);
  assert.equal(g.coins,100);
  assert.ok(g.bossRematchWins.has(zone));
  assert.match(g.expedition.lootNotice.text,/бонус комплекта/);
  g=reload(g);
  finishArena(g,zone);
  assert.equal(g.expedition.lootNotice,undefined);
  assert.equal(g.coins,100);
  assert.equal(collectVictoryLoot(g,boss),0);
  assert.equal(grantVictoryLoot(g,boss),undefined);
  assert.deepEqual(snapshot(g).progression,state.progression);
  assert.deepEqual(snapshot(g).inventory,state.inventory);
  assert.deepEqual(snapshot(g).victoryLoot,state.victoryLoot);
  assert.equal(waitingPrizes(g).length,0);
});

test('#570 · all 16 direct and crafted sets, costs, chest, manual equip and restart',()=>{
  for(const row of regaliaRows)for(const ready of [false,true]) {
    let seed=0;
    while(seed<200 && (secondPrize(seed,row)===row.extra)!==ready)seed++;
    assert.ok(seed<200);
    let g=fresh(seed);
    const {source,zone,part,extra,weapon,armor,recipe}=row;
    if(row.mini)winMini(g,zone);
    else {g.miniWins.add(zone);finishArena(g,zone);g.expedition=null;}
    assert.equal(g.victoryLoot[source].second,ready?extra:part);
    assert.equal(stockCount(g,extra),Number(ready));
    assert.equal(stockCount(g,part),Number(!ready));
    assert.ok(g.knownRecipes.has(recipe),recipe);
    Object.assign(g.h,{x:264,y:208,grounded:true});
    g.chests=[{id:1,x:280,y:208,slots:Array(40).fill(null)}];
    assert.equal(deposit(g,g.chests[0],ready?extra:part),1);
    assert.equal(deposit(g,g.chests[0],row.guaranteed),1);
    g=reload(g);
    assert.equal(collectVictoryLoot(g,source),0);
    assert.equal(take(g,g.chests[0],1),1);
    if(ready)assert.equal(take(g,g.chests[0],0),1);
    else {
      const site={x:248,y:208};
      if(row.station==='workbench')g.workbenches=[site];
      else g.stations=[{...site,item:row.station}];
      assert.equal(makeFixture(g,extra,1,recipe),false);
      assert.equal(g.chests[0].slots[0].item,part);
      for(const [id,n] of Object.entries(row.costs))addStock(g,id,n);
      const book={};
      editPack(g,book,'craft');
      locateRecipe(g,book,recipe);
      editPack(g,book,'recipe:'+recipe);
      assert.ok(editPack(g,book,'make:'+recipe),recipe);
      assert.equal(g.chests[0].slots[0],null);
      assert.equal(stockCount(g,part),0);
      assert.equal(makeFixture(g,extra,1,recipe),false);
    }
    for(const item of [weapon,armor]){
      const app={};
      const slot=g.pack.cells.findIndex(c=>c?.item===item);
      editPack(g,app,'cell:'+slot);
      assert.ok(editPack(g,app,'wear:'+regalia[item].slots[0]),item);
    }
    g=reload(g);
    assert.equal(g.h.seriesWeapon.item,weapon);
    assert.equal(g.h.regaliaArmor[regalia[armor].kind],armor);
    assert.equal(stockCount(g,weapon),1);
    assert.equal(stockCount(g,armor),1);
    assert.equal(regaliaPairActive(g,source),row.mini);
    if(!row.mini) {
      finishArena(g,zone);
      assert.ok(regaliaPairActive(reload(g),source));
    }
  }
});

test('#570 · full bag, one free cell, chest and legacy v8/v9 victories pay exactly once',()=>{
  for(const version of [8,9]){
    let g=fresh(42,version);
    addStock(g,'stone',999*g.pack.cells.length);
    winMini(g,'valley');
    finishArena(g,'valley');
    assert.equal(g.coins,40);
    g=reload(g);
    assert.equal(waitingPrizes(g).length,2);
    assert.equal(collectVictoryLoot(g,'mini-valley'),0);
    const second=g.victoryLoot['mini-valley'].second;
    removeStock(g,'stone',999);
    assert.equal(collectVictoryLoot(g,'mini-valley'),1);
    assert.equal(stockCount(g,'mini-valley-armor'),1);
    const old=snapshot(g);
    g=reload(g);
    assert.equal(g.victoryLoot['mini-valley'].second,second);
    removeStock(g,'stone',3*999);
    assert.equal(collectVictoryLoot(g,'mini-valley'),1);
    assert.equal(stockCount(g,second),1);
    assert.equal(old.victoryLoot['mini-valley'].taken,1);
    assert.equal(collectVictoryLoot(g,'boss-valley'),2);
    assert.equal(collectVictoryLoot(g,'mini-sky'),0);
    assert.equal(grantVictoryLoot(g,'boss-sky'),undefined);
    assert.equal(waitingPrizes(reload(g)).length,0);
    const previous=snapshot(g);
    delete previous.victoryLoot;
    assert.equal(waitingPrizes(createGame(previous)).length,0);
  }
});

test('#570 · invalid victory records cannot grant different gear or silently overwrite a world',()=>{
  const g=fresh();
  winMini(g,'valley');
  const good=snapshot(g);
  const source='mini-valley',record=good.victoryLoot[source];
  for(const victoryLoot of [null,[],false,'abc',{wrong:record},{'mini-sky':record},
    {'boss-valley':{taken:2,second:'boss-valley-part'}},
    ...[null,{},...[0,-1,3,1.5,'1',true].map(taken=>({...record,taken})),
      ...[null,[],{},'__proto__','mini-valley-armor','boss-sky-weapon'].map(second=>({...record,second}))]
      .map(value=>({[source]:value}))]){
    const save={...good,victoryLoot};
    assert.equal(readableProgress(save),false,JSON.stringify(victoryLoot));
    assert.ok(!createGame(save).used);
  }
});
