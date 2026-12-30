import {editPack} from '../game/pack-controls.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,snapshot,STEP,tick} from '../game/world.js';
import {creature} from '../game/encounters.js';
import {typedDamage,damageRemainders} from '../game/damage-types.js';
import {applyElite} from '../game/elite.js';
import {addStock} from '../game/inventory.js';

test('four unit hits resolve each jungle resistance independently of the target and source',()=>{
  for(const [id,type,total] of [
    ['frog','poison',3],['doll','poison',3],['doll','fire',5],['leech','fire',5],
    ['dragonfly','cold',5],['crab','slash',3],['heron','fire',4],['frog','cold',4],
  ]) {
    const m={id};
    const hits=Array.from({length:4},()=>typedDamage(m,1,type));
    assert.equal(hits.reduce((a,b)=>a+b),total,id+' '+type);
    assert.equal(typedDamage({id},4,type),total);
    assert.equal(damageRemainders(id,m.damageRemainders),undefined);
  }
  const m={id:'doll'};
  assert.equal(typedDamage(m,1,'fire'),1);
  assert.equal(typedDamage(m,1,'poison'),1);
  assert.equal(typedDamage({id:'doll'},1,'fire'),1);
  assert.equal(typedDamage(m,1,'fire'),2);
  assert.equal(typedDamage(m,1),1);
});

function duel(id,gap=108) {
  const g=createGame(undefined,'fox',{generatorVersion:8,size:'small',seed:147});
  g.map={...g.map,ground:()=>208,biomeAt:()=>'jungle',baseAt:(_,y)=>y>=208?'stone':null};
  Object.assign(g.h,{x:640,y:208,grounded:true,face:1});
  const m=creature(id,640+gap,208,'jungle',g);
  applyElite(m,['giant']);
  m.freeze=15;
  g.slimes=[m];g.encounters.remaining=30;g.combatSeed=1421;
  return {g,m};
}

function shot(g,m,kind) {
  const hp=m.hp;
  tick(g,STEP,{cast:{kind,x:m.x,y:m.y-16}});
  assert.equal(g.sparks.length,1);
  for(let i=0;i<90 && g.sparks.length;i++)tick(g,STEP);
  assert.equal(g.sparks.length,0);
  return hp-m.hp;
}

test('Spark and ice lance reach vulnerable targets through the normal cast path',()=>{
  for(const id of ['doll','leech']) {
    const {g,m}=duel(id);
    g.knowsSpark=true;
    assert.equal(shot(g,m,'spark'),13);
    assert.equal(shot(g,m,'spark'),12);
  }
  const {g,m}=duel('dragonfly');
  g.knowsIce=true;
  assert.equal(shot(g,m,'ice'),25);
  assert.ok(m.chill>0);
});

test('the arrow itself stays physical, only its delayed tick spends poison resistance',()=>{
  const {g,m}=duel('doll');
  addStock(g,'bow',1);addStock(g,'poisonArrow',3);
  for(const loss of [8,7,8]) {
    assert.equal(shot(g,m,'poisonArrow'),10);
    const hp=m.hp;
    assert.ok(m.arrowPoison>0);
    for(let i=0;i<121;i++)tick(g,STEP);
    assert.equal(hp-m.hp,loss);
  }
});

test('#597 · saving keeps species-specific damage fractions and the remaining arrow poison timer',()=>{
  const g=createGame(undefined,'fox',{generatorVersion:7,size:'small',seed:302082});
  const m=creature('doll',1664,176,'jungle',g);g.slimes=[m];
  typedDamage(m,1,'fire');typedDamage(m,1,'poison');m.arrowPoison=.7;
  const next=createGame(JSON.parse(JSON.stringify(snapshot(g)))).slimes.find(a=>a.id==='doll');
  assert.deepEqual(next.damageRemainders,{fire:25,poison:-25});
  assert.equal(next.arrowPoison,.7);
  assert.equal(typedDamage(next,1,'fire'),2);
  assert.equal(damageRemainders('doll',{fire:50,poison:-51,slash:25}),undefined);
  assert.equal(damageRemainders('frog',{fire:25,poison:.5}),undefined);
});

test('actual sword applies slash before elite and directional armor, even when armor absorbs the hit',()=>{
  for(const armored of [false,true]) {
    const {g,m}=duel('crab',36);
    if(armored)applyElite(m,['armored']);
    m.dir=-1;
    for(let i=0;i<50 && m.hitAt===undefined;i++)tick(g,STEP,{slash:true});
    assert.ok(Number.isFinite(m.hitAt));
    assert.equal(m.damageRemainders.slash,-50);
    assert.equal(m.maxHp-m.hp,armored?4:6);
    if(armored)assert.equal(m.eliteRemainder,20);
    else assert.equal(m.armorRemainder,-40);
  }
});

test('changing weapons mid-swing preserves the original damage type in both directions',()=>{
  for(const swordFirst of [true,false]) {
    const {g,m}=duel('crab',36);
    function equip(item) {
      const app={mode:'pack'};
      assert.equal(addStock(g,item,1),1);
      editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
      assert.ok(editPack(g,app,'wear:mainHand'));
    }
    if(!swordFirst)equip('gearR041');
    tick(g,STEP,{slash:true});
    assert.ok(g.h.action);
    equip(swordFirst?'gearR041':'gearR039');
    for(let i=0;i<60 && m.hitAt===undefined;i++)tick(g,STEP);
    assert.ok(Number.isFinite(m.hitAt));
    assert.equal(m.damageRemainders?.slash,swordFirst?-50:undefined);
  }
});
