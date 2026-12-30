import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,snapshot,tick,STEP,useFurnishing} from '../game/world.js';
import {guestView,guestProfile,guestSession} from '../game/coop-player.js';
import {putDisplay} from '../game/display.js';
import {place} from '../game/grid.js';
import {blocked} from '../game/terrain.js';
import {startEffect} from '../game/consumables.js';
import {addStock,removeStock,stockCount,syncInventory} from '../game/inventory.js';
import {award} from '../game/progression.js';
import {buyTalent,choose} from '../game/talents.js';
import {names} from '../game/biomes.js';
import {bossNames} from '../game/gates.js';
import {editPack} from '../game/pack-controls.js';
import {personalChest,isPersonalChest} from '../game/chests.js';
import {tickRaccoon,ultimate} from '../game/raccoon-talents.js';
import {editDecor} from '../game/decor.js';
import {deposit,take} from '../game/chest-transfer.js';
import {identifyBow} from '../game/bow.js';
import {nextFang} from '../game/fang.js';

const species=['fox','wolf','cat','rabbit','raccoon'];
function host() {
  const g=createGame(null,'fox',{generatorVersion:9,size:'small',seed:42});
  g.used=true;g.guests=new Set();g.coopProfiles={};
  return g;
}
function guest(g,kind='fox',profile=null) {
  const player=guestView(g,kind,profile);
  g.guests.add(player);
  return player;
}

test('#617 · five new characters start with their own starter pack and progress',()=>{
  const g=host();
  addStock(g,'dirt',12);g.coins=37;g.h.hp=20;g.lit=true;g.knowsSpark=true;
  award(g,'beacon');buyTalent(g,'breath');
  for(const kind of species) {
    const p=guest(g,kind);
    assert.equal(p.h.species,kind);
    assert.equal(p.h.x,g.h.x);assert.equal(p.h.y,g.h.y);
    assert.notEqual(p.h,g.h);assert.notEqual(p.pack,g.pack);
    assert.notEqual(p.professions,g.professions);
    assert.equal(stockCount(p,'dirt'),0);assert.equal(p.fruit,2);
    assert.equal(p.coins,0);assert.equal(p.h.hp,100);
    assert.equal(p.progression.xp,0);assert.deepEqual(p.h.talents,[]);
    assert.equal(p.knowsSpark,false);
    assert.equal(p.grid,g.grid);assert.equal(p.chests,g.chests);
    assert.equal(p.lit,true);
    assert.equal(guestView(g,kind,guestProfile(p)).progression.xp,0);
  }
  const ids=[...g.guests].flatMap(p=>p.pack.cells.filter(c=>c?.instanceId).map(c=>c.instanceId));
  assert.equal(new Set(ids).size,ids.length);
});

test('#617 · counters, recipes, rewards and optional player state never leak to host or peers',()=>{
  const g=host(),p=guest(g),other=guest(g,'wolf');
  p.dirt=13;p.bag[0]=7;p.fruit=4;p.coins=9;p.coinFifths=2;
  p.wisps=3;p.slimeMemory=4;p.pendingCharm=true;p.scarfGift='red';
  p.gear.mainHand='sword';p.knownRecipes.add('R003');
  award(p,'beacon');
  for(const q of [g,other]) {
    assert.equal(q.dirt,0);assert.equal(q.bag[0],0);assert.equal(q.fruit,2);
    assert.equal(q.coins,0);assert.equal(q.coinFifths,undefined);
    assert.equal(q.scarfGift,undefined);assert.equal(q.pendingCharm,false);
    assert.equal(q.gear.mainHand,undefined);assert.equal(q.knownRecipes.has('R003'),false);
    assert.equal(q.progression.xp,0);
  }
  assert.equal(p.dirt,13);assert.equal(p.bag[0],7);
});

