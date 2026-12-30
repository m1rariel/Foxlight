import {createGame,playerSnapshot,restoreGuestGame} from './world.js';
import {characterFor} from './characters.js';
import {blocked} from './terrain.js';
import {returnLanding} from './portal.js';
import {loadJourney} from './journey.js';
import {session} from './session.js';
import {resetSelection,restoreInventory,saveInventory} from './inventory.js';

// Only accept personal fields from a saved profile. No world overrides.
const personalSaveKeys=new Set(`species x y motion lives shadowCooldown shadow bed
  contactType contactDelay airSeconds hp hpUnit inv mana manaRecovery stamina staminaRecovery
  soupTime meal potion barrier barrierRemainder conditions fallen dirt ore rareOre fruit bag
  inventory gear workbenchKits chestKits coins coinFifths equippedFangId fangCount
  fangTimers equippedAncientId equippedBowId tailor professions progression talents journey guide
  knowsSpark sparkHits grimoire knowsIce knowsSummon knowsBarrier knowsHeal knowsWind knowsEarth
  magicCycle trials fireRemainder wisps foxTimers wolves raccoon pendingCharm knownRecipes newRecipes
  fishingLog residentJournal settledBeforeJournal keeperNoteRead blueprint purchasedBlueprint
  acquiredBlueprints`.split(/\s+/));
// Optional personal fields are private even before their first assignment.
const privateKeys=new Set(`h guest coopHost fallen lives bed pack bag dirt ore rareOre fruit workbenchKits chestKits
  gear coins coinFifths equippedFangId fangCount equippedAncientId equippedBowId scarfGift
  professions progression journey guide knowsSpark sparkHits grimoire knowsIce knowsSummon knowsBarrier
  knowsHeal knowsWind knowsEarth magicCycle trials fireRemainder wisps foxTimers wolves ancient
  spirit decoys slimeMemory personalId personalChestIds courier raccoonJump pendingCharm knownRecipes newRecipes
  fishingLog anglerRevision residentJournal legacyResidents trails keeperNoteRead blueprint
  purchasedBlueprint acquiredBlueprints ultimateCooldown cam camY viewWidth viewHeight toast
  toastTime recipeNotice shake stop respawn noclip drop quickSlot directPlacement fishing
  fishingMode miniUseRefused openVillageTrade openLoot openDialogue openTailor openBeaconMenu
  sounds heroHitAt spikes defeatRevision lastBubbleAt catCopies catStep bucket
  rabbitEffect rabbitHeard rabbitLanding rabbitPreview`.split(/\s+/));

// The live pack supersedes the last capture while a player is connected.
// A transferred item can still appear in that older snapshot.
const activeIds=new WeakMap();
function reservedItems(host,playerId) {
  const ids=new Set(),bows=new Set(),online=new Set();
  function scan(cells) {
    if(!Array.isArray(cells))return;
    for(const c of cells) {
      if(c?.instanceId)ids.add(c.instanceId);
      if(c?.bowId)bows.add(c.bowId);
    }
  }
  scan(host.pack.cells);
  for(const guest of host.guests??[]) {
    scan(guest.pack.cells);
    online.add(activeIds.get(guest));
  }
  for(const [id,profile] of Object.entries(host.coopProfiles??{}))
    if(id!==playerId && !online.has(id))scan(profile?.inventory?.cells);
  for(const chest of host.chests)scan(chest.slots);
  for(const d of host.decor)if(d.display)scan([d.display]);
  for(const drop of host.coinDrops)if(drop.fang)scan([drop.fang]);
  return {ids,bows};
}

// Use a short public sequence, never the connection credential, in starter IDs.
function identifyStarters(host,game) {
  const {ids}=reservedItems(host);
  for(const c of game.pack.cells)if(c?.instanceId?.startsWith('starter:')) {
    let n=1;
    while(ids.has('coop:'+n+':'+c.item))n++;
    c.instanceId='coop:'+n+':'+c.item;
    ids.add(c.instanceId);
  }
}

