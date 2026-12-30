import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { drawBiomeMob } from '../game/mob-biome-art.js';
import { createGame, tick, snapshot, STEP } from '../game/world.js';
import { CELL, createGrid, place } from '../game/grid.js';
import { blocked, editBlock } from '../game/terrain.js';
import { fluidAt } from '../game/water.js';
import { editPack } from '../game/pack-controls.js';
import { addStock, stockCount } from '../game/inventory.js';
import { biomeCreatures, biomeMobStats } from '../game/biome-creatures.js';
import { creature, tickEncounters } from '../game/encounters.js';
import { encounterSites } from '../game/encounter-sites.js';
import { biomeOpacity } from '../game/mob-biomes.js';
import { tickMob } from '../game/mob-ai.js';
import { viewport } from '../game/viewport.js';
import { renderer } from '../game/render.js';
import { session } from '../game/session.js';
import { act, at } from './route-actions.mjs';

const spec={size:'small',seed:42,generatorVersion:9};
const fresh=()=>createGame(undefined,'fox',spec);
const flat=(_,y)=>y>=208?'stone':null;
function scene(id,zone,heroX,mobX,baseAt=flat,floor=208,mobY=floor) {
  const g=fresh();
  g.map={...g.map,biomeAt:()=>zone,ground:()=>floor,baseAt};
  g.grid=createGrid();
  g.water.cells.clear();
  g.water.settled=true;
  g.encounters=null;
  g.caveLife=[];
  Object.assign(g.h,{x:heroX,y:floor,grounded:true,face:1});
  const m=creature(id,mobX,mobY,zone,g);
  g.slimes=[m];
  return {g,m,h:g.h};
}

function think(g,m,n,dt=STEP) {
  let hit=false;
  for(let i=0;i<n;i++) {
    g.t+=dt;
    hit=tickMob(g,m,dt)||hit;
    assert.equal(blocked(g,m.x,m.y,12,17),false,m.id);
  }
  return hit;
}
function until(g,predicate,n=250,input={}) {
  for(let i=0;i<n&&!predicate();i++)tick(g,STEP,input);
  assert.ok(predicate(),'required state not reached');
}
function torch(g,on) {
  if(on)addStock(g,'torch',1);
  assert.ok(editBlock(g,{x:512,y:192,...(on?{material:'torch',place:true}:{})}));
}

test('#120: the installed torch closes the crab, attracts the moth, reveals the spider and dazes the eye',()=>{
  {
    const {g,m}=scene('crystal-crab','crystal',542,494);
    think(g,m,1);
    assert.notEqual(m.ai.state,'shell');
    torch(g,true);think(g,m,1);
    assert.equal(m.ai.state,'shell');
    torch(g,false);think(g,m,1);
    assert.equal(m.ai.state,'opening');
  }
  {
    const {g,m}=scene('prism-moth','crystal',558,482,flat,208,192);
    torch(g,true);think(g,m,16);
    assert.ok(m.x>488);
    assert.equal(m.ai.lit,true);
  }
  {
    const roof=(x,y)=>y<160?'stone':flat(x,y);
    const {g,m}=scene('glass-spider','crystal',564,480,roof,208,177);
    think(g,m,1);
    assert.equal(biomeOpacity(m),.31);
    torch(g,true);think(g,m,1);
    assert.equal(biomeOpacity(m),1);
    g.h.x=532;
    think(g,m,1);
    assert.equal(m.ai.kind,'drop');
    assert.equal(m.warning,true);
    assert.ok(think(g,m,125));
  }
  {
    const {g,m}=scene('floating-eye','crystal',558,494,flat,208,188);
    think(g,m,1);assert.equal(m.warning,true);
    torch(g,true);think(g,m,1);
    assert.ok(m.ai.blind>1);
    assert.equal(m.warning,false);
    assert.equal(think(g,m,100),false);
    think(g,m,70);
    assert.equal(m.warning,true);
  }
});

test('#120: geode reacts separately to light and approach, shadow retreats and cover blocks the torch',()=>{
  const {g,m}=scene('living-geode','crystal',542,494);
  torch(g,true);think(g,m,1);
  assert.ok(m.ai.lit && m.ai.camouflaged && !m.warning);
  g.h.x=524;
  think(g,m,1);
  assert.ok(m.ai.lit && !m.ai.camouflaged && m.warning);
  const shade=scene('shadow-spirit','crystal',548,476,flat,208,192);
  think(shade.g,shade.m,10);
  assert.ok(shade.m.x>480);
  torch(shade.g,true);
  const before=shade.m.x;
  think(shade.g,shade.m,10);
  assert.ok(shade.m.x<before && shade.m.ai.lit);
  place(shade.g.grid,496,176,'stone','front',shade.g.map.baseAt);
  place(shade.g.grid,496,192,'stone','front',shade.g.map.baseAt);
  think(shade.g,shade.m,1);
  assert.equal(shade.m.ai.lit,false);
});

