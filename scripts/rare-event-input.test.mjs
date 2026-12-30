import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { session } from '../game/session.js';
import { addStock, stockCount } from '../game/inventory.js';
import { dailyRareEvent, rareEventAt } from '../game/rare-event.js';
import { BEACON, ground } from '../game/valley.js';
import { clockAtMinute } from '../game/calendar.js';
import { characters } from '../game/characters.js';
import { hollowStar } from '../game/ancient-items.js';

const spec={seed:42,size:'small',generatorVersion:7};

function prepare(day,clockOffset,values={}) {
  const event=dailyRareEvent(spec.seed,day);
  const g=createGame(undefined,'cat',spec);
  g.encounters.initial=0;
  return { ...snapshot(g),clock:event.begins+clockOffset,...values };
}

function playSave(save) {
  const key=save.version===1?'foxlight.valley.v1':'foxlight.world.v2';
  const data=new Map([[key,JSON.stringify(save)]]);
  const play=session({
    storage:{probe(){},getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)},
    sound:{enable(){},play(){}},
  });
  let time=1;
  play.frame(time,512,288);
  play.point(375,85);
  function advance(frames) {
    for(let i=0;i<frames;i++)play.frame(time+=70,512,288);
  }
  function press(code,frames=1) {
    play.keyDown(code);
    advance(frames);
    play.release(code);
  }
  function saved() {
    play.save();
    return JSON.parse(data.get(key));
  }
  function click(x,y,id) {
    assert.equal(play.point(x,y)?.id,id);
    play.pointerDown('mouse',x,y,false,false);
    play.release('mouse',x,y);
    advance(1);
  }
  return {advance,press,saved,click,status:play.status};
}

const atHour=(day,hour)=>clockAtMinute(day*1440+hour*60);
function beaconSave({clock=atHour(1,12),species='cat',coins=40,magic=90,
                     lit=true,knowsSpark=true,fire=true,lens=false,bossWins=[],generatorVersion=9,seed=spec.seed}={}) {
  const g=createGame(undefined,species,generatorVersion===null?undefined:{...spec,seed,generatorVersion});
  Object.assign(g,{clock,coins,lit,knowsSpark});
  Object.assign(g.h,{x:BEACON,y:ground(BEACON)});
  g.professions.magic.xp=magic;
  if(g.encounters)g.encounters.initial=0;
  for(const boss of bossWins)g.bossWins.add(boss);
  if(fire)g.knownRecipes.add('R157');
  if(lens)addStock(g,'lens',1);
  return snapshot(g);
}

function openEvents(p) {
  p.press('KeyE',10);
  assert.equal(p.status().mode,'beacon');
  p.press('Digit2');
}

function summon(p,digit,id) {
  p.press('Digit'+digit);
  assert.equal(p.saved().rareCall,undefined);
  p.press('Enter');
  const save=p.saved();
  assert.equal(p.status().mode,'play');
  assert.equal(save.rareCall.id,id);
  return save;
}

test('a night walk collects a falling shard through the actual session and preserves it in the backpack',()=>{
  const p=playSave(prepare(74,-.05));
  p.advance(13);
  const landed=p.saved();
  assert.equal(landed.rareShower.shards.length,3);
  assert.ok(landed.clock>=landed.rareShower.landedAt);

  const resumed=playSave(landed);
  resumed.press('ArrowRight',6);
  const claimed=resumed.saved(), restored=createGame(claimed);
  assert.equal(claimed.rareShower.shards.length,2);
  assert.equal(stockCount(restored,'starShard'),1);
  assert.ok(!claimed.rareShower.shards.some(p=>p.x===312));

  const dawn=dailyRareEvent(spec.seed,74).ends;
  const after=playSave({...claimed,clock:dawn-.02});
  after.press('ArrowLeft',1);
  assert.equal(after.saved().rareShower,undefined);
  assert.equal(stockCount(createGame(after.saved()),'starShard'),1);
});

test('a full backpack does not consume a fallen shard',()=>{
  const save=prepare(74,.1);
  const {cells,quick}=createGame(save).pack;
  save.inventory={version:3,capacity:cells.length,quick,cells:cells.map(c=>c??{item:'stone',count:1})};
  const p=playSave(save);
  p.advance(13);
  p.press('ArrowRight',6);
  const full=p.saved();
  assert.equal(full.rareShower.shards.length,3);
  assert.equal(stockCount(createGame(full),'starShard'),0);
  const resumed=playSave({...full,inventory:{...full.inventory,cells:full.inventory.cells.map((c,i)=>i===29?null:c)}});
  resumed.advance(2);
  assert.equal(resumed.saved().rareShower.shards.length,2);
});