test('#617 · reconnect and host restart restore only the visitor personal state',()=>{
  for(const kind of species) {
    const g=host(),p=guest(g,kind);
    addStock(p,'dirt',17);addStock(p,'greedRing',1);
    p.gear.ring1='greedRing';syncInventory(p);
    p.coins=21;p.h.hp=67;p.h.mana=3;p.h.stamina=2;
    p.h.x+=32;p.h.y=g.map.ground(p.h.x);
    p.professions.mining.xp=35;award(p,'beacon');assert.ok(buyTalent(p,'breath'));
    p.knownRecipes.add('R003');
    const profile=guestProfile(p),saved=JSON.parse(JSON.stringify(profile));
    g.coopProfiles.player=saved;g.guests.delete(p);
    const restoredHost=createGame(snapshot(g));
    restoredHost.coopProfiles={player:saved};
    const back=guestView(restoredHost,'fox',saved);
    assert.equal(back.h.species,kind);assert.equal(back.h.x,p.h.x);assert.equal(back.h.y,p.h.y);
    assert.equal(back.h.hp,67);assert.equal(back.h.mana,3);assert.equal(back.h.stamina,2);
    assert.equal(back.coins,21);assert.equal(back.dirt,17);
    assert.equal(back.gear.ring1,'greedRing');assert.equal(back.h.greedRing,true);
    assert.equal(back.professions.mining.xp,35);assert.deepEqual(back.h.talents,['breath']);
    assert.equal(back.knownRecipes.has('R003'),true);
    back.pack.cells.find(c=>c?.item==='dirt').count++;
    assert.deepEqual(saved,profile);
    assert.equal(restoredHost.dirt,0);assert.equal(restoredHost.coins,0);
  }
});

test('#617 · compact profiles omit the world, credentials and other profiles',()=>{
  const g=host(),p=guest(g,'cat');
  g.coopProfiles.secret={inventory:{cells:[{item:'dirt',count:99}]}};
  const data=guestProfile(p);
  for(const key of ['grid','mapSpec','map','nodes','slimes','chests','decor','coopProfiles','coopHost','guests','rules','clock','miniSites','treasureSites'])
    assert.equal(Object.hasOwn(data,key),false,key);
  const encoded=JSON.stringify(data);
  assert.equal(encoded.includes('secret'),false);
  assert.ok(encoded.length<6000);
  assert.doesNotThrow(()=>JSON.stringify(p.coopHost.coopProfiles));
});

test('#617 · shared chest transfers and reconnect cannot duplicate stock or special items',()=>{
  const g=host();
  const chest={id:1,x:264,y:208,slots:Array(40).fill(null)};g.chests.push(chest);
  const p=guest(g),other=guest(g,'cat');
  addStock(p,'dirt',5);
  assert.equal(deposit(p,chest,'dirt'),5);assert.equal(p.dirt,0);
  assert.equal(take(other,chest,0),5);assert.equal(other.dirt,5);
  assert.equal(take(p,chest,0),0);
  const fang=nextFang(p);p.pack.cells[p.pack.cells.indexOf(null)]=fang;
  assert.equal(deposit(p,chest,'fangBlade'),1);
  const afterDeposit=guestProfile(p);
  assert.equal(take(g,chest,0),1);assert.equal(take(other,chest,0),0);
  const back=guestView(g,'fox',afterDeposit);
  assert.equal(stockCount(back,'fangBlade'),0);
  assert.equal(stockCount(g,'fangBlade'),1);
  assert.equal(g.dirt,0);assert.equal(p.dirt,0);assert.equal(other.dirt,5);
});

test('#617 · special ID allocation reserves host, active visitors and offline inventories',()=>{
  const g=host(),p=guest(g),other=guest(g,'rabbit');
  const bow={item:'bow',count:1,durability:100};
  const put=(q,c)=>{q.pack.cells[q.pack.cells.indexOf(null)]=c;return c;};
  const a=put(g,{...bow}),b=put(p,{...bow}),c=put(other,{...bow});
  assert.equal(identifyBow(g,a),1);assert.equal(identifyBow(p,b),2);assert.equal(identifyBow(other,c),3);
  const fangA=put(g,nextFang(g)),fangB=put(p,nextFang(p)),fangC=put(other,nextFang(other));
  assert.equal(new Set([fangA,fangB,fangC].map(f=>f.instanceId)).size,3);
  g.coopProfiles.offline=guestProfile(p);g.guests.delete(p);
  const d=put(other,{...bow});assert.equal(identifyBow(other,d),4);
  assert.ok(![fangA,fangB,fangC].some(f=>f.instanceId===nextFang(other).instanceId));
});

