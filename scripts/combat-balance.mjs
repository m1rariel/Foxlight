// Run with node scripts/combat-balance.mjs > /tmp/foxlight-combat.json.
// Controlled single-enemy samples use the base poise before applying elite modifiers.
import { poiseLimit } from '../game/poise.js';
import {ordinaryPower} from '../game/biome-damage.js';
import { defend } from '../game/defense.js';
import { combatWindows } from './combat-windows.js';
import assert from 'node:assert/strict';
import { createGame, dark, STEP, tick } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { sampleRates as rates } from './combat-sample.mjs';
import { mobStats } from '../game/mob-ai.js';
import { presets } from '../game/difficulty.js';
import { blocked, solid } from '../game/terrain.js';
import { combatRoll } from '../game/mimic-loot.js';
import { armorPoints } from '../game/armor.js';
import { activeWeapon, series } from '../game/series.js';
import { addStock } from '../game/inventory.js';
import { editPack } from '../game/pack-controls.js';
import { applyElite } from '../game/elite.js';

const mapSpec={generatorVersion:7,size:'small',seed:42};
const combatSeed=1421,clock=224,timeout=30;
const rng={combatSeed};
for(let i=0;i<155;i++)assert.ok(combatRoll(rng)>=.05);

// Feet from an encounterSites survey of seed 42, before comparing outcomes.
// The hero starts 40 px to the left. Airborne enemies start 48 px above ground.
const positions={
  slime:[1616,176],hedgehog:[1616,176],wasp:[1616,128],magpie:[1616,128],boar:[1624,176],stump:[1624,176],
  frog:[2944,224],leech:[2976,224],heron:[2944,176],dragonfly:[2944,176],crab:[3184,256],doll:[3192,256],
  amanita:[-3200,208],jelly:[-3200,160],snail:[-2656,128],mantis:[-2664,128],mole:[-3136,208],puffball:[-3240,208],
  scorpion:[6256,208],cobra:[6256,208],scarab:[6256,208],vulture:[6256,160],mimic:[8568,192],hound:[8568,192],
  ibex:[-8824,64],golem:[-8824,64],leopard:[-8824,64],owl:[-8832,16],bat:[-4512,800],centipede:[-4512,848],
};
const seconds=t=>Math.round(t*1000)/1000;
const intervals=times=>times.slice(1).map((t,i)=>seconds(t-times[i]));

// React to the visible tell once, close distance and turn back for the reply.
// Both policies use only ordinary sword swings. No skill, item or special finisher.
function controller(policy,{near=36,jumpHeight=40,dashDelay=0}={}){
  let warned=false,delay=-1;
  return (h,m)=>{
    if(policy==='hold')return {slash:true};
    if(policy==='idle')return {};
    const dx=m.x-h.x;
    if(m.warning && !warned)delay=dashDelay;
    const dash=!!m.warning && delay--===0 && !h.dash && h.stamina>=1;
    warned=!!m.warning;
    const move=dash || Math.abs(dx)>near || dx*h.face<0;
    return {dash,slash:!dash && Math.abs(dx)<=60,left:move && dx<0,right:move && dx>0,
      jump:h.grounded && h.y-m.y>jumpHeight && Math.abs(dx)<72};
  };
}

// node scripts/combat-balance.mjs day reference
// A metal instead of reference keeps the original full-suit control.
function suit(metal){
  const gear=Object.fromEntries(Object.entries(series)
    .filter(([,part])=>part.metal===metal && ['head','body','gloves','legs','feet','cloak'].includes(part.kind))
    .map(([id,part])=>[part.kind,id]));
  assert.equal(Object.keys(gear).length,6,'Unknown or incomplete armor set');
  return gear;
}
const reference=process.argv[3]==='reference';
const metal=reference?undefined:process.argv[3];
const gear=metal?suit(metal):{};
const stageGear={
  valley:{},
  jungle:{mainHand:'gearR039',gloves:'gearR081'},
  mushroom:{mainHand:'gearR047',gloves:'gearR081'},
  desert:{mainHand:'gearR047',...suit('copper')},
  frost:{mainHand:'gearR051',...suit('iron')},
};
const equipment=Object.fromEntries(Object.keys(rates).map(zone=>{
  const items=reference?stageGear[zone]:gear;
  return [zone,{gear:items,weapon:items.mainHand??'sword',defense:armorPoints({h:{},gear:items})}];
}));