test('All 18 local species resume combat after losing sight and returning home',()=>{
  const dt=1/60;
  const roof=(x,y)=>x<640 && y<160?'stone':flat(x,y);
  for(const [zone,rows] of Object.entries(biomeCreatures))for(const [id] of rows) {
    const spider=id==='glass-spider';
    const firstX=id==='crystal-crab'?548:id==='living-geode'?528:550;
    const {g,m,h}=scene(id,zone,firstX,500,spider?roof:flat,208,spider?208:biomeMobStats[id].fly?188:208);
    const fights=()=>{
      const shots=g.enemyShots.length;
      for(let i=0;i<300;i++) {
        if(think(g,m,1,dt) || g.enemyShots.length>shots)return true;
      }
      return false;
    };

    assert.ok(fights(),id+' first attack');
    h.x=1000;
    let returning=false;
    for(let i=0;i<600;i++) {
      think(g,m,1,dt);
      returning ||= m.ai.state==='return';
    }
    assert.ok(returning,id+' entered return');

    h.x=id==='hell-hound'?553:528;
    assert.ok(fights(),id+' resumed combat');
    assert.equal(m.perception.returning,false,id+' finished returning home');
  }
});

const depths={
  'ash-imp':['blinkClaws',580,504,208],
  'abyss-eye':['beam',600,500,186],
  'cursed-knight':['sword',543,500,208],
  'weeping-soul':['wave',554,500,195],
  'hell-hound':['bounds',553,500,208],
  'ember-keeper':['pillars',597,500,208],
};

test('#121: each attack has a tell, hits a stationary hero and can be avoided with movement input',()=>{
  for(const [id,[kind,x,mx,my]] of Object.entries(depths))for(const evade of [false,true]) {
    const {g,m,h}=scene(id,'depths',x,mx,flat,208,my);
    until(g,()=>m.warning);
    assert.equal(m.ai.kind,kind,id);
    assert.equal(h.hp,100,id);
    if(!evade) {
      for(let i=0;i<260&&!m.didHit;i++)tick(g,STEP);
      assert.equal(m.didHit,true,id);
      assert.equal(h.hp,100-20*biomeMobStats[id].damage,id);
    } else {
      const duration=m.ai.windup+.40;
      for(let i=0;i<Math.ceil(duration/STEP);i++) {
        tick(g,STEP,{right:true,jump:id==='hell-hound' && i>=50&&i<70});
      }
      assert.ok(h.x>x+40,id);
      assert.equal(h.hp,100,id);
    }
  }
});

test('#121: stepping into lava loses HP independently of the attack',()=>{
  const {g,h}=scene('cursed-knight','depths',520,800);
  g.slimes=[];
  for(const x of [560,576,592,608])g.water.cells.set(x+',192',[x,192,'lava']);
  until(g,()=>h.contactType==='lava',120,{right:true});
  assert.equal(fluidAt(g,h.x,h.y-6),'lava');
  assert.equal(h.hp,95);
  assert.equal(g.enemyShots.length,0);
});

test('#121: the ash imp waits for a dry landing before telegraphing its blink',()=>{
  const {g,m,h}=scene('ash-imp','depths',569,620);
  const addLava=()=>{
    for(const x of [496,512,528,544])g.water.cells.set(x+',192',[x,192,'lava']);
  };
  addLava();
  for(let i=0;i<600;i++) {
    tick(g,STEP);
    assert.equal(m.warning,false);
    assert.equal(m.attacking,false);
  }
  assert.equal(h.hp,100);

  // Recheck safety if the dry landing disappears after the warning.
  g.water.cells.clear();
  until(g,()=>m.warning);
  assert.equal(m.ai.blink.x,541);
  addLava();
  until(g,()=>!m.warning);
  assert.equal(m.attacking,false);
  assert.equal(m.x,620);

  g.water.cells.clear();
  until(g,()=>m.didHit);
  assert.equal(m.x,541);
  assert.equal(h.hp,80);
});