test('#617 · profile restoration ignores injected world fields and rejects broken inventory',()=>{
  const g=host(),p=guest(g);
  const profile=guestProfile(p);
  const back=guestView(g,'fox',{...profile,grid:{},clock:99999,coopProfiles:{secret:'value'}});
  assert.equal(back.grid,g.grid);assert.equal(back.clock,g.clock);assert.equal(back.coopProfiles,g.coopProfiles);
  assert.throws(()=>guestView(g,'fox',{...profile,inventory:{version:3,capacity:30,cells:[]}}),TypeError);
  assert.throws(()=>guestView(g,'fox',{}),TypeError);
});

test('#617 · injected draw callback and guest input retain a single world clock',()=>{
  const g=host();let draws=0;
  const player=guestSession(g,[],'raccoon',null,()=>{draws++;return [];});
  player.frame(0,512,288);player.keyDown('KeyD');
  const x=g.h.x;
  for(let i=1;i<=10;i++){tick(g,STEP);player.frame(i*40,512,288);}
  assert.ok(draws>0);assert.ok(player.world.h.x>x);assert.equal(g.h.x,x);
  assert.equal(player.world.t,g.t);
});

test('#617 · equipped bow and fang keep identity, wear and modifications on reload',()=>{
  const g=host(),p=guest(g);
  const fang=nextFang(p),slot=p.pack.cells.indexOf(null);
  p.pack.cells[slot]=fang;p.gear.mainHand='fangBlade';p.equippedFangId=fang.instanceId;
  addStock(p,'bow',1);
  const bow=p.pack.cells.find(c=>c?.item==='bow');
  bow.durability=64;bow.wearQuarter=2;identifyBow(p,bow);
  p.gear.offHand='bow';p.equippedBowId=bow.bowId;syncInventory(p);
  const back=guestView(g,'fox',guestProfile(p));
  assert.equal(back.equippedFangId,fang.instanceId);
  assert.deepEqual(back.h.fang,fang);
  assert.equal(back.equippedBowId,bow.bowId);
  assert.equal(back.pack.cells.find(c=>c?.item==='bow').durability,64);
  assert.equal(back.pack.cells.find(c=>c?.item==='bow').wearQuarter,2);
  assert.equal(stockCount(g,'fangBlade'),0);assert.equal(stockCount(g,'bow'),0);
});

test('#617 · species reserves and wolf timestamps survive the host running clock',()=>{
  const g=host();g.t=120;
  const cat=guest(g,'cat');cat.lives=4;cat.h.shadowCooldown=6;
  const backCat=guestView(g,'fox',guestProfile(cat));
  assert.equal(backCat.lives,4);assert.equal(backCat.h.shadowCooldown,6);
  const fox=guest(g);fox.wisps=3;fox.foxTimers.spirit=4;
  const backFox=guestView(g,'cat',guestProfile(fox));
  assert.equal(backFox.wisps,3);assert.equal(backFox.foxTimers.spirit,4);
  const wolf=guest(g,'wolf');
  wolf.wolves.rage.value=3;wolf.wolves.rage.series=3;wolf.wolves.rage.seriesRemaining=2;
  wolf.wolves.companion.xp=12;wolf.wolves.companion.level=2;
  const backWolf=guestView(g,'fox',guestProfile(wolf));
  assert.equal(backWolf.wolves.rage.lastHit,g.t);
  assert.equal(backWolf.wolves.rage.series,3);
  assert.equal(backWolf.wolves.companion.level,2);assert.equal(backWolf.wolves.companion.xp,12);
});

test('#617 · a shared chest never teaches its contents or grants the other player beacon XP on reload',()=>{
  const g=host();
  g.coopId='f'.repeat(32);
  const chest={id:1,x:264,y:208,slots:Array(40).fill(null)};
  g.chests.push(chest);
  const p=guest(g,'rabbit');
  addStock(p,'stone',4);
  assert.ok(p.knownRecipes.has('R003'));
  assert.equal(deposit(p,chest,'stone'),4);
  g.lit=true;p.knowsSpark=true;award(p,'beacon');
  const data=JSON.parse(JSON.stringify({...snapshot(g),coopId:g.coopId}));
  const loaded=createGame(data),back=guestView(loaded,'cat',guestProfile(p));
  assert.equal(loaded.progression.xp,0);
  assert.equal(loaded.knownRecipes.has('R003'),false);
  assert.equal(loaded.knowsSpark,false);
  assert.equal(back.h.species,'rabbit');assert.equal(back.progression.xp,100);
  assert.equal(back.knowsSpark,true);assert.equal(back.knownRecipes.has('R003'),true);
  const other=guestView(loaded,'wolf');
  assert.equal(other.knownRecipes.has('R003'),false);
  assert.equal(take(other,loaded.chests[0],0),4);
  assert.equal(other.knownRecipes.has('R003'),true);
  assert.equal(loaded.knownRecipes.has('R003'),false);
});

