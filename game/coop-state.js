import {W,H,Screen} from './art.js';
import {isPersonalChest} from './chests.js';
import {characters} from './characters.js';
import {generateMap} from './generator.js';
import {valleyMap} from './terrain.js';
import {renderer} from './render.js';
import {encodeFrame,decodeFrame} from './coop-frame.js';

// Only the guest's own view is replicated. Never enumerate the host/session
// object: it also holds credentials, dormant profiles and other players' packs.
const fields=new Set(`mapSpec grid h t cam camY clock rules used dirt ore rareOre gear
  workbenchKits workbenches stations recipeNotice chestKits coins coinDrops shake stop
  slimes nodes plots crops watered cropKinds fruit bag lit knowsSpark sparks enemyShots balls
  spores sporeSeeds bursts win toast toastTime respawn effects particles texts combatSeed
  professions cropSeq cropKeys pack chests knownRecipes newRecipes water settlementClearings
  residents workshopSites gates miniSites treasureSites recipeSites trials scribe caveLife
  encounters journey materials greenPortal progression circuit fires finale grimoire
  knowsIce knowsSummon knowsBarrier knowsHeal knowsWind knowsEarth modelLadder pendingCharm
  keeperNoteRead bed blueprint purchasedBlueprint decor finishes ancientRewards decoys
  miniWins miniHealth miniRemainders miniEffects bossWins bossRematchWins relics victoryLoot
  residentJournal trails legacyResidents acquiredBlueprints treasureLoot fishingLog drop
  magicCycle sparkHits wisps fireRemainder forestWins quickSlot ultimateCooldown lives
  foxTimers wolves spirit ancient spikes fishing miniBoss sparkLights slimeTrail
  equippedFangId equippedAncientId equippedBowId directPlacement heroHitAt criticalHit
  courier personalId slimeMemory fishingMode coinFifths lastBubbleAt rareCall rareShower villageFx
  catStep catCopies rabbitHeard rabbitEffect rabbitPreview`.split(/\s+/));
const uiFields='px py blockLayer slope miningTarget movingChest combatOptions weather mute persistence scale fontHeight'.split(' ');
const publicFields=`species x y face vx vy grounded stride tool charge hurt land cosmeticScarf regaliaArmor
  springBoots goldGlove fangBlade starterSword offHandTool`.split(/\s+/);
const pick=(obj,keys)=>Object.fromEntries(keys.map(k=>[k,obj[k]]));
const maxState=300000; // UTF-8 expansion and envelope must fit the transport's 1 MiB cap.

// The other players contribute poses only. In particular, combat actions can
// point to inventory stacks and targets that have no place in a party sprite.
function pose(h) {
  return {...pick(h,publicFields),hp:h.hp>0?1:0,
    action:h.action && pick(h.action,['tool','t','down','strong','index']),
    seriesWeapon:h.seriesWeapon && pick(h.seriesWeapon,['kind','item'])};
}
function visible(g,key) {
  const value=g[key];
  if(key==='encounters')return !!value; // marsh rendering only needs the flag
  if(key==='water' && value)return {cells:value.cells,lake:value.lake};
  if(key==='chests')return value.map(c=>({
    id:c.id,x:c.x,y:c.y,name:c.name,personal:isPersonalChest(g,c),slots:[c.slots.some(Boolean)]
  }));
  if(key==='rabbitPreview' && value)return {cells:value.cells};
  if(key==='rabbitHeard' && value)return g.slimes.map(m=>value.get(m));
  if(key==='h' && value.grab) {
    const mob=g.slimes.indexOf(value.grab.mob);
    if(mob<0)throw new TypeError('Detached grab');
    return {...value,grab:{...value.grab,mob}};
  }
  return value;
}
function encode(k,v) {
  if(k==='coopHost'||k==='coopProfiles'||k==='coopId'||k==='guests')throw new TypeError('Private reference');
  if(v instanceof Map)return {$map:[...v]};
  if(v instanceof Set)return {$set:[...v]};
  if(typeof v==='number' && !Number.isFinite(v))throw new TypeError('Non-JSON number');
  return v;
}
const record=v=>!!v && typeof v==='object' && Object.getPrototypeOf(v)===Object.prototype;
const coordinate=n=>Number.isFinite(n) && Math.abs(n)<65536;
const positions=new Set(['x','y','px','py','targetX','targetY','vx','vy']);
function revive(k,v) {
  if(k==='__proto__'||k==='constructor'||k==='prototype')throw Error('Unsafe key');
  if(typeof v==='number' && !(Math.abs(v)<=Number.MAX_SAFE_INTEGER))throw Error('Invalid number');
  if(positions.has(k) && v!==null && !coordinate(v))throw Error('Invalid coordinate');
  if(k==='length' && (!Number.isInteger(v) || v<0 || v>65536))throw Error('Invalid length');
  if(record(v) && (Object.hasOwn(v,'$map') || Object.hasOwn(v,'$set'))) {
    if(Object.keys(v).length!==1)throw Error('Bad collection');
    if(Array.isArray(v.$set))return new Set(v.$set);
    if(!Array.isArray(v.$map) || !v.$map.every(e=>Array.isArray(e) && e.length===2))throw Error('Bad map');
    return new Map(v.$map);
  }
  return v;
}