test('#121: the imp waits by lava until a dry attack can reach the hero',()=>{
  const {g,m,h}=scene('ash-imp','depths',570,620);
  g.water.cells.set('544,192',[544,192,'lava']);
  for(let i=0;i<960;i++){
    tick(g,STEP);
    assert.ok(!m.warning && !m.attacking);
  }
  assert.equal(m.x,620);
  assert.equal(h.hp,100);
  // At x566 only the last pixel of reach leaves both feet on dry ground.
  h.x=566;
  until(g,()=>m.warning);
  assert.deepEqual(m.ai.blink,{x:532,y:208});
  until(g,()=>m.didHit);
  assert.equal(h.hp,80);
});

test('#122: the phantom waits across a gap and resumes at the limit of its reach',()=>{
  const terrain=(x,y)=>y>=-64 && y<-32 && (x<560 || x>=576 && x<592)?'stone':null;
  const {g,m,h}=scene('moon-phantom','sky',584,512,terrain,-64);
  for(let i=0;i<960;i++){
    tick(g,STEP);
    assert.ok(!m.warning && !m.attacking);
  }
  assert.equal(m.x,512);
  assert.equal(h.hp,100);
  h.x=582;
  until(g,()=>m.warning);
  assert.deepEqual(m.ai.blink,{x:548,y:-64});
  until(g,()=>m.didHit);
  assert.equal(h.hp,80);
});

const island=(x,y)=>y>=-64 && y<-32 && (x<544||x>=576)?'stone':null;
test('#122: the phantom can pick the opposite bank but cannot retarget a dodge',()=>{
  const {g,m,h}=scene('moon-phantom','sky',584,512,island,-64);
  until(g,()=>m.warning);
  assert.deepEqual(m.ai.blink,{x:616,y:-64});
  until(g,()=>m.attacking,180,{right:true});
  assert.equal(m.x,616);
  assert.ok(h.x>650);
  until(g,()=>!m.attacking);
  assert.equal(h.hp,100);
});

test('#121: the imp waits for a target within vertical reach and respects its facing',()=>{
  const {g,m,h}=scene('ash-imp','depths',570,620);
  h.face=-1;
  h.y=180;
  h.grounded=false;
  think(g,m,12);
  assert.equal(m.warning,false);
  h.y=208;
  h.grounded=true;
  think(g,m,1);
  assert.equal(m.warning,true);
  assert.deepEqual(m.ai.blink,{x:598,y:208});
});

test('#122: flight follows, the automaton fires from its lip and the deer tests the landing',()=>{
  {
    const {g,m}=scene('winged-guard','sky',632,524,island,-64,-75);
    think(g,m,120);
    assert.ok(m.x>576 && m.warning,m.x);
    assert.equal(m.ai.kind,'spear');
  }
  {
    const {g,m}=scene('sky-automaton','sky',624,524,island,-64);
    think(g,m,135);
    assert.ok(m.x>=524 && m.x<=532,m.x);
    assert.equal(m.ai.kind,'orb');
    assert.equal(g.enemyShots.length,1);
    assert.ok(g.enemyShots[0].vx>0);
  }
  for(const large of [false,true]){
    const terrain=(x,y)=>y>=-64&&y<-32&&(x<544||x>=(large?656:560))?'stone':null;
    const {g,m}=scene('star-deer','sky',680,525,terrain,-64);
    think(g,m,93);
    assert.ok(large?m.x<544:m.x>560,m.x);
    assert.ok(m.y<=-64);
  }
});

test('#122: after retreating at 60 Hz, the deer returns to the edge and jumps to a new landing',()=>{
  const dt=1/60;
  const terrain=(x,y)=>y>=-64&&y<-32&&(x<544||x>=656)?'stone':null;
  const {g,m}=scene('star-deer','sky',680,525,terrain,-64);
  for(let i=0;i<60 && !(m.ai?.backing>0);i++)think(g,m,1,dt);
  assert.ok(m.ai.backing>0);
  const edgeX=m.x;
  think(g,m,34,dt);
  assert.ok(m.x<edgeX-20);
  assert.equal(m.y,-64);

  // Add a landing while the deer is away from the edge.
  for(const x of [560,576,592])place(g.grid,x,-64,'stone','front',g.map.baseAt);
  for(let i=0;i<90 && !m.ai.jump;i++)think(g,m,1,dt);
  assert.ok(m.ai.jump,'the deer should check the landing again after returning');
  assert.ok(m.x>=edgeX-1);
  assert.equal(m.ai.backing,0);
  for(let i=0;i<60 && m.ai.jump;i++)think(g,m,1,dt);
  assert.ok(m.x>560);
  assert.equal(m.y,-64);
});