test('#617 · displayed host tools do not collide with starters, lost tools are never reissued',()=>{
  const g=host(),rack={item:'rack',x:208,y:192};
  g.decor.push(rack);
  assert.equal(putDisplay(g,rack,g.pack.cells.findIndex(c=>c?.item==='sword')),true);
  const p=guest(g,'cat');
  const tools=['sword','pickaxe','axe','seeds','apple'];
  assert.deepEqual(p.pack.quick.slice(0,5).map(ref=>p.pack.cells[ref.slot].item),tools);
  assert.notEqual(p.pack.cells[p.pack.quick[0].slot].instanceId,rack.display.instanceId);
  assert.equal(removeStock(p,'apple',2),2);
  assert.equal(addStock(p,'apple',1),1);
  assert.equal(p.pack.cells[p.pack.quick[4].slot].item,'apple');
  const otherRack={item:'rack',x:176,y:192};
  g.decor.push(otherRack);assert.ok(putDisplay(p,otherRack,p.pack.quick[1].slot));
  const restored=guestView(g,'fox',guestProfile(p));
  assert.equal(restored.pack.cells.some(c=>c?.item==='pickaxe'),false);
  assert.ok(otherRack.display.instanceId.startsWith('coop:'));
  assert.equal(stockCount(restored,'apple'),1);
});

test('#617 · a blocked standing position is repaired without discarding the saved hero or inventory',()=>{
  const g=host(),p=guest(g,'raccoon');
  p.h.x=328;p.h.y=208;p.h.hp=71;
  addStock(p,'wood',6,'jungle');
  const data=guestProfile(p);
  assert.ok(place(g.grid,320,192,'stone','front',g.map.baseAt).ok);
  assert.ok(blocked(g,data.x,data.y));
  const back=guestView(g,'fox',data);
  assert.equal(blocked(g,back.h.x,back.h.y),false);
  assert.equal(back.h.species,'raccoon');assert.equal(back.h.hp,71);
  assert.equal(stockCount(back,'wood'),6);
  assert.equal(back.pack.cells.find(c=>c?.item==='wood').species,'jungle');
  assert.equal(data.x,328);assert.equal(data.y,208);
  assert.equal(g.h.x,256);assert.equal(g.h.y,208);
});

test('#617 · optional ability state is private in both directions and inherited previews stay isolated',()=>{
  const g=host(),p=guest(g,'rabbit'),other=guest(g,'cat');
  for(const field of ['rabbitHeard','rabbitLanding','rabbitPreview','rabbitEffect','catCopies',
    'catStep','lastBubbleAt','defeatRevision','scarfGift','courier','fishingMode','bucket']) {
    g[field]='host';
    assert.equal(p[field],undefined,field);
    assert.equal(field in p,false,field);
    assert.equal(Object.keys(p).includes(field),false,field);
    p[field]='guest';
    assert.equal(other[field],undefined);assert.equal(g[field],'host');
    delete p[field];assert.equal(g[field],'host');
  }
  const hero=p.h,grid=g.grid;
  const preview=Object.assign(Object.create(p),{h:{x:300},grid:{chunks:{}}});
  assert.notEqual(preview.h,p.h);assert.notEqual(preview.grid,g.grid);
  assert.equal(p.h,hero);assert.equal(g.grid,grid);
});