// Sparse changes only descend into matching JSON records or array positions.
// Shape changes replace that subtree. Tagged collections stay atomic.
function changes(old,value) {
  if(old===value)return undefined;
  if(!old || !value || typeof old!=='object' || typeof value!=='object' ||
      Array.isArray(old)!==Array.isArray(value) || old.$map || old.$set || value.$map || value.$set)
    return value;
  const keys=Object.keys(value);
  if(keys.length!==Object.keys(old).length || keys.some(k=>!Object.hasOwn(old,k)))return value;
  const edits=Object.create(null);
  for(const key of keys) {
    const delta=changes(old[key],value[key]);
    if(delta!==undefined)edits[key]=delta;
  }
  return Object.keys(edits).length ? {$d:edits} : undefined;
}
function apply(old,change) {
  if(!record(change) || !Object.hasOwn(change,'$d'))return change;
  if((!record(old) && !Array.isArray(old)) || Object.keys(change).length!==1 || !record(change.$d))
    throw Error('Bad change');
  const copy=Array.isArray(old)?old.slice():{...old};
  for(const [key,value] of Object.entries(change.$d)) {
    if(!Object.hasOwn(old,key) || (Array.isArray(old) && key==='length'))throw Error('Bad change key');
    copy[key]=apply(old[key],value);
  }
  return copy;
}

// TCP preserves order. Commit the baseline only when building a state packet,
// never on skipped frames or pixel fallbacks.
export function stateEncoder() {
  let previous=new Map(),seq=0;
  return (g,app)=>{
    const next=new Map(),updates=[],removed=[];
    function field(k,v) {
      if(v===undefined)return;
      const json=JSON.stringify(v,encode);
      if(json===undefined)return;
      next.set(k,json);
      const old=previous.get(k);
      if(old===json)return;
      let body=json;
      if(old && json.length>40 && typeof v==='object') {
        const sparse=JSON.stringify(changes(JSON.parse(old),JSON.parse(json)));
        if(sparse && sparse.length<json.length)body=sparse;
      }
      updates.push(JSON.stringify(k)+':'+body);
    }
    for(const k of fields)field(k,visible(g,k));
    field('party',(g.party??[]).filter(h=>h!==g.h).map(pose));
    field('ui',pick(app,uiFields));
    for(const key of previous.keys())if(!next.has(key))removed.push(key);
    const line='['+seq+',{'+updates.join(',')+'},'+JSON.stringify(removed)+']';
    if(line.length>maxState)return null;
    previous=next;
    seq++;
    return line;
  };
}

const positioned=o=>record(o) && coordinate(o.x) && coordinate(o.y);
const validHero=h=>positioned(h) && characters.some(c=>c.id===h.species) && Number.isFinite(h.hp) &&
  (h.face===1 || h.face===-1) && Number.isFinite(h.land) && Math.abs(h.land)<=1 &&
  Number.isFinite(h.stride) && Number.isFinite(h.vx) && Number.isFinite(h.vy);
