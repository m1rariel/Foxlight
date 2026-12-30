import test from 'node:test';
import assert from 'node:assert/strict';
import { characters } from '../game/characters.js';
import { createGame, tick, STEP } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { presets } from '../game/difficulty.js';
import { selectSlot } from '../game/pack-controls.js';
import { hop } from '../game/slime-motion.js';

function encounter(species) {
  // Expert is an existing approved preset: its 45-HP slime survives the entire
  // three-hit sword series (10 + 11 + 15). Standard's 30-HP slime cannot answer it.
  const g=createGame(undefined,species,undefined,presets[2]);
  // Ordinary solid terrain behind the enemy keeps sword knockback in reach.
  // It neither immobilizes the slime nor prevents its real jumping reply.
  g.map={...g.map,ground:()=>208,baseAt:(x,y)=>y>=208 || x===1056?'stone':null};
  Object.assign(g.h,{x:1000,y:208,face:1,grounded:true});
  assert.equal(selectSlot(g,{},0),true);
  const m=creature('slime',1040,208,'valley',g);
  g.slimes=[m];
  g.combatSeed=1; // A reproducible sequence without critical hits in this series.
  assert.equal(m.hp,45);assert.equal(m.maxHp,45);
  assert.equal(g.h.tool,0);assert.equal(g.h.hp,100);
  return {g,m};
}

function combination(g,m) {
  const hits=[];
  for(let frame=0;frame<400 && hits.length<3;frame++) {
    const hp=m.hp;
    tick(g,STEP,{slash:true});
    if(m.hp<hp)hits.push({damage:hp-m.hp,number:g.texts.at(-1)?.str,time:g.t});
  }
  assert.equal(hits.length,3,'All three successive sword contacts must actually deal damage');
  assert.deepEqual(hits.map(h=>h.damage),[10,11,15]);
  assert.deepEqual(hits.map(h=>h.number),['-10','-11','-15']);
  assert.ok(hits[0].time<hits[1].time && hits[1].time<hits[2].time);
  assert.equal(m.hp,9);assert.equal(m.respawn,0);
  assert.equal(g.slimes.length,1);assert.equal(g.slimes[0],m);
  assert.equal(g.h.hp,100);assert.equal(g.h.stamina,5);
  return hits;
}

for(const {id:species} of characters) {
  test(species+': the full sword combination is followed by a parry of the same slime’s next jumping attack',()=>{
    const {g,m}=encounter(species);
    combination(g,m);
    let attacks=0,wasAttacking=!!m.attacking,guard=false,airborne=false;
    for(let frame=0;frame<600 && !g.sounds.includes('parry');frame++) {
      // React to the approaching, visibly airborne body. The same enemy's
      // AI, warning, takeoff, collision and damage remain fully active.
      const gap=m.x-g.h.x;
      if(m.attacking && !m.didHit && gap>0 && gap<25)guard=true;
      tick(g,STEP,guard?{guard:true}:{});
      if(m.attacking && !wasAttacking)attacks++;
      if(m.attacking && m.y-hop(m)<208)airborne=true;
      wasAttacking=!!m.attacking;
    }
    assert.equal(attacks,1,'The first reply after the combination must be parried');
    assert.equal(airborne,true);
    assert.ok(g.sounds.includes('parry'));
    assert.equal(g.h.hp,100);assert.equal(g.h.stamina,3);
    assert.equal(m.hp,9);assert.equal(g.slimes[0],m);
    assert.ok(Math.abs(m.x-g.h.x)<=18,'Parry also resolves the coincident body contact');
    assert.equal(m.didHit,true);
    for(let frame=0;frame<12;frame++)tick(g,STEP,{guard:true});
    assert.equal(g.h.hp,100,'The intercepted jump cannot deliver delayed damage');
    assert.equal(g.h.stamina,3);
  });

  test(species+': pressing guard after that same post-combination attack never refunds its damage',()=>{
    const {g,m}=encounter(species);
    combination(g,m);
    let attacks=0,wasAttacking=!!m.attacking;
    for(let frame=0;frame<600 && g.h.hp===100;frame++) {
      tick(g,STEP,{});
      if(m.attacking && !wasAttacking)attacks++;
      wasAttacking=!!m.attacking;
    }
    assert.equal(attacks,1);
    assert.equal(g.h.hp,82,'The expert slime’s next jumping strike must really land for 18 HP');
    assert.equal(m.didHit,true);
    const hp=g.h.hp;
    tick(g,STEP,{guard:true});
    assert.equal(g.h.hp,hp,'Late input cannot undo the delivered strike');
    assert.equal(g.h.stamina,5);
    assert.equal(g.sounds.includes('parry'),false);
    assert.equal(m.hp,9);assert.equal(g.slimes[0],m);
  });
}