test('#617 · upgraded gear and active bonuses retain capacity and spent pools after multiple saves',()=>{
  const g=host(),p=guest(g,'cat');
  const blade={item:'yesterdayLight',instanceId:'ancient:yesterdayLight',count:1,rarity:6,
    enhancements:{upgrade:6,sockets:3,enchantments:4}};
  p.pack.cells[p.pack.cells.indexOf(null)]=blade;
  p.gear.mainHand=blade.item;p.equippedAncientId=blade.instanceId;
  addStock(p,'heartRing',1);p.gear.ring1='heartRing';syncInventory(p);
  startEffect(p.h,'soup');startEffect(p.h,'windPotion');
  Object.assign(p.h,{hp:118,stamina:7,mana:8,staminaRecovery:.15,manaRecovery:1.5});
  const back=guestView(g,'fox',guestProfile(guestView(g,'fox',guestProfile(p))));
  assert.equal(back.equippedAncientId,blade.instanceId);
  assert.deepEqual(back.h.gearEnhancements,{hp:6,stamina:3,mana:4});
  assert.equal(back.h.hp,118);assert.equal(back.h.stamina,7);assert.equal(back.h.mana,8);
  assert.equal(back.h.staminaRecovery,.15);assert.equal(back.h.manaRecovery,1.5);
  assert.equal(back.h.soupTime,p.h.soupTime);assert.deepEqual(back.h.potion,p.h.potion);
  assert.equal(g.h.hp,100);assert.equal(g.h.potion,undefined);
});

test('#617 · network profiles reject unknown species and duplicate IDs while keeping their own items',()=>{
  const g=host(),id='a'.repeat(32),id2='b'.repeat(32);
  const p=guestView(g,'cat',null,id);g.guests.add(p);
  const data=guestProfile(p);
  assert.equal(JSON.stringify(data).includes(id),false);
  for(const patch of [{species:'bad'},{species:['cat']},{inventory:undefined},{progression:undefined},{x:NaN}])
    assert.throws(()=>guestView(g,'fox',{...data,...patch},id2),TypeError);
  assert.throws(()=>guestView(g,'fox',data,id2),TypeError);
  g.coopProfiles[id]=data;g.guests.delete(p);
  assert.throws(()=>guestView(g,'fox',data,id2),TypeError);
  assert.equal(guestView(g,'fox',data,id).h.species,'cat');
  const second=guestView(g,'wolf',null,id2);
  assert.notEqual(second.pack.cells[1].instanceId,data.inventory.cells[1].instanceId);
});

test('#617 · a guest projectile awards combat practice, loot and XP to its shooter',()=>{
  for(const kind of ['arrow','poisonArrow']) {
    const g=createGame(null,'wolf');
    g.guests=new Set();g.h.x=320;g.h.y=208;
    const p=guest(g),m=g.slimes[2];
    Object.assign(m,{x:380,y:208,hp:kind==='arrow'?1:11});
    g.slimes=[m];
    addStock(p,'bow',1);addStock(p,kind,2);
    tick(p,STEP,{cast:{kind,x:m.x,y:m.y-12}});
    assert.equal(g.sparks.length,1);
    assert.equal(snapshot(g).surfaceArrows,undefined);
    for(let i=0;i<175;i++)tick(g,STEP);
    assert.equal(m.hp,0);assert.equal(p.professions.combat.xp,1);
    assert.equal(p.wisps,1);assert.equal(p.progression.xp,15);
    assert.equal(g.professions.combat.xp,0);assert.equal(g.progression.xp,0);
    assert.equal(stockCount(p,kind),1);assert.equal(stockCount(p,'spark'),1);
  }
});

function raccoons() {
  const g=createGame(null,'raccoon');
  g.guests=new Set();
  for(const id of [1,2,3])g.chests.push({id,x:200+id*16,y:208,slots:Array(40).fill(null)});
  return {g,p:guest(g,'raccoon'),other:guest(g,'raccoon')};
}
const bind=(g,id)=>editPack(g,{chestOpen:true,chestId:id},'assignChest',false);

test('#617 · three raccoons bind chests independently and share only the physical contents',()=>{
  const {g,p,other}=raccoons();
  assert.ok(bind(g,1));assert.equal(personalChest(p),undefined);
  assert.ok(bind(p,2));assert.equal(personalChest(other),undefined);
  assert.ok(bind(other,1));assert.ok(bind(other,3));
  assert.deepEqual([g,p,other].map(q=>personalChest(q).id),[1,2,3]);
  assert.equal(isPersonalChest(p,g.chests[0]),false);
  assert.equal(isPersonalChest(g,g.chests[1]),false);
  addStock(p,'dirt',7);assert.equal(deposit(p,personalChest(p),'dirt'),7);
  const data=guestProfile(p),loaded=createGame(snapshot(g));
  assert.deepEqual(data.raccoon.chests,[2]);
  assert.equal(data.chests,undefined);
  const a=guestView(loaded,'fox',data),b=guestView(loaded,'fox',guestProfile(other));
  assert.deepEqual([loaded,a,b].map(q=>personalChest(q).id),[1,2,3]);
  assert.equal(personalChest(a),loaded.chests[1]);
  assert.equal(take(a,personalChest(a),0),7);
  assert.equal(take(loaded,loaded.chests[1],0),0);
});

