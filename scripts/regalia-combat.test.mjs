import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { regalia, pairEffects, regaliaPairActive } from '../game/regalia.js';
import { gearItems, changeGear, restoreGear } from '../game/gear.js';
import { editPack, selectSlot } from '../game/pack-controls.js';
import { addStock, bindQuick, itemName, packSection, removeStock, stockCount, toolFor } from '../game/inventory.js';
import { armorPoints } from '../game/armor.js';
import { defend } from '../game/defense.js';
import { chargeWeapon, swing } from '../game/sword.js';
import { healthLimit, manaLimit, staminaLimit, savedHealth } from '../game/vitals.js';
import { applyCondition } from '../game/conditions.js';
import { creature } from '../game/encounters.js';
import { bossX, restoreFight, tickArena } from '../game/boss-fight.js';
import { startDungeon } from '../game/dungeon.js';
import { startEnemies, tickDungeonCombat } from '../game/dungeon-combat.js';
import { width } from '../game/type.js';

const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const limits=h=>[healthLimit(h),manaLimit(h),staminaLimit(h)];
const reserves=h=>[h.hp,h.mana,h.stamina];
const slotOf=(g,id)=>g.pack.cells.findIndex(c=>c?.item===id);
function wear(g,id,slot=gearItems[id].slots[0]) {
  const app={mode:'pack'};
  if(!stockCount(g,id))assert.equal(addStock(g,id,1),1,id);
  editPack(g,app,'cell:'+slotOf(g,id));
  assert.equal(editPack(g,app,'wear:'+slot),true,app.packHint);
  assert.equal(g.gear[slot],id);
}
function equip(g,source) {
  wear(g,source+'-weapon');
  wear(g,source+'-armor');
}

// One selected attack per source. Power is in HP before the normal combo multiplier.
// The last tuple gives expected power, reach and poise with both pieces active.
const attacks = [
  ['mini-valley', 1, {}, [16.5,16,1], [16.5,24,1]],
  ['boss-valley', 0, {}, [18,0,5], [20.52,0,5]],
  ['mini-jungle', 2, {}, [15,2,1], [18,2,1]],
  ['boss-jungle', 3, {}, [26.45,16,1], [26.45,16,3]],
  ['mini-mushroom', 3, {}, [24,12,1], [27.84,12,1]],
  ['boss-mushroom', 3, {}, [22,-8,1], [22,6,1]],
  ['mini-desert', 1, {}, [27.14,-8,1], [27.14,-8,2]],
  ['boss-desert', 0, {}, [32,16,3], [37.76,16,3]],
  ['mini-frost', 1, {}, [34,16,2], [39.1,16,2]],
  ['boss-frost', 1, {hp:49}, [35.4,-8,1], [35.4,-8,2]],
  ['mini-crystal', 2, {}, [38,12,1], [46.36,12,1]],
  ['boss-crystal', 2, {}, [53.32,16,1], [53.32,28,1]],
  ['mini-depths', 0, {stamina:0}, [37.76,-8,3], [42.56,-8,3]],
  ['boss-depths', 0, {}, [50.16,0,3], [50.16,0,5]],
  ['mini-sky', 1, {grounded:false,vy:1}, [53.68,16,1], [53.68,28,1]],
  ['boss-sky', 1, {}, [46,0,1], [51.52,0,1]],
];
function checkSwing(g,index,state,expected) {
  g.combatSeed=1;
  Object.assign(g.h,{hp:healthLimit(g.h),comboLeft:.5,combo:index-1},state);
  const a=swing(g,index===0);
  assert.equal(a.index,index);
  assert.deepEqual([Math.round(a.power*10000),a.reach,a.poise],
    [Math.round(expected[0]*1000*[2.2,1,1.1,1.5][index]),...expected.slice(1)]);
}

test('#570 · 16 different pairs use valid inventory names, slots and short captions',()=>{
  assert.equal(Object.keys(regalia).length,32);
  assert.deepEqual(Object.keys(pairEffects).sort(),attacks.map(([source])=>source).sort());
  assert.equal(new Set(Object.values(regalia).map(i=>i.name)).size,32);
  assert.equal(new Set(Object.values(regalia).map(i=>i.effect)).size,32);
  for(const [id,piece] of Object.entries(regalia)) {
    assert.equal(piece.item,id);
    assert.equal(gearItems[id],piece);
    assert.equal(itemName(id),piece.name);
    assert.equal(packSection(id),'equipment');
    assert.equal(toolFor(id),piece.damage?0:null);
    assert.deepEqual(piece.slots,[piece.damage?'mainHand':piece.kind]);
    assert.deepEqual(changeGear({},'offHand',id),{});
    assert.ok(piece.name.length<=18 && width(piece.effect)<=200 && width(pairEffects[piece.source])<=200,id);
    assert.ok(width(piece.name+' · '+piece.effect)<=265,id);
  }
});

