import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP, createGame, readableProgress, snapshot } from '../game/world.js';
import { addStock, bindQuick, removeStock, stockCount, stockRoom } from '../game/inventory.js';
import { selectSlot } from '../game/pack-controls.js';
import { catchItems, catchModes, fishingRod } from '../game/fishing-items.js';
import { castFishing, fishingSpot, tickFishing } from '../game/fishing.js';
import { anglerRows } from '../game/angler-table.js';
import { anglerRoll, readableFishingLog, takeCatch, waitingCatches } from '../game/angler-loot.js';
import { rates } from '../game/encounter-rates.js';
import { bucketAt } from '../game/buckets.js';
import { flow } from '../game/water.js';
import { MAX_XP, FISHING_XP } from '../game/professions.js';

const fresh=(version=9)=>createGame(undefined,'fox',{generatorVersion:version,seed:42,size:'small'});
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function rod(g){
  if(!stockCount(g,fishingRod))assert.equal(addStock(g,fishingRod,1),1);
  assert.ok(bindQuick(g,5,{slot:g.pack.cells.findIndex(c=>c?.item===fishingRod)}));
  assert.ok(selectSlot(g,{},5));
}
function shore(g,zone){
  const spot=fishingSpot(g,zone);
  assert.ok(spot?.bank,zone);
  Object.assign(g.h,spot.bank,{grounded:true});
  return spot;
}
function land(g,kind,point){
  g.fishingMode=kind;
  assert.ok(castFishing(g,point));
  const line=g.fishing;
  assert.equal(line.kind,kind);
  let result=tickFishing(g,2.1,{press:true});
  for(let i=0;i<1900 && g.fishing;i++){
    const steer=Math.sign(line.fish-line.position);
    result=tickFishing(g,STEP,{steer,reel:line.tension<.58});
  }
  assert.equal(g.fishing,null);
  return result;
}

test('#576 · 24 real casts at natural banks give the selected basic fish, exact local rolls and one XP award',()=>{
  assert.deepEqual(anglerRows.map(r=>r.zone),Object.keys(rates));
  for(const row of anglerRows){
    const g=fresh();
    rod(g);
    const spot=shore(g,row.zone);
    g.professions.fishing.xp=40;
    for(const [i,{id}] of catchModes.entries()){
      const extra=anglerRoll(42,row,id,0);
      const keys=[row.item,row.part,row.fish,row.supply.item, ...Object.values(catchItems)];
      const before=keys.map(k=>stockCount(g,k));
      assert.equal(land(g,id,spot),'caught',row.zone+' '+id);
      for(const [j,key] of keys.entries()){
        const delta=key===catchItems[id]?1:extra.find(c=>c.item===key)?.count??0;
        assert.equal(stockCount(g,key)-before[j],delta,row.zone+' '+id+' '+key);
      }
      assert.equal(g.fishingLog[row.zone][id],1);
      assert.equal(g.professions.fishing.xp,40+FISHING_XP*(i+1));
    }
    assert.equal(waitingCatches(g).length,0);
    const copy=reload(g);
    assert.ok(copy.used);
    assert.deepEqual(copy.fishingLog,g.fishingLog);
    assert.equal(stockCount(copy,row.fish),stockCount(g,row.fish));
    assert.ok(copy.knownRecipes.has(row.recipe));
    assert.ok(copy.knownRecipes.has(row.food.recipe));
  }
});