function duel(zone,id,policy,variant='day',tactics){
  const {gear,defense}=equipment[zone];
  const g=createGame(undefined,'fox',mapSpec,presets[1]);
  const {h}=g,[x,y]=positions[id];
  const m=creature(id,x,y,zone,g);
  const poise=poiseLimit(m,mobStats[id]);
  const tier=id==='mimic'?'special':poise<=2?'weak':poise<=4?'ordinary':'heavy';
  if(variant==='armored')applyElite(m,['armored']);
  const hero=[x-40,y+(mobStats[id]?.fly?48:0)];
  Object.assign(h,{x:hero[0],y:hero[1],grounded:true,face:1});
  assert.equal(g.map.biomeAt(x,y-1),zone);
  assert.ok(solid(g,h.x,h.y) && !blocked(g,h.x,h.y,12,32) && !blocked(g,x,y,12,17),id);
  assert.equal(h.hp,100);
  assert.equal(h.tool,0);
  const app={};
  for(const [slot,item] of Object.entries(gear)){
    assert.equal(addStock(g,item,1),1);
    editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
    assert.ok(editPack(g,app,'wear:'+slot),item);
  }
  assert.deepEqual(g.gear,gear);
  assert.equal(activeWeapon(h)?.item,gear.mainHand);
  assert.equal(h.tool,0);
  assert.equal(armorPoints(g),defense);
  // #208 uses the ordinary attack for the biome for the hero column. Keep it
  // separate from the species' own base power and live contact damage.
  const ordinaryLoss=defend(g,m,mobStats[id],true,h.x-m.x,ordinaryPower(id));
  const speciesLoss=defend(g,m,mobStats[id],true,h.x-m.x,(mobStats[id]?.damage??1)*ordinaryPower(id));
  const direct={ordinaryLoss,ordinaryHits:Math.ceil(h.hp/ordinaryLoss),
    speciesLoss,speciesHits:Math.ceil(h.hp/speciesLoss)};
  g.slimes=[m];
  g.encounters.remaining=timeout+1; // Only the first encounter, no reinforcements.
  const startClock=variant==='night'?64:clock;
  g.clock=startClock;g.used=true;g.combatSeed=combatSeed;
  const control=controller(policy,tactics),observer=combatWindows();
  const inputs=[],swings=[],hits=[],losses=[],heals=[],dashes=[],warnings=[],attacks=[];
  let frames=0,outcome='timeout';
  for(;frames<timeout/STEP;){
    const input=control(h,m);
    const keys=Object.keys(input).filter(k=>input[k]).join('+');
    if(inputs.at(-1)?.[1]!==keys)inputs.push([frames,keys]);
    const old={hp:h.hp,enemy:m.hp,hit:m.hitAt,action:h.action,dash:h.dash,
      warning:m.warning,attack:m.attacking};
    tick(g,STEP,input);
    frames++;
    const t=seconds(g.t);
    assert.ok(!h.action?.critical && !h.sneaking && h.hp<=old.hp && !g.miniBoss,id);
    assert.equal(dark(g)>=.5,variant==='night');
    if(!g.slimes.length){
      assert.ok(m.hp>0 && h.hp>0 && m.away>0,id);
      outcome='despawn';
      break;
    }
    assert.ok(g.slimes.length===1 && g.slimes[0]===m,id);
    if(h.action && h.action!==old.action)swings.push(t);
    if(h.dash && !old.dash)dashes.push(t);
    if(m.hitAt!==old.hit)hits.push([t,old.enemy-m.hp]);
    if(h.hp<old.hp)losses.push([t,old.hp-h.hp]);
    if(m.hp>old.enemy)heals.push([t,m.hp-old.enemy]);
    if(m.warning && !old.warning)warnings.push(t);
    const previous=m.hp>0?observer.sample(g,m):null;
    if(m.attacking && !old.attack)attacks.push({time:t,
      windup:previous?.phase==='warning' && previous.status==='complete'?previous.seconds:null});
    if(h.hp<=0 || m.hp<=0){
      outcome=h.hp<=0?(m.hp<=0?'mutual':'loss'):'win';
      break;
    }
  }
  const windows=observer.finish(g.t,outcome);
  const recovery=windows.filter(w=>w.phase==='recover' && w.status==='complete').map(w=>w.seconds);
  assert.ok(swings.length<155);
  return {zone,id,policy,variant,tier,poise,direct,startClock,hero,enemy:[x,y],maxHp:m.maxHp,heavy:mobStats[id]?.heavy??false,
    outcome,frames,seconds:seconds(g.t),heroHp:h.hp,enemyHp:m.hp,inputs,swings,dashes,
    swordHits:hits,heroHpLosses:losses,enemyHealing:heals,firstSwordHit:hits[0]?.[0]??null,firstSwordDamage:hits.find(([,hp])=>hp>0)?.[0]??null,
    firstHeroLoss:losses[0]?.[0]??null,warnings,attacks,recovery,windows,
    attackIntervals:intervals(attacks.map(a=>a.time)),swordIntervals:intervals(hits.map(([t])=>t))};
}

