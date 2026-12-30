// #243. Controlled source comparison, independent of the live duel and unlock route.
// Run with node scripts/combat-balance-sources.mjs to compare builds.
import assert from 'node:assert/strict';
import {createGame,tick,STEP,dark} from '../game/world.js';
import {creature} from '../game/encounters.js';
import {addStock} from '../game/inventory.js';
import {armorPoints} from '../game/armor.js';
import {series} from '../game/series.js';
import {defend} from '../game/defense.js';
import {ordinaryPower} from '../game/biome-damage.js';
import {mobStats} from '../game/mob-ai.js';
import { sampleRates as rates } from './combat-sample.mjs';
import {perceptionSettings} from '../game/mob-perception.js';
import {applyElite,eliteDamage,eliteIncoming} from '../game/elite.js';

const spec={seed:147,size:'small',generatorVersion:8};
function arena(zone) {
  const g=createGame(undefined,'fox',spec);
  assert.equal(g.rules.mode,1);
  g.used=true;
  g.map={...g.map,ground:()=>208,biomeAt:()=>zone,baseAt:(_,y)=>y>=208?'stone':null};
  Object.assign(g.h,{x:640,y:208,grounded:true});
  g.slimes=[];
  return g;
}
// One unmodified direct attack, without touch damage, statuses, blocks or healing.
// Repeat its loss against 100 HP separately from the mixed live duel.
function directHits(g,m) {
  const stats=mobStats[m.id];
  const power=(stats?.damage??1)*ordinaryPower(m.id);
  const suits=[null,...new Set(Object.values(series).filter(p=>p.kind==='head').map(p=>p.metal))];
  assert.equal(suits.length,6);
  return suits.map(metal=>{
    const gear=Object.fromEntries(Object.entries(series)
      .filter(([,p])=>metal && p.metal===metal && ['head','body','gloves','legs','feet','cloak'].includes(p.kind))
      .map(([id,p])=>[p.kind,id]));
    assert.equal(Object.keys(gear).length,metal?6:0);
    const probe={...g,gear};
    const damage=defend(probe,m,stats,true,g.h.x-m.x,power);
    return {metal,defense:armorPoints(probe),damage,hits:Math.ceil(g.h.hp/damage)};
  });
}
const comparisons=[];
for(const [zone,{weights}] of Object.entries(rates)){
  const g=arena(zone);
  for(const id of Object.keys(weights)){
    const base=creature(id,688,208,zone,g);
    const day=perceptionSettings(g,base,false),night=perceptionSettings(g,base,true);
    const giant=creature(id,688,208,zone,g),armored=creature(id,688,208,zone,g);
    applyElite(giant,['giant']);
    applyElite(armored,['armored']);
    const armoredDamage=Array.from({length:20},()=>eliteIncoming(armored,1)).reduce((a,b)=>a+b,0);
    comparisons.push({zone,id,direct:directHits(g,base),day:day.detection,night:night.detection,
      reaction:night.reaction/day.reaction,chase:night.chase/day.chase,
      hp:base.hp,giantHP:giant.hp,giantDamage:eliteDamage(g,giant),armoredDamage});
  }
}
assert.equal(comparisons.length,30);

function projectile(id,kind,giant) {
  const g=arena('jungle');
  // A learned spell or stocked bow is a precondition of this isolated probe.
  if(kind==='poisonArrow'||kind==='arrow'){
    addStock(g,'bow',1);addStock(g,kind,1);
  }else if(kind==='spark')g.knowsSpark=true;
  else if(kind==='ice')g.knowsIce=true;
  const m=creature(id,748,208,'jungle',g);
  if(giant)applyElite(m,['giant']);
  m.freeze=5;
  g.slimes=[m];
  tick(g,STEP,{cast:{kind,x:m.x,y:m.y-16}});
  assert.equal(g.sparks.length,1);
  for(let i=0;i<170;i++)tick(g,STEP);
  assert.ok(m.hp<m.maxHp);
  if(giant)assert.ok(m.hp>0,'Damage capped by target health');
  return {id,kind,giant,damage:m.maxHp-m.hp,maxHp:m.maxHp};
}
const projectiles=[];
for(const id of ['frog','doll','leech','dragonfly','heron']){
  for(const giant of [false,true])
    for(const kind of ['arrow','poisonArrow','spark','ice'])projectiles.push(projectile(id,kind,giant));
}

// Isolate the price of a second attacker. The hero stands still, fully exposed.
const groups=[];
for(const [zone,id] of Object.entries({valley:'boar',jungle:'frog',mushroom:'amanita',desert:'hound',frost:'ibex'})){
  for(const count of [1,2])for(const clock of [224,64]){
    const g=arena(zone);
    g.clock=clock;
    g.encounters.remaining=31;
    const positions=[688,592].slice(0,count);
    g.slimes=positions.map(x=>creature(id,x,208,zone,g));
    let frames=0,peak=0;
    const losses=[];
    while(g.h.hp>0 && frames<30/STEP){
      const hp=g.h.hp;
      tick(g,STEP);
      frames++;
      assert.equal(dark(g)>=.5,clock===64);
      assert.equal(g.slimes.length,count);
      peak=Math.max(peak,g.slimes.filter(m=>m.attacking).length);
      if(g.h.hp<hp)losses.push([frames,hp-g.h.hp]);
    }
    groups.push({zone,id,positions,clock,frames,peak,losses,hp:g.h.hp});
  }
}
console.log(JSON.stringify({spec,hero:'fox',mode:1,x:640,y:208,comparisons,projectiles,groups},null,2));
