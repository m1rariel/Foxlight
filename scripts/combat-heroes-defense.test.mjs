import test from 'node:test';
import assert from 'node:assert/strict';
import { characters } from '../game/characters.js';
import { createGame, tick, snapshot, STEP } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { addStock } from '../game/inventory.js';
import { editPack } from '../game/pack-controls.js';
import { staminaLimit } from '../game/vitals.js';
import { blocked } from '../game/terrain.js';
import { session } from '../game/session.js';

function advance(g, seconds, input={}) {
  for(let i=0;i<Math.round(seconds/STEP);i++)tick(g,STEP,input);
}
function equipRing(g) {
  assert.equal(addStock(g,'trailRing',1),1);
  const app={};
  editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item==='trailRing'));
  assert.equal(editPack(g,app,'wear:ring1'),true);
  assert.equal(g.gear.ring1,'trailRing');
  assert.equal(staminaLimit(g.h),10);
  assert.equal(g.h.stamina,5,'Equipping expands the pool without refilling it');
}
function scene(species,ring) {
  const g=createGame(undefined,species);
  g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
  Object.assign(g.h,{x:1000,y:208,grounded:true,face:1});
  g.slimes=[];
  if(ring){equipRing(g);advance(g,4);}
  assert.equal(g.h.stamina,ring?10:5);
  return g;
}
function strike(g,side=1) {
  // Commit the existing slime's jumping attack at contact range. No defense
  // helper is called: the ordinary simulation resolves attack plus contact.
  const m=creature('slime',g.h.x+side*8,208,'valley');
  m.phase=.9;g.slimes=[m];
  return m;
}
function savedReserves(g,ring) {
  const saved=snapshot(g),loaded=createGame(JSON.parse(JSON.stringify(saved)));
  assert.equal(loaded.h.species,g.h.species);
  assert.equal(loaded.h.hp,g.h.hp);
  assert.equal(loaded.h.stamina,g.h.stamina);
  assert.equal(loaded.h.staminaRecovery,g.h.staminaRecovery);
  assert.equal(staminaLimit(loaded.h),ring?10:5);
  assert.equal(loaded.gear.ring1,ring?'trailRing':undefined);
}

for(const {id:species} of characters)for(const ring of [false,true]) {
  const label=species+' / '+(ring?'trail ring, 10 stamina':'base, 5 stamina');
  test(label+': open hit, held block, released/repressed parry and direction change use real combat input',()=>{
    const cap=ring?10:5;
    const open=scene(species,ring);strike(open);tick(open,STEP,{});
    assert.equal(open.h.hp,88);assert.equal(open.h.stamina,cap);

    const block=scene(species,ring);
    advance(block,.2,{guard:true});strike(block);tick(block,STEP,{guard:true});
    assert.equal(block.h.hp,96,'Holding beyond the parry window blocks 70% of the same attack');
    assert.equal(block.h.stamina,cap-2);
    savedReserves(block,ring);

    const parry=scene(species,ring);
    advance(parry,.2,{guard:true});tick(parry,STEP,{});
    strike(parry);tick(parry,STEP,{guard:true});
    assert.equal(parry.h.hp,100,'Release and a new press rearm the parry');
    assert.equal(parry.h.stamina,cap-2);
    assert.ok(parry.sounds.includes('parry'));
    savedReserves(parry,ring);

    const turn=scene(species,ring);
    advance(turn,.2,{guard:true});strike(turn,-1);
    tick(turn,STEP,{guard:true,left:true});
    assert.equal(turn.h.hp,96,'Changing direction brings the left-hand attack in front of the guard');
    assert.equal(turn.h.stamina,cap-2);
  });

  test(label+': dashes spend the pool down to one; exhausted guard drains the last point without reducing damage',()=>{
    const cap=ring?10:5,g=scene(species,ring);
    for(let i=0;i<cap-1;i++) {
      const x=g.h.x;
      for(let frame=0;frame<22;frame++)tick(g,STEP,frame===0?{dash:true}:{});
      assert.ok(Math.abs(g.h.x-x-64)<1e-7);
      assert.equal(blocked(g,g.h.x,g.h.y),false,'Dash ends in a free standing position');
      assert.equal(g.h.stamina,cap-i-1);
      tick(g,STEP,{});
    }
    assert.equal(g.h.stamina,1);
    savedReserves(g,ring);
    strike(g);tick(g,STEP,{guard:true});
    assert.equal(g.h.hp,88);assert.equal(g.h.stamina,0);
    savedReserves(g,ring);
    const exhausted=createGame(JSON.parse(JSON.stringify(snapshot(g))));
    exhausted.slimes=[];
    assert.equal(exhausted.h.knock,0,'Reload removes transient knockback from the preceding hit');
    const x=exhausted.h.x;
    for(let frame=0;frame<22;frame++)tick(exhausted,STEP,frame===0?{dash:true}:{});
    assert.equal(exhausted.h.x,x,'Zero stamina refuses a dash after loading');
    assert.equal(exhausted.h.stamina,0);
  });

  test(label+': holding guard pauses regeneration and release resumes the delayed recovery',()=>{
    const g=scene(species,ring),cap=ring?10:5;
    advance(g,.2,{guard:true});strike(g);tick(g,STEP,{guard:true});
    g.slimes=[];
    advance(g,2,{guard:true});assert.equal(g.h.stamina,cap-2);
    advance(g,1.4,{});assert.equal(g.h.stamina,cap-2);
    advance(g,.2,{});assert.equal(g.h.stamina,cap-1);
    savedReserves(g,ring);
  });
}

function keyboardSave(species,ring) {
  const g=createGame(undefined,species);
  for(const m of g.slimes)m.respawn=24;
  Object.assign(g.h,{x:1160,y:g.map.ground(1160),grounded:true,face:1});
  if(ring){equipRing(g);advance(g,4);}
  const key='foxlight.valley.v1';
  const files=new Map([[key,JSON.stringify(snapshot(g))],['foxlight.active',key]]);
  function load() {
    const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},
      sound:{enable(){},play(){}}});
    let now=1;
    play.frame(now,512,288);
    return {
      play,
      step(n){for(let i=0;i<n;i++)play.frame(now+=80,512,288);},
      read(){play.save();return JSON.parse(files.get(key));},
    };
  }
  return load;
}

for(const {id:species} of characters)test(species+': session C/Shift press, hold, release and reload preserve the spent base and ring pools',()=>{
  for(const ring of [false,true]) {
    const cap=ring?10:5,load=keyboardSave(species,ring),first=load();
    assert.equal(first.play.status().species,species);
    const start=first.read().x;
    first.play.keyDown('KeyC');first.step(3);first.play.release('KeyC');
    assert.ok(Math.abs(first.read().x-start-64)<1e-7);
    assert.equal(first.read().stamina,cap-1);
    first.play.keyDown('ShiftLeft');first.step(25);
    assert.equal(first.read().stamina,cap-1,'Held Shift pauses recovery through the keyboard layer');
    first.play.release('ShiftLeft');
    const resumed=load();
    assert.equal(resumed.read().stamina,cap-1);
    assert.equal(resumed.read().hp,100);
    resumed.step(20);
    assert.equal(resumed.read().stamina,cap,'Loading releases held inputs; regeneration resumes');
  }
});