for(const [source,index,state,solo,paired] of attacks) {
  test('#570 · '+source+' — trigger, matching armor, rematch, switching hands and removal',()=>{
    const g=createGame(), zone=source.slice(5);
    const weapon=source+'-weapon', armor=source+'-armor';
    wear(g,weapon);
    assert.equal(g.h.seriesWeapon,regalia[weapon]);
    checkSwing(g,index,state,solo);
    wear(g,armor);
    assert.deepEqual(g.h.regaliaArmor,{[regalia[armor].kind]:armor});
    if(source.startsWith('boss-')) {
      g.bossWins.add(zone);
      g.bossRematchWins.add(zone==='valley'?'sky':'valley');
      assert.equal(regaliaPairActive(g,source),false);
      checkSwing(g,index,state,solo);
      g.bossRematchWins.add(zone);
    }
    assert.equal(regaliaPairActive(g,source),true);
    checkSwing(g,index,state,paired);
    wear(g,'sword','offHand');
    assert.equal(regaliaPairActive(g,source),false);
    checkSwing(g,1,{},[10,0,1]);
    editPack(g,{},'wear:mainHand',true);
    checkSwing(g,index,state,paired);
    assert.equal(removeStock(g,armor,1),1);
    assert.equal(g.gear[regalia[armor].kind],undefined);
    assert.equal(g.h.regaliaArmor,undefined);
    checkSwing(g,index,state,solo);
    assert.equal(removeStock(g,weapon,1),1);
    assert.equal(g.h.seriesWeapon,undefined);
    checkSwing(g,1,{},[10,0,1]);
  });
}

test('#570 · defense checks the current stance, condition, stamina and expedition position',()=>{
  for(const [source,base,extra,trigger] of [
    ['boss-valley',4,3,{grounded:true}],['mini-jungle',2,6,'poison'],
    ['mini-mushroom',4,6,'vulnerable'],['mini-desert',4,5,{stamina:0}],
    ['boss-desert',5,7,'blind'],['mini-frost',3,6,'frost'],
    ['boss-crystal',6,4,{guarding:true}],['mini-depths',10,6,'slow'],
    ['mini-sky',3,5,{grounded:false,vy:1}],['boss-sky',4,4,{grounded:false}],
  ]) {
    const g=createGame();
    g.h.grounded=source!=='boss-valley';
    wear(g,source+'-armor');
    assert.equal(armorPoints(g),base,source);
    if(typeof trigger==='string')applyCondition(g.h,trigger);
    else Object.assign(g.h,trigger);
    assert.equal(armorPoints(g),base+extra,source);
    assert.equal(defend(g,null,null,false,1,100),Math.round((100-base-extra)*(trigger==='vulnerable'?1.2:1)),source);
    if(typeof trigger.grounded==='boolean') {
      g.expedition={grounded:!trigger.grounded,vy:-1};
      assert.equal(armorPoints(g),base,source);
    }
  }
});

test('#570 · the furnace cuirass protects against follow-up hits until the mud slow expires',()=>{
  const g=createGame();
  wear(g,'mini-depths-armor');
  Object.assign(g.h,{x:354,y:208});
  g.slimes=[];
  assert.equal(armorPoints(g),10);
  g.enemyShots=[{kind:'mud',x:g.h.x,y:g.h.y-16,vx:12,vy:0,gravity:0,life:1}];
  tick(g,STEP);
  assert.ok(g.h.conditions?.slow?.remaining>0);
  assert.equal(armorPoints(g),16);
  assert.equal(defend(g,null,null,false,1,100),84);
  for(let i=0;i<250;i++)tick(g,STEP);
  assert.ok(!g.h.conditions?.slow);
  assert.equal(armorPoints(g),10);
});