test('#122: the hero mines and jumps a gap on a v9 island while an automaton fires from the near bank',()=>{
  const g=fresh();
  const floor=-336, gapX=704, landingX=736, landingY=floor-CELL;
  Object.assign(g.h,{x:gapX-1,y:floor,grounded:true,face:1});
  g.slimes=[];
  assert.equal(g.map.biomeAt(g.h.x,g.h.y-1),'sky');
  assert.equal(at(g,landingX,landingY),null);

  // The two outer columns of this natural island are each two blocks deep.
  const dirt=stockCount(g,'dirt');
  for(let x=gapX;x<landingX;x+=CELL) {
    assert.equal(g.map.baseAt(x,floor+2*CELL,'front'),null);
    for(const y of [floor,floor+CELL]) {
      assert.equal(g.map.baseAt(x,y,'front'),'dirt');
      act(g,x,y);
    }
  }
  assert.equal(stockCount(g,'dirt'),dirt+4);
  act(g,landingX,landingY,'dirt');
  assert.equal(stockCount(g,'dirt'),dirt+3);
  assert.equal(g.h.y,floor);

  const m=creature('sky-automaton',648,floor,'sky',g);
  g.slimes.push(m);
  let crossedInAir=false;
  for(let i=0;i<120;i++) {
    tick(g,STEP,{right:g.h.x<landingX-2,jump:i===0});
    if(!g.h.grounded && g.h.x>=gapX && g.h.x<landingX)crossedInAir=true;
    if(crossedInAir && g.h.grounded)break;
  }
  assert.ok(crossedInAir && g.h.grounded);
  assert.ok(g.h.x>=landingX && g.h.x<landingX+CELL);
  assert.equal(g.h.y,landingY);

  until(g,()=>m.ai?.shot && g.enemyShots.some(p=>p.kind==='skyOrb'));
  assert.ok(m.x<gapX);
  assert.equal(m.y,floor);
  assert.equal(g.h.y,landingY);
});

test('#122: lightning locks its mark, the drake flanks and the phantom blinks only to free ground',()=>{
  const storm=scene('storm-spirit','sky',620,517,island,-64,-80);
  think(storm.g,storm.m,1);
  assert.equal(storm.m.ai.targetX,620);
  storm.h.x=662;
  assert.equal(think(storm.g,storm.m,125),false);
  const drake=scene('cloud-drake','sky',615,552,island,-64,-94);
  think(drake.g,drake.m,92);
  assert.equal(drake.m.ai.kind,'gust');
  assert.equal(drake.g.enemyShots[0].kind,'skyGust');
  const phantom=scene('moon-phantom','sky',632,523,island,-64);
  think(phantom.g,phantom.m,1);
  assert.equal(phantom.m.ai.blink.x,600);
  const draw=renderer();
  phantom.g.cam=465;phantom.g.camY=-204;
  assert.doesNotThrow(()=>draw(phantom.g,{},512,288));
  think(phantom.g,phantom.m,102);
  assert.equal(phantom.m.x,600);
  const trap=scene('moon-phantom','sky',632,523,island,-64);
  think(trap.g,trap.m,1);
  place(trap.g.grid,592,-80,'stone','front',trap.g.map.baseAt);
  think(trap.g,trap.m,102);
  assert.equal(trap.m.x,523);
});

test('All 18 ordinary mobs can be defeated with sword and normal movement inputs',()=>{
  for(const [zone,rows] of Object.entries(biomeCreatures))for(const [id] of rows) {
    const {g,m,h}=scene(id,zone,540,570);
    for(const [item,slot] of [['gearR055','mainHand'],['gearR104','body']]) {
      assert.equal(addStock(g,item,1),1,item);
      const app={mode:'pack'};
      editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
      assert.ok(editPack(g,app,'wear:'+slot),item);
    }
    for(let i=0;i<2400 && m.hp>0;i++) {
      const dx=m.x-h.x;
      const slash=i%50<3 && Math.abs(dx)<55;
      tick(g,STEP,{left:dx<-34,right:dx>34,slash,press:i%50===0&&slash});
    }
    assert.equal(m.hp,0,id);
    assert.equal(g.coinDrops.length+Number(g.coins>0),1,id);
  }
});