test('after K, recovery is twice as fast under aurora and never banks time in pause',()=>{
  const event=dailyRareEvent(spec.seed,17);
  const start=prepare(17,1,{lit:true,knowsSpark:true,mana:1});
  const night=playSave(start), after=playSave({...start,clock:event.ends+1});
  for(const p of [night,after]) {
    p.press('KeyK');
    assert.equal(p.saved().mana,0);
    p.advance(16);
    p.press('Escape');
    const paused=p.saved().clock;
    p.advance(12);
    assert.equal(p.saved().clock,paused);
    p.press('Escape');
    p.advance(22);
  }
  assert.equal(night.saved().mana,1);
  assert.equal(after.saved().mana,0);
});

test('the revealed ruin cache still uses E with the scribe note and can be collected only once',()=>{
  const save=prepare(2,1);
  const {desk,tiles}=createGame(save).scribe;
  const tile=tiles[2];
  const unaware=playSave({...save,...tile});
  unaware.press('KeyE',9);
  assert.equal(stockCount(createGame(unaware.saved()),'lens'),0);

  const reading=playSave({...save,...desk});
  reading.press('KeyE',9);
  assert.equal(reading.saved().scribe.read,true);
  const opening=playSave({...reading.saved(),...tile});
  opening.press('KeyE',9);
  assert.equal(opening.saved().scribe.opened,true);
  assert.equal(stockCount(createGame(opening.saved()),'lens'),1);
  const again=playSave(opening.saved());
  again.press('KeyE',9);
  assert.equal(stockCount(createGame(again.saved()),'lens'),1);
});

test('all five heroes can pay only once and summon the five events through E and confirmation',()=>{
  for(const [i,[hour,digit,id]] of [[12,1,'eclipse'],[12,2,'magicFog'],[22,1,'shower'],
                                    [22,2,'aurora'],[22,3,'bloodMoon']].entries()) {
    const p=playSave(beaconSave({clock:atHour(1,hour),species:characters[i].id}));
    openEvents(p);
    const save=summon(p,digit,id);
    assert.equal(save.coins,20);
    assert.equal(save.rareCall.day,1);
    assert.equal(save.rareCall.ends,hour===12?atHour(1,20):atHour(2,6));
    assert.ok(save.rareCall.begins<=save.clock);
    assert.equal(rareEventAt(createGame(save)).id,id);
    p.press('Enter');
    assert.equal(p.saved().coins,20);
  }
});

test('a paid night call survives save and reload across midnight and leaves the next day free at dawn',()=>{
  const first=playSave(beaconSave({clock:atHour(16,22)}));
  openEvents(first);
  const save=summon(first,3,'bloodMoon');
  assert.equal(dailyRareEvent(42,17).id,'aurora');
  const midnight=playSave({...save,clock:atHour(17,0)-.02});
  midnight.advance(2);
  const crossed=midnight.saved();
  assert.ok(crossed.clock>atHour(17,0));
  assert.equal(rareEventAt(createGame(crossed)).id,'bloodMoon');
  assert.deepEqual(crossed.rareCall,save.rareCall);
  const dawn=playSave({...crossed,clock:atHour(17,6)-.02});
  dawn.advance(2);
  assert.equal(rareEventAt(createGame(dawn.saved())),null);
  openEvents(dawn);
  dawn.press('Digit1');
  dawn.press('Enter');
  assert.equal(dawn.saved().rareCall.id,'eclipse');
  assert.equal(createGame(dawn.saved()).coins,0);
});

test('a call before dawn replaces the future natural start and reserves that date until midnight',()=>{
  assert.equal(dailyRareEvent(42,2).id,'magicFog');
  const p=playSave(beaconSave({clock:atHour(2,4)}));
  openEvents(p);
  const paid=summon(p,2,'aurora');
  const after=playSave({...paid,clock:atHour(2,6)});
  assert.equal(rareEventAt(createGame(after.saved())),null);
  openEvents(after);
  after.press('Digit1');
  after.press('Enter');
  assert.equal(after.status().mode,'beacon');
  assert.deepEqual(after.saved().rareCall,paid.rareCall);
  assert.equal(after.saved().coins,20);
  const tomorrow=playSave({...paid,clock:atHour(3,0)});
  assert.equal(tomorrow.saved().rareCall,undefined);
  openEvents(tomorrow);
  summon(tomorrow,3,'bloodMoon');
});