test('#570 · armor reserves survive both world formats and cannot be refilled by switching',()=>{
  for(const spec of [undefined,{size:'small',seed:42,generatorVersion:9}]) {
    const g=createGame(undefined,'cat',spec);
    for(const [source,defense] of [['mini-valley',2],['boss-jungle',2],['boss-mushroom',7],
      ['boss-frost',10],['mini-crystal',4],['boss-depths',4]]) {
      const armor=source+'-armor';
      wear(g,armor);
      assert.equal(armorPoints(g),defense);
      assert.deepEqual(reserves(g.h),[100,5,5]);
      assert.ok(editPack(g,{},'wear:'+regalia[armor].kind));
    }
    for(const source of ['mini-valley','boss-jungle','boss-frost','mini-crystal'])wear(g,source+'-armor');
    assert.deepEqual(limits(g.h),[114,7,6]);
    Object.assign(g.h,{hp:114,mana:7,stamina:6});
    const save=snapshot(g);
    assert.equal(savedHealth({...save,hp:115}),null);
    const loaded=reload(g);
    assert.ok(loaded.used);
    assert.deepEqual(reserves(loaded.h),[114,7,6]);
    assert.deepEqual(loaded.h.regaliaArmor,loaded.gear);
    assert.equal(removeStock(loaded,'boss-frost-armor',1),1);
    wear(loaded,'boss-frost-armor');
    assert.deepEqual(reserves(loaded.h),[106,7,6]);
    const stripped=createGame({...save,inventory:{...save.inventory,cells:save.inventory.cells.map(c=>regalia[c?.item]?null:c)}});
    assert.ok(stripped.used);
    assert.deepEqual(stripped.gear,{});
    assert.equal(stripped.h.regaliaArmor,undefined);
    assert.deepEqual(reserves(stripped.h),[100,5,5]);
    assert.deepEqual(restoreGear({mainHand:'boss-frost-armor',body:'boss-frost-weapon'}),{});
  }
});

test('#570 · all 16 pairs connect through normal combat in the world and arena',()=>{
  for(const [source,index,state,,paired] of attacks)for(const arena of [false,true]) {
    const g=createGame(), h=g.h;
    equip(g,source);
    if(source.startsWith('boss-'))g.bossRematchWins.add(source.slice(5));
    g.combatSeed=1;
    g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
    Object.assign(h,{x:500,y:208,face:1,grounded:!arena,hp:healthLimit(h),comboLeft:.5,combo:index-1},state);
    if(index===0)h.stamina=(state.stamina??3)+2;
    const target=creature('boar',536,208,'valley');
    target.freeze=5;
    g.slimes=[target];
    if(arena) {
      g.expedition={portal:{biome:'valley'},x:bossX-36,y:0,vy:0,grounded:true};
      restoreFight(g.expedition,{hp:320},g);
    }
    const body=g.expedition??h;
    if(state.grounded===false)Object.assign(body,{grounded:false,y:body.y-20,vy:1});
    const step=input=>arena?tickArena(g,g.expedition,input,STEP):tick(g,STEP,input);
    const enemy=arena?g.expedition.boss:target, before=enemy.hp;
    if(index===0)for(let frame=0;frame<84;frame++)step({charge:true});
    step({slash:index!==0});
    assert.equal(h.action?.index,index,source);
    for(let frame=0;frame<22;frame++)step({});
    const expected=Math.round(paired[0]*1000*[2.2,1,1.1,1.5][index]);
    const measured=(before-enemy.hp)*1000+(enemy.swordRemainder??0);
    if(expected>=before*1000)assert.equal(enemy.hp,0,source);
    else assert.equal(measured,expected,source+' arena='+arena);
  }
});

test('#570 · extended reach stops at its advertised edge and keeps its value during a swing',()=>{
  for(const gap of [83,84]) {
    const g=createGame();
    equip(g,'mini-valley');
    g.combatSeed=1;
    g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
    Object.assign(g.h,{x:500,y:208,face:1,grounded:true});
    const m=creature('boar',500+gap,208,'valley');
    m.freeze=5;
    g.slimes=[m];
    tick(g,STEP,{slash:true});
    assert.equal(g.h.action.reach,24);
    assert.ok(editPack(g,{},'wear:head'));
    for(let i=0;i<24;i++)tick(g,STEP);
    assert.equal(m.hp,gap===83?53:70);
  }
});

