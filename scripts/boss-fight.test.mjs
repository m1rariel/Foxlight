import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,STEP,tick,snapshot,promptFor} from '../game/world.js';
import {bossNames} from '../game/gates.js';
import {arenaFloor,warning,danger,lavaY} from '../game/boss-fight.js';
import {renderer} from '../game/render.js';
import {sample} from '../game/audio.js';
import {arenaTracks} from '../game/boss-score.js';
const draw=renderer();
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const use=g=>tick(g,STEP,{press:true,use:true});
function run(g,n,input={}){
  for(let i=0;i<n;i++)tick(g,STEP,input);
}
function move(g,x,jump=false){
  const s=g.expedition;
  for(let i=0;i<600 && Math.abs(s.x-x)>1.3;i++)
    tick(g,STEP,{right:s.x<x,left:s.x>x,jump:jump&&s.grounded});
  assert.ok(Math.abs(s.x-x)<2,'stuck at '+s.x+' heading toward '+x);
}
import {session} from '../game/session.js';
import {applyCondition} from '../game/conditions.js';
function scene(id,species='fox'){
  const g=createGame(undefined,species,{size:'small',seed:42,generatorVersion:9});
  const p=g.gates.find(p=>p.biome===id);
  Object.assign(g.h,{x:p.x,y:p.y,grounded:true});
  assert.equal(g.gates.filter(v=>v.color==='red').length,8);
  assert.match(promptFor(g).label,/мини-босса/);
  use(g);assert.ok(!g.expedition);
  g.miniWins.add(id);
  use(g);
  move(g,-96);
  assert.ok(!g.expedition.boss);
  use(g);
  assert.ok(g.expedition.boss.intro>1);
  draw(g,{mode:'play'},512,288);
  run(g,170);
  return g;
}
for(const id of Object.keys(bossNames))test(id+' starts at altar, changes phase, reloads, pays once and exits',()=>{
  let g=scene(id);
  const p=g.expedition.portal,clock=g.clock;
  if(id==='depths'){
    move(g,-32);move(g,24,true);run(g,100);
    move(g,106,true);run(g,100);
    assert.equal(g.expedition.y,-56);
  }else move(g,106);
  for(let i=0;i<650 && g.expedition.boss.phase===1;i++)tick(g,STEP,{slash:true});
  assert.equal(g.expedition.boss.phase,2);
  draw(g,{mode:'play'},512,288);
  g=reload(g);
  assert.equal(g.expedition.portal.biome,id);
  assert.equal(g.expedition.boss.phase,2);
  for(let i=0;i<1200 && g.expedition?.boss;i++)tick(g,STEP,{slash:true});
  assert.ok(g.bossWins.has(id));
  assert.equal(g.coins,30);
  g=reload(g);
  move(g,-96);run(g,100);use(g);
  assert.ok(!g.expedition.boss);
  move(g,-176);use(g);
  assert.ok(!g.expedition);
  assert.equal(g.h.x,p.x);assert.equal(g.h.y,p.y);
  assert.equal(g.clock,clock);
  assert.equal(g.coins,30);
});
test('root wall blocks walking and allows jumping over it',()=>{
  const g=scene('valley'),s=g.expedition;
  s.boss.phase=2;
  run(g,150,{right:true});
  assert.ok(s.x<27);
  move(g,96,true);
  assert.ok(s.x>61);
});
test('a copy disappears without damaging or defeating the real mother',()=>{
  const g=scene('mushroom'),s=g.expedition;
  Object.assign(s.boss,{phase:2,mask:3,hp:8});
  move(g,-54);run(g,30,{attack:true});
  assert.equal(s.boss.mask,2);assert.equal(s.boss.hp,8);
  assert.equal(g.coins,0);
});
test('storm warning locks before damage and clears again',()=>{
  const g=scene('desert'),s=g.expedition;
  run(g,187);
  assert.ok(warning(s.boss) && !danger(s.boss));
  const x=s.boss.target;
  move(g,2);
  assert.equal(s.boss.target,x);
  run(g,88);
  assert.equal(g.h.hp,100);
  assert.ok(!warning(s.boss));
  move(g,x);
  assert.equal(g.h.hp,100);
  run(g,280);
  assert.ok(g.h.hp<100);
});
test('cut the healing vine and verify the next pulse has no effect',()=>{
  const g=scene('jungle'),s=g.expedition;
  s.boss.hp=12;run(g,245);assert.equal(s.boss.hp,13);
  move(g,-10);run(g,30,{slash:true});
  assert.ok(!s.boss.plant);
  run(g,300);assert.equal(s.boss.hp,13);
});
test('lava rises past lower ledges and does not damage the upper ledge',()=>{
  const g=scene('depths'),s=g.expedition;
  const initial=lavaY(s.boss);
  s.boss.phase=2;s.boss.change=0;
  run(g,210);
  assert.ok(lavaY(s.boss)<initial && g.h.hp<100);
  assert.ok(arenaFloor('depths',120,2)<lavaY(s.boss));
});
test('eclipse lowers local gravity and exiting does not advance the world clock',()=>{
  const g=scene('sky'),s=g.expedition,clock=g.clock;
  tick(g,STEP,{jump:true});run(g,42);const low=s.y;
  run(g,80);s.boss.phase=2;
  tick(g,STEP,{jump:true});run(g,42);
  assert.ok(s.y<low);run(g,180);move(g,-176);use(g);
  assert.equal(g.clock,clock);assert.ok(!g.expedition);
});
test('all original phase loops have different sounding samples',()=>{
  const signatures=new Set();
  for(const id of arenaTracks){
    const wave=sample(id);
    assert.ok(wave.length>=4*44100);
    assert.ok(wave.every(Number.isFinite));
    assert.ok(wave.some(x=>Math.abs(x)>.06));
    signatures.add([wave.length,wave[999],wave[70000]].join('/'));
  }
  assert.equal(signatures.size,arenaTracks.length);
});
test('arena R calls the pack through session, wolves can finish a fight',()=>{
  const g=scene('sky','wolf');
  move(g,106);
  const key='foxlight.world.v2',files=new Map([[key,JSON.stringify(snapshot(g))],['foxlight.active',key]]);
  const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{enable(){},play(){}}});
  play.frame(1,512,288);play.keyDown('KeyR');play.frame(41,512,288);play.release('KeyR');play.save();
  const loaded=createGame(JSON.parse(files.get(key)));
  assert.equal(loaded.wolves.ghosts.length,2);
  loaded.expedition.boss.hp=1;
  run(loaded,60);
  assert.equal(loaded.coins,30);
  assert.equal(loaded.wolves.companion.xp,1);
});
test('arena sword attacks use rage, combos, charge and stamina',()=>{
  const g=scene('desert','wolf'),h=g.h;
  move(g,106);
  g.wolves.rage.value=10;
  const indices=[];
  for(let i=0;i<180 && indices.length<4;i++){
    const a=h.action;
    tick(g,STEP,{slash:true});
    if(h.action && !a){indices.push(h.action.index);assert.ok(h.action.t>STEP);}
  }
  assert.deepEqual(indices,[1,2,3,1]);
  run(g,60);run(g,90,{charge:true});tick(g,STEP);
  assert.ok(h.action.heavy);assert.equal(h.stamina,3);
  run(g,100);tick(g,STEP,{dash:true});
  assert.ok(h.dash>0);
});
test('arena vulnerability expires and a frontal area hit can be blocked but never parried',()=>{
  const g=scene('desert'),s=g.expedition;
  applyCondition(g.h,'vulnerable');
  run(g,361);
  assert.equal(g.h.conditions,null);
  assert.equal(g.h.hp,86);
  Object.assign(s.boss,{time:2.4,target:s.x,hit:false});
  tick(g,STEP,{guard:true});
  assert.equal(g.h.hp,82);
  assert.equal(g.h.stamina,3);
  assert.equal(g.h.parryFlash,0);
});
test('boss damage interrupts G until released without spending stamina',()=>{
  const g=scene('desert'),h=g.h;
  run(g,100,{charge:true});
  assert.equal(h.charge,.7);
  Object.assign(g.expedition.boss,{time:2.4,target:g.expedition.x,hit:false});
  run(g,110,{charge:true});
  assert.equal(h.hp,88);
  assert.equal(h.charge,0);
  tick(g,STEP);
  assert.ok(!h.action);
  assert.equal(h.stamina,5);
  run(g,90,{charge:true});
  tick(g,STEP);
  assert.ok(h.action.heavy);
});
test('old unlabelled red gate and expedition still point to depths',()=>{
  const g=scene('depths'),save=JSON.parse(JSON.stringify(snapshot(g)));
  save.gates=save.gates.filter(p=>p.color!=='red'||p.biome==='depths');
  delete save.gates.find(p=>p.color==='red').biome;
  save.greenPortal.inside={id:'red',x:-176,y:0,vy:0};
  const loaded=createGame(save);
  assert.equal(loaded.expedition.portal.biome,'depths');
  assert.equal(loaded.gates.filter(p=>p.color==='red').length,1);
  use(loaded);
  assert.equal(loaded.expedition,null);
});
test('session changes the music after the phase switch and restores it on victory',()=>{
  const g=scene('sky');
  move(g,106);
  g.expedition.boss.hp=10;
  const key='foxlight.world.v2',files=new Map([[key,JSON.stringify(snapshot(g))],['foxlight.active',key]]);
  const tracks=[];
  const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},
    sound:{enable(){},play(id){if(id.startsWith('boss_')||id==='music')tracks.push(id);}}});
  play.frame(1,512,288);
  play.keyDown('KeyX');
  for(let i=1;i<=160 && !tracks.includes('music');i++)play.frame(1+50*i,512,288);
  assert.deepEqual(tracks,['boss_sky_1','boss_sky_2','music']);
  assert.equal(JSON.parse(files.get(key)).coins,30);
});