test('reserved dates, error states and cancellation spend no coins through the beacon menu',()=>{
  const called=playSave(beaconSave());
  openEvents(called);
  const paid=summon(called,1,'eclipse');
  for(const save of [
    {...paid,clock:atHour(1,20)+1},
    beaconSave({clock:atHour(2,21)}),
    beaconSave({coins:19}),
    beaconSave({magic:89}),
  ]) {
    const p=playSave(save);
    openEvents(p);
    p.press('Digit1');
    p.press('Enter');
    assert.equal(p.status().mode,'beacon');
    assert.equal(p.saved().coins,save.coins);
    assert.deepEqual(p.saved().rareCall,save.rareCall);
    p.press('Escape');
    p.click(256,249,'beacon:exit');
    assert.equal(p.status().mode,'play');
  }
  const p=playSave(beaconSave());
  openEvents(p);
  p.press('Digit2');
  p.click(190,249,'beacon:back');
  p.press('Escape');
  assert.equal(p.status().mode,'play');
  assert.equal(p.saved().coins,40);
  assert.equal(p.saved().rareCall,undefined);
});

test('E preserves Spark, lens and fire actions before the beacon and its ready reward',()=>{
  const p=playSave(beaconSave({knowsSpark:false,fire:false,lens:true}));
  p.press('KeyE',12);
  assert.equal(p.status().mode,'play');
  assert.equal(p.saved().knowsSpark,true);
  p.press('KeyE',12);
  assert.ok(p.saved().knownRecipes.includes('R120'));
  p.press('KeyE',12);
  assert.ok(p.saved().knownRecipes.includes('R157'));
  openEvents(p);
  p.press('Escape');
  p.click(256,111,'beacon:rewards');
  p.click(256,121,'reward:select:'+hollowStar);
  p.click(256,204,'reward:take');
  assert.ok(p.saved().ancientRewards.includes(hollowStar));
  assert.equal(p.saved().coins,40);
  p.press('Escape');
  p.click(256,137,'beacon:events');
  summon(p,2,'magicFog');
});

test('first E completes #158, and a loaded finale still gives access to a paid event',()=>{
  const p=playSave(beaconSave({bossWins:['valley','mushroom','sky']}));
  p.press('KeyE',12);
  assert.equal(p.status().mode,'play');
  assert.equal(p.saved().finale.completed,true);
  assert.equal(p.saved().coins,40);
  const after=playSave(p.saved());
  openEvents(after);
  const save=summon(after,2,'magicFog');
  assert.equal(save.finale.completed,true);
  assert.equal(save.coins,20);
  assert.equal(rareEventAt(createGame(save)).id,'magicFog');
});

test('a nearby campfire keeps its E prompt even when the hero is closer to the beacon',()=>{
  const save=beaconSave();
  save.decor=[{item:'campfire',x:832,y:ground(840)-16}];
  save.mana=0;
  assert.equal(createGame(save).decor.length,1);
  const p=playSave(save);
  p.press('KeyE',12);
  assert.equal(p.status().mode,'play');
  assert.ok(p.saved().mana>0);
  assert.equal(p.saved().rareCall,undefined);
});

test('two campfires covering the beacon preserve both tabs at its center and rest at each fire',()=>{
  const save=beaconSave({seed:147,clock:0});
  save.decor=[{item:'campfire',x:800,y:144},{item:'campfire',x:832,y:144}];
  save.mana=0;
  assert.deepEqual(createGame(save).decor,save.decor);
  const atBeacon=playSave(save);
  atBeacon.press('KeyE',12);
  assert.equal(atBeacon.status().mode,'beacon');
  assert.equal(atBeacon.saved().mana,0);
  atBeacon.click(256,111,'beacon:rewards');
  atBeacon.click(256,121,'reward:select:'+hollowStar);
  atBeacon.press('Escape');
  atBeacon.click(256,137,'beacon:events');
  const event=summon(atBeacon,1,'eclipse');
  assert.equal(event.coins,20);
  assert.equal(rareEventAt(createGame(event))?.id,'eclipse');

  for(const fire of save.decor) {
    const atFire=playSave({...save,x:fire.x+8,y:fire.y+16});
    atFire.press('KeyE',12);
    assert.equal(atFire.status().mode,'play');
    assert.equal(atFire.saved().mana,5);
    assert.equal(atFire.saved().coins,40);
  }
});

test('the legacy valley and generators v1–6 pay from the wallet and reload the call without crystals',()=>{
  for(const generatorVersion of [null,1,2,3,4,5,6]) {
    const p=playSave(beaconSave({clock:atHour(3,12),generatorVersion,coins:23}));
    openEvents(p);
    const save=summon(p,2,'magicFog');
    assert.equal(save.coins,3,generatorVersion);
    const restored=createGame(save);
    assert.equal(stockCount(restored,'crystal'),0,generatorVersion);
    assert.equal(restored.mapSpec?.generatorVersion??null,generatorVersion);
    assert.equal(rareEventAt(restored)?.id,'magicFog');
  }
});