test('#576 · independent local species, exclusive tackle or parts, and every supply quantity are reachable',()=>{
  for(const row of anglerRows){
    let last;
    for(const {id} of catchModes){
      const o=row.odds[id],{supply:s}=row;
      assert.ok(o.ready+o.pieces<=100);
      assert.equal(o.quantity,id==='legendary'?2:1);
      if(last)for(const k of ['local','ready','pieces','extra'])assert.ok(o[k]>last[k]);
      if(id==='legendary'){
        assert.equal(o.local,100);
        assert.equal(o.ready+o.pieces,100);
      }
      last=o;
      const stats=[0,0,0,0],amounts=new Set();
      const depth=10000;
      let both=0;
      for(let n=0;n<depth;n++){
        const items=anglerRoll(907,row,id,n);
        const counts=Object.fromEntries(items.map(c=>[c.item,c.count]));
        const local=counts[row.fish],gear=counts[row.item],parts=counts[row.part],supply=counts[s.item];
        assert.equal(items.length,Object.keys(counts).length);
        assert.ok(!(gear && parts));
        if(gear)assert.equal(gear,1);
        if(parts)assert.equal(parts,o.quantity);
        if(local)assert.equal(local,1);
        if(supply)amounts.add(supply);
        if(local && gear && supply)both++;
        if(id==='legendary')assert.ok(local && (parts || gear));
        for(const [i,num] of [local,gear,parts,supply].entries())if(num)stats[i]++;
      }
      assert.ok(both>0,row.zone+' '+id);
      assert.deepEqual(amounts,new Set(Array.from({length:s.max-s.min+1},(_,i)=>s.min+i)));
      for(const [i,k] of ['local','ready','pieces','extra'].entries()){
        const p=o[k]/100;
        assert.ok(Math.abs(stats[i]-depth*p)<=5*Math.sqrt(depth*p*(1-p))+1,row.zone+' '+id+' '+k);
      }
    }
  }
});

test('#576 · misses, interrupted casts and no room for the original fish never advance a roll',()=>{
  const g=fresh();
  rod(g);
  const p=shore(g,'jungle');
  assert.equal(snapshot(g).fishingLog,undefined);
  assert.ok(castFishing(g,p));
  assert.equal(tickFishing(g,0,{press:true}),'missed');
  assert.ok(castFishing(g,p));
  g.h.x+=5;
  assert.equal(tickFishing(g,2.1,{press:true}),'cancelled');
  g.h.x-=5;
  addStock(g,'stone',stockRoom(g,'stone'));
  assert.equal(land(g,'common',p),'full');
  assert.equal(g.anglerRevision,0);
  assert.equal(snapshot(g).fishingLog,undefined);
  assert.equal(g.professions.fishing.xp,0);
  assert.deepEqual(reload(g).fishingLog,{});
  assert.equal(takeCatch(g,'jungle'),0);
});

test('#576 · a partial supply stack, components and a second ready tackle wait until there is room, exactly once',()=>{
  let g=fresh();
  rod(g);
  g.professions.fishing.xp=MAX_XP;
  const p=shore(g,'jungle');
  addStock(g,'legendaryFish',1);
  addStock(g,'mint',998);
  addStock(g,'stone',stockRoom(g,'stone'));
  assert.equal(land(g,'legendary',p),'caught');
  assert.equal(stockCount(g,'mint'),999);
  const save=snapshot(g);
  assert.deepEqual(save.fishingLog.jungle.pending,{'lure-jungle':2,'shoal-jungle':1,mint:1});
  assert.equal(g.knownRecipes.has('R228'),false);
  assert.equal(g.knownRecipes.has('R236'),false);
  assert.equal(takeCatch(g,'jungle'),0);
  g=reload(g);
  assert.ok(g.used);
  rod(g);
  assert.equal(land(g,'legendary',shore(g,'jungle')),'caught');
  assert.equal(stockCount(g,'legendaryFish'),3);
  assert.equal(g.professions.fishing.xp,MAX_XP);
  assert.deepEqual(g.fishingLog.jungle.pending,{'lure-jungle':2,'shoal-jungle':2,mint:1,'tackle-jungle':1});
  assert.equal(g.fishingLog.jungle.legendary,2);
  assert.deepEqual(waitingCatches(g).map(r=>r.zone),['jungle']);
  assert.equal(removeStock(g,'stone',999),999);
  assert.equal(takeCatch(g,'frost'),0);
  for(const [k,v] of [['noclip',true],['fallen',true],['respawn',1]]){
    g[k]=v;
    assert.equal(takeCatch(g,'jungle'),0);
    delete g[k];
  }
  assert.equal(takeCatch(g,'jungle'),2);
  assert.equal(stockCount(g,'lure-jungle'),2);
  assert.ok(g.knownRecipes.has('R228'));
  assert.equal(g.knownRecipes.has('R236'),false);
  assert.equal(takeCatch(g,'jungle'),0);
  assert.ok(removeStock(g,'stone',3*999));
  const saved=snapshot(g);
  assert.equal(takeCatch(g,'jungle'),4);
  assert.equal(saved.fishingLog.jungle.pending['tackle-jungle'],1);
  assert.ok(g.knownRecipes.has('R236'));
  assert.equal(takeCatch(g,'jungle'),0);
  g=reload(g);
  assert.ok(g.used);
  assert.deepEqual(waitingCatches(g),[]);
  assert.equal(takeCatch(g,'jungle'),0);
  assert.equal(stockCount(g,'tackle-jungle'),1);
  assert.equal(stockCount(g,'shoal-jungle'),2);
  assert.equal(stockCount(g,'mint'),1000);
  assert.equal(g.professions.fishing.xp,MAX_XP);
});