const variant=process.argv[2]??'day';
assert.ok(['day','night','armored'].includes(variant));
const policies=['idle','hold','active'];
const runs=[];
for(const [zone,{weights}] of Object.entries(rates))
  for(const id of Object.keys(weights))
    for(const policy of policies)runs.push(duel(zone,id,policy,variant));
assert.equal(runs.length,90);
// Supplemental controls never replace losses or timeouts in the common benchmark.
const responses=[];
if(reference && variant==='day') {
  for(const [id,tactics] of Object.entries({
    owl:{jumpHeight:90},centipede:{dashDelay:-1},mimic:{near:26,jumpHeight:0,dashDelay:25},
  })) {
    const {zone}=runs.find(r=>r.id===id);
    responses.push({...duel(zone,id,'active',variant,tactics),tactics});
  }
}
const summary=Object.fromEntries(policies.map(policy=>{
  const sample=runs.filter(r=>r.policy===policy);
  const count=outcome=>sample.filter(r=>r.outcome===outcome).length;
  return [policy,{win:count('win'),loss:count('loss'),timeout:count('timeout'),mutual:count('mutual'),despawn:count('despawn'),
    withDash:sample.filter(r=>r.dashes.length).length,withEnemyHealing:sample.filter(r=>r.enemyHealing.length).length}];
}));
console.log(JSON.stringify({mapSpec,combatSeed,variant,clock:runs[0].startClock,timeout,step:STEP,hero:'fox',
  ...(reference?{reference:equipment}:{weapon:'sword',gear,...(metal?{metal,defense:equipment.valley.defense}:{})}),
  rules:presets[1],summary,notes:[
    'Fixed starting positions. One creature, no additional spawns. Idle is an unopposed control.',
    'Inputs are [zero-based frame, held keys] until the next change. Times use simulation seconds excluding hit stop.',
    'HP losses include contact, status and projectile damage. Sword hits include absorbed strikes.',
    'Healing by enemies is logged. Heavy is the implementation flag, not a specification class.',
    'Windows use observed AI moves and simulation time. A null move is unidentified. Slimes have no recover state.',
    'Only complete warning and recover windows feed windup and recovery. Unpaired phases lack a matching attack.',
    'Grab pauses recovery. Opening is separate. Incomplete phases end with the duel. Attack states do not imply damage.',
  ],runs,...(responses.length?{responses}:{})},null,2));