function checkView(g) {
  if(!validHero(g.h) || !Array.isArray(g.party) || g.party.length>3 || !g.party.every(validHero) ||
      !Array.isArray(g.slimes) || !g.slimes.every(positioned) || !coordinate(g.cam) || !coordinate(g.camY) ||
      !Number.isFinite(g.t) || !Number.isFinite(g.clock) || !record(g.grid?.chunks) ||
      !Array.isArray(g.particles) || !Array.isArray(g.effects) || !Array.isArray(g.texts))throw Error('Bad scene');
  if(g.rabbitHeard && (!Array.isArray(g.rabbitHeard) || g.rabbitHeard.length!==g.slimes.length))throw Error('Bad hearing');
  if(!record(g.ui) || Object.keys(g.ui).some(k=>!uiFields.includes(k)) ||
      g.ui.fontHeight!==undefined && ![7,8,9].includes(g.ui.fontHeight) ||
      g.ui.scale!==undefined && ![80,85,90,95,100].includes(g.ui.scale))throw Error('Bad UI');
}

export function stateDecoder() {
  const draw=renderer();
  let state={},seq=0;
  const allowed=k=>fields.has(k)||k==='party'||k==='ui';
  return line=>{
    if(typeof line!=='string' || line.length>maxState)throw Error('Bad state size');
    const packet=JSON.parse(line,revive);
    if(!Array.isArray(packet) || packet.length!==3)throw Error('Bad state');
    const [index,patch,removed]=packet;
    if(index!==seq || !Array.isArray(removed) || !record(patch))throw Error('Bad state');
    const g={...state};
    for(const k of removed){
      if(!allowed(k) || k==='mapSpec' || !Object.hasOwn(g,k) || Object.hasOwn(patch,k))throw Error('Bad deletion');
      delete g[k];
    }
    for(const [k,value] of Object.entries(patch)){
      if(!allowed(k) || (seq && k==='mapSpec'))throw Error('Unknown or immutable field');
      g[k]=apply(g[k],value);
    }
    checkView(g);
    if(!seq){
      g.map=g.mapSpec===null?valleyMap:generateMap(g.mapSpec);
      if(!g.map)throw Error('Unsupported map');
    }
    // A grab uses identity, not just the mob's coordinates. Keep the index in
    // the baseline so subsequent sparse updates can replace either object.
    const grab=g.h.grab;
    if(grab && (!Number.isInteger(grab.mob) || !g.slimes[grab.mob]))throw Error('Bad grab');
    const h=grab?{...g.h,grab:{...grab,mob:g.slimes[grab.mob]}}:g.h;
    const rabbitHeard=g.rabbitHeard && new Map(g.slimes.map((m,i)=>[m,g.rabbitHeard[i]]));
    const screen=draw({...g,h,rabbitHeard},{...g.ui,mode:'play',hits:[],touch:false},W,H);
    state=g;
    seq++;
    return screen;
  };
}

// Panels need the authoritative hit targets and transient drag/selection
// state. Keep a separate pixel baseline for these and non-serializable effects.
export function hostView() {
  const draw=renderer(),encodeState=stateEncoder();
  let last,previous;
  return {
    draw(g,app) {
      const surface=draw(g,app,W,H,app.mode==='play');
      last={g,app,surface};
      return surface;
    },
    packet(sounds) {
      const {g,app}=last;
      let pixels;
      // The guide can point at live entities. Keep those references local.
      if(app.mode==='play' && !g.expedition && (!g.guide || g.guide.mode==='off' && !g.guide.marker)) {
        let line;
        try {line=encodeState(g,app);}
        catch(error) {
          if(!(error instanceof TypeError))throw error; // cyclic effect references
        }
        if(line)return 'S'+sounds+':'+line;
      }
      pixels=app.mode==='play'?draw(g,app,W,H).data:last.surface.data;
      previous??=new Uint32Array(W*H);
      const delta=encodeFrame(pixels,previous);
      previous.set(pixels);
      return 'F'+sounds+':'+delta;
    }
  };
}

export function clientView() {
  const decode=stateDecoder(),panel=new Screen();
  return (kind,payload)=>{
    if(kind==='S')return decode(payload);
    if(kind!=='F')throw Error('Unknown frame');
    decodeFrame(payload,panel.data);
    return panel;
  };
}