export function guestView(host,species=host.h.species,profile=null,playerId) {
  const data={};
  if(profile===null) {
    if(characterFor(species).id!==species)throw new TypeError('Invalid guest species');
    const starter=createGame(null,species);
    // Give these tools their own IDs before validating the shared displays.
    // A host may already have put their original sword on a rack.
    identifyStarters(host,starter);
    Object.assign(data,guestProfile(starter),{x:host.h.x,y:host.h.y});
  } else {
    if(!profile || typeof profile!=='object' || Array.isArray(profile) ||
       characterFor(profile.species).id!==profile.species || profile.inventory?.version!==3 ||
       !profile.progression || !profile.professions || !Number.isFinite(profile.x) ||
       profile.x<host.map.west+12 || profile.x>host.map.east-12 || !Number.isFinite(profile.y))throw new TypeError('Invalid guest profile');
    for(const key of personalSaveKeys)if(Object.hasOwn(profile,key))data[key]=profile[key];
    if(playerId && Array.isArray(data.inventory.cells)) {
      const {ids,bows}=reservedItems(host,playerId);
      for(const c of data.inventory.cells) {
        if(ids.has(c?.instanceId) || bows.has(c?.bowId))throw new TypeError('Duplicate guest item');
        if(c?.bowId)bows.add(c.bowId);
      }
    }
  }
  if(blocked(host,data.x,data.y)) {
    const target=returnLanding(host,data) ?? host.h;
    data.x=target.x;data.y=target.y;
    delete data.motion;
  }
  // A player may return after somebody else has removed their bed.
  const bed=data.bed && host.decor.find(d=>d.item==='bed' && d.x===data.bed.x && d.y===data.bed.y);
  if(!bed)delete data.bed;
  const local=restoreGuestGame(host,data);
  if(!local.used || blocked(host,local.h.x,local.h.y))throw new TypeError('Invalid guest profile');
  local.bed=bed??null;
  if(profile===null)loadJourney(local,null);
  // The host simulation is already running; wolf hit timestamps use that clock.
  if(local.wolves)local.wolves.rage.lastHit=host.t;
  Object.assign(local,{
    guest:true,coopHost:host,viewWidth:512,viewHeight:288,
    toast:'',toastTime:0,recipeNotice:0,shake:0,stop:0,respawn:0,noclip:null,
    directPlacement:null,fishing:null,miniUseRefused:false,
    openVillageTrade:null,openLoot:null,openDialogue:null,openTailor:null,openBeaconMenu:null,
    sounds:[],raccoonJump:false,spikes:null,
  });
  for(const key of Object.keys(local))if(!privateKeys.has(key))delete local[key];
  const game=new Proxy(local,{
    get:(obj,key)=>privateKeys.has(key)?obj[key]:host[key],
    has:(obj,key)=>privateKeys.has(key)?key in obj:key in host,
    set(obj,key,value,receiver) {
      const source=privateKeys.has(key)?obj:host;
      // Simulation previews inherit from a player. Their temporary position
      // and draft grid must stay on the preview, not replace the live hero.
      return Reflect.set(source,key,value,receiver===game?source:receiver);
    },
    deleteProperty(obj,key) {
      return delete (privateKeys.has(key)?obj:host)[key];
    },
    ownKeys:obj=>[...Object.keys(obj),...Object.keys(host).filter(k=>!privateKeys.has(k))],
    getOwnPropertyDescriptor:(obj,key)=>privateKeys.has(key)?
      Object.getOwnPropertyDescriptor(obj,key):Object.getOwnPropertyDescriptor(host,key)
  });
  // Inventory accessors and the automatic apple shortcut are keyed by the
  // live game object. Bind them to the proxy too, not just its backing object.
  restoreInventory(game,saveInventory(local));
  resetSelection(game);
  if(playerId)activeIds.set(game,playerId);
  return game;
}

export function guestProfile(game) {
  const saved=playerSnapshot(game);
  saved.inventory??=saveInventory(game);
  // Empty progress is significant: the legacy world loader otherwise infers
  // experience from shared boss victories and the already lit beacon.
  saved.progression??={xp:0,points:0,events:[]};
  return saved;
}

export function guestSession(host,sounds,species=host.h.species,profile=null,draw,playerId) {
  const initialGame=guestView(host,species,profile,playerId);
  return session({initialGame,draw,storage:{probe(){},getItem:()=>null,setItem(){}},
    sound:{enable(){},play(name){if(sounds.length<8)sounds.push(name);}},fullscreen(){}});
}

export const validKey=k=>typeof k==='string' && /^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Space|Enter|Escape|Tab|Shift(Left|Right)|Alt(Left|Right)|Backspace|BracketLeft|BracketRight|Equal|Minus|Slash|Comma|Text)$/.test(k);
const coord=n=>Number.isFinite(n) && Math.abs(n)<=2048;
const button=k=>k===0 || k===1 || k===2;
export function remoteInput(player,packet) {
  if(!Array.isArray(packet))return false;
  const [op,a,b,c,d,,mod]=packet;
  if(op==='clear')player.clear();
  else if(op==='keyDown' && validKey(a) && typeof b==='string' && b.length<=4)player.keyDown(a,b);
  else if(op==='release' && validKey(a))player.release(a);
  else if(op==='release' && button(a) && coord(b) && coord(c))player.release(a,b,c);
  else if(op==='point' && coord(a) && coord(b))player.movePointer(a,b);
  else if(op==='wheel' && coord(a))player.wheel(a);
  else if(op==='pointerDown' && button(a) && coord(b) && coord(c))
    player.pointerDown(a,b,c,d===true,false,{shiftKey:!!mod?.shiftKey,ctrlKey:!!mod?.ctrlKey,altKey:!!mod?.altKey});
  else return false;
  return true;
}