test('Seeded habitats offer only the six local species and round-trip their live encounter entries',()=>{
  const g=fresh();
  const locations={
    crystal:[-6656,1104],depths:[-6992,1440],sky:[-5984,-256],
  };
  const live=[];
  for(const [zone,[x,y]] of Object.entries(locations)) {
    Object.assign(g.h,{x,y});
    g.cam=x-256;g.camY=y-170;
    const sites=encounterSites(g,viewport(g,512,288));
    const ids=new Set();
    for(const p of sites) {
      assert.equal(p.zone,zone);
      assert.notEqual(fluidAt(g,p.x,p.y-5),'lava');
      for(const id of p.ids) {
        if(!ids.has(id))live.push({...creature(id,p.x,p.y,zone,g),patrolDir:1});
        ids.add(id);
      }
    }
    assert.deepEqual([...ids].sort(),biomeCreatures[zone].map(([id])=>id).sort(),zone);
    g.used=true;
    const spawned=new Set();
    for(let i=0;i<120 && spawned.size<6;i++){
      g.slimes=[];
      g.encounters.initial=1/60;
      tickEncounters(g,1/60);
      assert.equal(g.encounters.last.reason,'spawn',zone);
      assert.equal(g.encounters.last.zone,zone);
      spawned.add(g.encounters.last.id);
    }
    assert.deepEqual([...spawned].sort(),[...ids].sort(),zone+' actual spawn');
  }
  g.slimes=live;
  g.slimes[0].hp--;
  const data=JSON.parse(JSON.stringify(snapshot(g)));
  assert.deepEqual(snapshot(createGame(data)).encounters.live,data.encounters.live);
});

test('#120: a generated encounter can be approached and defeated via D and X in the saved game',()=>{
  const g=fresh();
  g.used=true;
  Object.assign(g.h,{x:-6298,y:1040,face:1,grounded:true});
  const m=creature('living-geode',-6256,1040,'crystal',g);
  m.hp=2;
  m.patrolDir=-1;
  g.slimes=[m];
  const key='foxlight.world.v2', data=new Map([[key,JSON.stringify(snapshot(g))]]);
  const play=session({storage:{probe(){},getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)},
    sound:{enable(){},play(){}}});
  let now=1;
  const frames=n=>{for(let i=0;i<n;i++)play.frame(now+=25,512,288);};
  frames(2);
  play.keyDown('KeyD');frames(4);play.release('KeyD');
  play.save();
  const approached=JSON.parse(data.get(key));
  assert.ok(approached.x>g.h.x);
  assert.ok(approached.encounters.live.some(p=>p.id===m.id));
  for(let i=0;i<4;i++) {
    play.keyDown('KeyX');frames(3);play.release('KeyX');frames(18);
  }
  play.save();
  const after=JSON.parse(data.get(key));
  assert.ok(after.progression.events.some(([kind,id])=>kind==='enemy'&&id===m.id));
  assert.ok(after.encounters.live.every(p=>p.id!==m.id));
});

test('sky orb and gust warning glows follow the native integer radius throughout windup',()=>{
  for(const [id,color] of [['sky-automaton','82caff'],['cloud-drake','dbfaff']]) {
    const {action:kind,windup}=biomeMobStats[id];
    for(let i=0;i<48;i++) {
      const time=i*windup/48;
      const actual=new Screen(64,64),expected=new Screen(64,64);
      actual.offsetY=expected.offsetY=-100;
      const dir=i%2?1:-1;
      const m={id,warning:true,x:48,y:146,dir,ai:{kind,windup,time}};
      drawBiomeMob(actual,{t:time},m,16);
      expected.glow(32+dir*10,132,Math.trunc(10+8*(time/windup)),color,.62);
      assert.ok(actual.data.some(Boolean),id+' at '+time);
      assert.deepEqual(actual.data,expected.data);
    }
  }
});

test('#491 · torch blindness ends on step 150 without a second flash',()=>{
  const {g,m}=scene('floating-eye','crystal',558,494,flat,208,188);
  think(g,m,1);
  torch(g,true);
  think(g,m,149);
  assert.ok(m.ai.blind>0 && m.ai.dazzled && !m.warning);
  think(g,m,1);
  assert.equal(m.ai.blind,0);
  assert.equal(m.ai.dazzled,true);
});

for (const [id,zone,field,seconds] of [
  ['stump','valley','barkDelay',2.4],
  ['mantis','mushroom','mantisParryCooldown',3.5],
]) test('#491 · '+field+' becomes available at its exact deadline',()=>{
  const {g,m}=scene(id,zone,740,494);
  think(g,m,1);
  m.ai[field]=seconds;
  think(g,m,Math.round(seconds/STEP)-1);
  assert.ok(m.ai[field]>0);
  think(g,m,1);
  assert.equal(m.ai[field],0);
});
