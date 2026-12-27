import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, snapshot, STEP } from '../game/world.js';
import { createGrid, place } from '../game/grid.js';
import { blocked, editBlock } from '../game/terrain.js';
import { fluidAt } from '../game/water.js';
import { editPack } from '../game/pack-controls.js';
import { addStock } from '../game/inventory.js';
import { biomeCreatures, biomeMobStats } from '../game/biome-creatures.js';
import { creature, tickEncounters } from '../game/encounters.js';
import { encounterSites } from '../game/encounter-sites.js';
import { biomeOpacity } from '../game/mob-biomes.js';
import { tickMob } from '../game/mob-ai.js';
import { viewport } from '../game/viewport.js';
import { session } from '../game/session.js';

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

test('Local species resume combat after losing sight and returning home',()=>{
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

test('Local ordinary mobs can be defeated with sword and normal movement inputs',()=>{
  for(const [zone,rows] of Object.entries(biomeCreatures))for(const [id] of rows) {
    const {g,m,h}=scene(id,zone,540,570);
    for(const [item,slot] of [['gearR055','mainHand'],['gearR104','body']]) {
      assert.equal(addStock(g,item,1),1,item);
      const app={mode:'pack'};
      editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
      assert.ok(editPack(g,app,'wear:'+slot),item);
    }
    for(let i=0;i<1350 && m.hp>0;i++) {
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
  for(const [zone,[x,y]] of Object.keys(biomeCreatures).map(zone=>[zone,locations[zone]])) {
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
  assert.equal((after.coins??0)+(after.coinDrops??[]).reduce((sum,drop)=>sum+drop.amount,0),1);
  assert.ok(after.encounters.live.every(p=>p.id!==m.id));
});