test('#570 · dungeon strikes use the current expedition and armor of the correct source',()=>{
  const g=createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9});
  equip(g,'mini-valley');
  const s=g.expedition=startDungeon(g.greenPortal);
  startEnemies(g,s);
  const m=s.enemies[0], hp=m.hp;
  g.combatSeed=1;
  Object.assign(g.h,{face:1,grounded:false});
  Object.assign(s,{x:m.x-10,y:m.y,grounded:true});
  tickDungeonCombat(g,s,{slash:true},.19);
  assert.equal(g.h.action.reach,24);
  assert.equal(m.hp,hp-17);
  wear(g,'mini-mushroom-armor');
  assert.equal(regaliaPairActive(g,'mini-valley'),false);
  checkSwing(g,1,{},[16.5,16,1]);
});

test('#570 · low health, full health, falling and the second strike use exact limits',()=>{
  const g=createGame();
  equip(g,'boss-frost');
  g.bossRematchWins.add('frost');
  checkSwing(g,1,{hp:54},[30,-8,1]);
  checkSwing(g,1,{hp:53.99},[35.4,-8,2]);
  equip(g,'boss-jungle');
  checkSwing(g,1,{hp:113.99},[23,16,1]);
  checkSwing(g,1,{hp:114},[26.45,16,1]);
  equip(g,'boss-mushroom');
  checkSwing(g,2,{},[25.96,-8,1]);
  checkSwing(g,1,{},[22,-8,1]);
  equip(g,'mini-sky');
  checkSwing(g,1,{grounded:false,vy:0},[44,28,1]);
  checkSwing(g,1,{grounded:false,vy:.01},[53.68,28,1]);
  equip(g,'boss-sky');
  g.bossRematchWins.add('sky');
  checkSwing(g,1,{grounded:false},[53.36,0,1]);
  checkSwing(g,1,{grounded:true},[51.52,0,1]);
});

test('#570 · quick selection, rematch reload and changing a charged weapon do not transfer bonuses',()=>{
  const g=createGame(undefined,'rabbit',{size:'small',seed:42,generatorVersion:9});
  equip(g,'boss-depths');
  const weapon='boss-depths-weapon';
  g.bossWins.add('depths');
  g.bossRematchWins.add('depths');
  assert.ok(bindQuick(g,8,{slot:slotOf(g,weapon)}));
  const loaded=reload(g);
  assert.ok(loaded.used);
  assert.equal(loaded.h.species,'rabbit');
  assert.equal(regaliaPairActive(loaded,'boss-depths'),true);
  checkSwing(loaded,0,{},[50.16,0,5]);
  assert.ok(selectSlot(loaded,{},3));
  assert.equal(loaded.h.tool,3);
  assert.equal(regaliaPairActive(loaded,'boss-depths'),false);
  checkSwing(loaded,0,{},[50.16,0,3]);
  assert.ok(selectSlot(loaded,{},8));
  chargeWeapon(loaded,true,.7);
  assert.ok(selectSlot(loaded,{},0));
  assert.equal(loaded.gear.mainHand,'sword');
  chargeWeapon(loaded,false,STEP);
  assert.equal(loaded.h.action,null);
  assert.equal(loaded.h.stamina,5);
  assert.ok(selectSlot(loaded,{},8));
  assert.equal(loaded.gear.mainHand,weapon);
  checkSwing(loaded,0,{},[50.16,0,5]);
});

test('#570 · simultaneous armor conditions still respect the existing 45% ceiling',()=>{
  const g=createGame();
  for(const zone of ['mushroom','depths','jungle','desert','frost'])wear(g,'mini-'+zone+'-armor');
  wear(g,'boss-sky-armor');
  Object.assign(g.h,{stamina:0,grounded:false});
  for(const id of ['vulnerable','slow','poison','frost'])applyCondition(g.h,id);
  assert.equal(armorPoints(g),60);
  assert.equal(defend(g,null,null,false,1,100),66);
});

test('#570 · all five heroes share the same equipment and only Cat consumes a prepared ambush',()=>{
  for(const species of ['fox','cat','wolf','raccoon','rabbit']) {
    const g=createGame(undefined,species);
    equip(g,'mini-valley');
    assert.equal(g.h.species,species);
    assert.deepEqual(limits(g.h),[100,5,6]);
    assert.deepEqual(reserves(g.h),[100,5,5]);
    assert.equal(armorPoints(g),2);
    checkSwing(g,1,{},[16.5,24,1]);
    if(species==='cat') {
      checkSwing(g,1,{shadow:2,ambush:true},[49.5,24,1]);
      assert.equal(g.h.shadow,0);
      assert.equal(g.h.ambush,false);
    }
    checkSwing(g,1,{},[16.5,24,1]);
  }
});