test('#576 · saved pending items are bounded by successful catches and cannot cross fisheries',()=>{
  const save=snapshot(fresh());
  const row={common:0,rare:0,legendary:1,pending:{'lure-sky':2,'shoal-sky':1,arrow:9}};
  const good={sky:row};
  assert.ok(readableProgress({...save,fishingLog:good}));
  const bad=[null,[],{constructor:row},JSON.parse('{"__proto__":{}}'),{valley:row},
    {sky:{...row,legendary:0}},{sky:{...row,rare:-1}},{sky:{...row,common:.1}},
    {sky:{...row,legendary:Number.MAX_SAFE_INTEGER}},{sky:{...row,other:1}},
    ...[null,[],{sword:1},{'lure-sky':3},{'shoal-sky':2},{'tackle-sky':1,'lure-sky':1},
        {arrow:0},{arrow:1.2},{arrow:10}].map(pending=>({sky:{...row,pending}}))];
  for(const fishingLog of bad){
    assert.equal(readableFishingLog({fishingLog}),false);
    assert.equal(readableProgress({...save,fishingLog}),false);
  }
  assert.equal(createGame({...save,fishingLog:{valley:row}}).used,false);
});

test('#576 · v8 bucket water works without regenerating the world, and the float determines the zone',()=>{
  const g=fresh(8);
  rod(g);
  const lake=shore(g,'jungle');
  assert.equal(addStock(g,'bucket',1),1);
  assert.equal(bucketAt(g,lake.x,lake.y,'bucket'),'waterBucket');
  Object.assign(g.h,{x:1320,y:g.map.ground(1320),grounded:true});
  assert.equal(bucketAt(g,1336,193,'waterBucket'),'bucket');
  for(let i=0;i<5;i++)flow(g,.1);
  assert.equal(land(g,'common',{x:1336,y:193}),'caught');
  assert.equal(g.fishingLog.valley.common,1);
  const key='1328,192';
  for(const fluid of ['honey','dew','poison','lava']){
    g.water.cells.set(key,[1328,192,fluid]);
    assert.equal(castFishing(g,{x:1336,y:193}),false);
  }
  g.water.cells.set(key,[1328,192]);
  const biomeAt=g.map.biomeAt;
  g.map={...g.map,biomeAt:(x,y)=>x<1328?'mushroom':biomeAt(x,y)};
  assert.equal(g.map.biomeAt(g.h.x,g.h.y),'mushroom');
  assert.equal(land(g,'common',{x:1336,y:193}),'caught');
  assert.equal(g.fishingLog.valley.common,2);
  assert.equal(g.fishingLog.mushroom,undefined);
  const copy=reload(g);
  assert.ok(copy.used);
  assert.deepEqual(copy.fishingLog,g.fishingLog);
});
