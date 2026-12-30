import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP } from '../game/world.js';
import { creature, health, tickEncounters } from '../game/encounters.js';
import { mobStats } from '../game/mob-ai.js';
import { mimicPhase, drawMimic } from '../game/desert-mimic.js';
import { summonMini, damageMini } from '../game/mini-sites.js';
import { bossNames } from '../game/gates.js';
import { tickArena, restoreFight, altar, bossX } from '../game/boss-fight.js';
import { drawArena } from '../game/boss-arena.js';
import { Screen, c } from '../game/art.js';

const spec={seed:42,size:'small',generatorVersion:9};
const fresh=()=>createGame(undefined,'fox',spec,{hp:150,damage:150});
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function arena(g,id) {
  const portal=g.gates.find(p=>p.biome===id);
  const s=g.expedition={portal,x:altar,y:0,vy:0,grounded:true};
  tickArena(g,s,{press:true,use:true},STEP);
  assert.ok(s.boss);
  return s;
}

test('every creature starts at scaled max HP; standard creature calls keep their original health',()=>{
  const g=fresh();
  for(const id of ['slime',...Object.keys(mobStats)]) {
    const m=creature(id,576,208,'valley',g);
    assert.equal(m.hp,Math.round(health(id)*1.5),id);
    assert.equal(m.maxHp,m.hp,id);
    assert.equal(creature(id,576,208,'valley').hp,health(id),id);
  }
  assert.equal(g.slimes[0].hp,45);assert.equal(g.slimes[0].maxHp,45);
});

test('saved remaining HP is absolute and repeated reloads never apply a second multiplier',()=>{
  let g=fresh();g.slimes[0].hp=4;
  for(let i=0;i<4;i++) {
    g=reload(g);
    assert.equal(g.slimes[0].hp,4);
    assert.equal(g.slimes[0].maxHp,45);
    assert.equal(g.rules.hp,150);
  }
  const normal=createGame(undefined,'fox',spec);
  normal.slimes[0].hp=2;
  assert.equal(reload(normal).slimes[0].hp,2);
});

test('viewport spawns receive scaled health on creation',()=>{
  const g=createGame(undefined,'fox',{...spec,seed:302082,generatorVersion:7},{hp:150,damage:150});
  g.used=true;
  for(let i=0;i<20;i++) {g.encounters.initial=1/60;tickEncounters(g,1/60);}
  assert.ok(g.slimes.length>1);
  for(const m of g.slimes)assert.equal(m.maxHp,Math.round(health(m.id)*1.5));
});

test('mini-bosses start with scaled max HP and preserve partial health through reload',()=>{
  let g=fresh();
  const site=g.miniSites.find(p=>p.biome==='valley');
  assert.ok(site);
  Object.assign(g.h,{x:site.x,y:site.y,grounded:true});
  assert.equal(summonMini(g),true);
  assert.equal(g.miniBoss.hp,225);assert.equal(g.miniBoss.maxHp,225);
  damageMini(g,g.miniBoss,2);
  for(let i=0;i<3;i++) {
    g=reload(g);
    assert.equal(g.miniBoss.hp,223);assert.equal(g.miniBoss.maxHp,225);
  }
});

test('Mimic phases and its health bar use scaled maximum HP',()=>{
  assert.equal(mimicPhase({hp:14,maxHp:23}),1);
  assert.equal(mimicPhase({hp:13,maxHp:23}),2);
  assert.equal(mimicPhase({hp:7,maxHp:23}),2);
  assert.equal(mimicPhase({hp:6,maxHp:23}),3);
  assert.equal(mimicPhase({hp:9}),2);assert.equal(mimicPhase({hp:4}),3);
  const b=new Screen(128,128);
  drawMimic(b,{hp:12,maxHp:23},64,90,0);
  const width=Math.ceil(48*12/23),start=40;
  for(let x=0;x<48;x++)assert.equal(b.data[37*128+start+x],c([14,29].includes(x)?'ffdf82':x<width?'df7244':'351e32'));
});

for(const id of Object.keys(bossNames))test(id+' arena preserves scaled HP and changes phase at half maximum',()=>{
  let g=fresh(),s=arena(g,id);
  const max={valley:480,mushroom:840,desert:1080,frost:1350,jungle:720,crystal:1680,depths:1920,sky:2160}[id];
  const half=Math.floor(max/2);
  assert.equal(s.boss.hp,max);assert.equal(s.boss.maxHp,max);
  s.boss.hp=max-5;s.boss.intro=0;
  g=reload(g);s=g.expedition;
  assert.equal(s.boss.hp,max-5);assert.equal(s.boss.maxHp,max);assert.equal(s.boss.phase,1);
  // A saved half-health state recovers the correct phase for every arena.
  restoreFight(s,{hp:half,intro:0},g);
  assert.equal(s.boss.phase,2);
  assert.equal(s.boss.maxHp,max);
  g=reload(g);
  assert.equal(g.expedition.boss.hp,half);assert.equal(g.expedition.boss.maxHp,max);
  assert.equal(g.expedition.boss.phase,2);
});

test('a real arrow crossing half maximum advances the boss phase and bars reflect the new maximum',()=>{
  const g=fresh(),s=arena(g,'valley');
  Object.assign(s.boss,{hp:250,intro:0});
  s.arrows=[{x:bossX-15,y:-16,dx:1,dy:0,remaining:1,power:1,kind:'arrow'}];
  tickArena(g,s,{},STEP);
  assert.equal(s.boss.hp,240);assert.equal(s.boss.phase,2);
  const b=new Screen();drawArena(b,g,s);
  const start=b.w/2-90,width=Math.round(180*240/480);
  for(let x=0;x<180;x++)assert.equal(b.data[50*b.w+start+x],c(x<width?'ff8756':'251729'));
});

test('jungle healing reaches the scaled ceiling without overflowing it',()=>{
  const g=fresh(),s=arena(g,'jungle');
  Object.assign(s.boss,{hp:719,intro:0,plant:true,heal:1.999});
  tickArena(g,s,{},STEP);
  assert.equal(s.boss.hp,720);
  tickArena(g,s,{},2);
  assert.equal(s.boss.hp,720);
});

test('boss strikes scale enemy damage while arena lava remains environmental damage',()=>{
  const g=fresh(),s=arena(g,'desert');
  Object.assign(s,{x:0,y:0});
  Object.assign(s.boss,{intro:0,time:1.25,target:0,hit:false,inv:0});
  tickArena(g,s,{},STEP);
  assert.equal(g.h.hp,55);
  const fire=fresh(),pit=arena(fire,'depths');
  Object.assign(pit,{x:-60,y:0});
  Object.assign(pit.boss,{intro:0,phase:2,change:1,time:0,inv:0});
  tickArena(fire,pit,{},STEP);
  assert.equal(fire.h.hp,95);
});
