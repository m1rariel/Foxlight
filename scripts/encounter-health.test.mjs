import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,snapshot} from '../game/world.js';
import {creature,health} from '../game/encounters.js';
import {enemyHealth,presets} from '../game/difficulty.js';
import {biomeMobStats} from '../game/biome-creatures.js';
import {mobStats} from '../game/mob-ai.js';
import {poiseLimit,vulnerable} from '../game/poise.js';
import {mimicPhase} from '../game/desert-mimic.js';

const fresh=rules=>createGame(undefined,'fox',{size:'small',generatorVersion:7,seed:42},rules);
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));

test('new health pools preserve strike classes, interruptions and the Mimic ratio',()=>{
  const weak1=['wasp','magpie','leech','dragonfly','bat'];
  const weak2=['slime','hedgehog','frog','heron','amanita','jelly','mole','puffball','cobra','vulture','owl'];
  const heavy=['boar','crab','snail','scarab','ibex','golem'];
  for(const id of ['slime',...Object.keys(mobStats)].filter(id=>!Object.hasOwn(biomeMobStats,id))) {
    const stats=mobStats[id];
    const expected=id==='mimic'?10:heavy.includes(id)?5:weak1.includes(id)?1:weak2.includes(id)?2:3;
    assert.equal(poiseLimit({id},stats),expected,id);
    assert.equal(vulnerable({id,warning:false},stats),expected<=2,id);
    assert.equal(stats?.damage??1,id==='mimic'?1.75:heavy.includes(id)?2:1,id);
  }
  assert.equal(health('scarab'),252);
  assert.equal(health('mimic'),3*health('scarab'));
});

for(const rules of presets)test('mixed encounters preserve both HP scales across two saves, mode '+rules.mode,()=>{
  const g=fresh(rules);
  g.lit=true;
  g.slimes=[1616,1624,1632,1640].map(x=>creature('boar',x,176,'valley',g));
  const save=snapshot(g),live=save.encounters.live;
  const old=enemyHealth(g,5),current=enemyHealth(g,7);
  for(const i of [0,2])delete live[i].hpScale;
  for(const i of [1,3])live[i].hpScale=2;
  const full=enemyHealth(g,70),awake=Math.ceil(full*1.25);
  const wound=n=>Math.ceil((n-1)*awake/Math.ceil(n*1.25));
  live[0].hp=old;live[0].modifiers=['giant'];
  live[1].hp=old;live[1].modifiers=['giant'];
  live[2].hp=old-1;live[2].awakened=true;
  live[3].hp=current-1;live[3].awakened=true;
  let loaded=createGame(save);
  for(let i=0;i<3;i++){
    assert.deepEqual(loaded.slimes.map(m=>[m.hp,m.maxHp]),[
      [full,full*2],[Math.ceil(old*full/current),full*2],[wound(old),awake],[wound(current),awake]
    ]);
    loaded=reload(loaded);
  }
});

test('a sleeping legacy Mimic stays asleep and a wounded new Mimic keeps its phase',()=>{
  const g=fresh();
  g.slimes=[creature('mimic',8568,192,'desert',g)];
  const s=snapshot(g),entry=s.encounters.live[0];
  entry.hpScale=2;entry.hp=15;
  const wounded=reload(createGame(s)).slimes[0];
  assert.equal(wounded.maxHp,756);
  assert.equal(wounded.awake,true);
  assert.equal(mimicPhase(wounded),2);
  delete entry.hpScale;
  const sleeping=reload(createGame(s)).slimes[0];
  assert.equal(sleeping.maxHp,756);
  assert.equal(sleeping.awake,false);
  assert.equal(mimicPhase(sleeping),1);
});