test('#617 · a two-chest raccoon keeps the selected destination and delivery through a restart',()=>{
  const {g,p}=raccoons();
  award(p,'beacon');
  for(const id of Object.keys(names)){award(p,'biome',id);award(p,'mini',id);}
  for(const id of Object.keys(bossNames))award(p,'boss',id);
  for(let i=126;i<=137;i++)award(p,'room',i);
  assert.ok(choose(p,20,'b'));assert.ok(choose(p,30,'b'));
  assert.ok(bind(g,1));assert.ok(bind(p,2));assert.ok(bind(p,3));
  const app={chestOpen:true,remoteChest:true,chestId:3};
  assert.equal(editPack(p,app,'personal:1',false),false);
  assert.ok(editPack(p,app,'personal:2',false));
  addStock(p,'dirt',3);assert.ok(ultimate(p));tickRaccoon(p,1);
  const saved=guestProfile(p),loaded=createGame(snapshot(g));
  const back=guestView(loaded,'fox',saved);
  assert.deepEqual(back.personalChestIds,[2,3]);
  assert.equal(personalChest(back).id,2);assert.equal(personalChest(loaded).id,1);
  assert.deepEqual(back.courier,{id:2,left:9});
  tickRaccoon(back,1);
  assert.equal(back.dirt,0);
  assert.deepEqual(loaded.chests.map(c=>c.slots[0]?.count??0),[0,3,0]);
  const lost=guestView(loaded,'fox',{...saved,raccoon:{...saved.raccoon,chests:[3,99]}});
  assert.equal(personalChest(lost).id,3);assert.equal(lost.courier,undefined);
});

test('#617 · beds remain personal across defeat, restart and removal by another player',()=>{
  const g=host(),p=guest(g,'cat');
  const beds=[240,272].map(x=>({item:'bed',x,y:192}));
  g.decor.push(...beds);
  assert.ok(useFurnishing(g,beds[0]));assert.equal(p.bed,null);
  assert.ok(useFurnishing(p,beds[1]));
  assert.equal(g.bed,beds[0]);assert.equal(p.bed,beds[1]);
  assert.equal(guestView(g,'wolf').bed,null);
  const data=guestProfile(p);
  assert.deepEqual(data.bed,{x:272,y:192});
  const loaded=createGame(snapshot(g)),back=guestView(loaded,'fox',data);
  assert.equal(back.bed,loaded.decor[1]);assert.equal(loaded.bed,loaded.decor[0]);
  back.h.hp=0;back.respawn=STEP;
  assert.equal(guestProfile(back).x,288);
  tick(back,STEP);assert.equal(back.h.x,288);
  loaded.guests=new Set([back]);loaded.coopProfiles={offline:guestProfile(back)};
  assert.ok(editDecor(loaded,{x:272,y:192}));
  assert.equal(back.bed,null);assert.equal(loaded.coopProfiles.offline.bed,undefined);
  assert.equal(guestView(loaded,'fox',data).bed,null);
  assert.ok(editDecor(back,{x:240,y:192}));assert.equal(loaded.bed,null);
  assert.ok(createGame(snapshot(loaded)).used);
});

test('#617 · journey time advances for each playing hero only and survives reconnect',()=>{
  const g=host(),p=guest(g,'wolf'),other=guest(g,'rabbit');
  assert.notEqual(p.journey,g.journey);
  p.journey.activity='peace';
  tick(g,STEP);tick(p,STEP);tick(p,STEP);
  assert.equal(g.journey.unknown,1);assert.equal(g.journey.peace,0);
  assert.equal(other.journey.unknown,0);assert.equal(other.journey.peace,0);
  const back=guestView(g,'fox',guestProfile(p));
  assert.equal(back.journey.peace,2);assert.equal(back.journey.unknown,0);
  tick(back,STEP);assert.equal(back.journey.peace,3);
  assert.equal(guestView(createGame(),'fox').journey,undefined);
});
