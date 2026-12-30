import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { bossNames } from '../game/gates.js';
import { altar, arenaFloor, period, warning, danger, bossX, copies } from '../game/boss-fight.js';
import { drawBoss } from '../game/boss-art.js';
import { bossPose } from '../game/boss-portrait.js';
import { drawBossLight } from '../game/boss-portrait-light.js';
import { drawArena } from '../game/boss-arena.js';
import { createGame, snapshot } from '../game/world.js';

const ids=Object.keys(bossNames);
const width=225,pivot=112,baseline=188;
function body(id,m,t=.12) {
  const b=new Screen(width,204);
  drawBoss(b,id,pivot,baseline,t,m.phase,1-(m.intro??0)/1.4,m.hurt>0,false,m);
  return b.data;
}
function silhouetteDelta(first,next) {
  let changed=0;
  for(let i=0;i<first.length;i++)if(!!first[i]!==!!next[i])changed++;
  return changed;
}

for(const phase of [1,2]){
  test('wind-up, impact and delayed motion use the combat clock, phase '+phase,()=>{
    const end=period({phase});
    for(const left of [end,.801,.8,.799,.42,.31,.3,.29,.185,.005]) {
      const m=Object.freeze({phase,time:end-left,change:1});
      const pose=bossPose(1.2,phase,1,false,m);
      assert.equal(pose.impact,danger(m));
      assert.equal(pose.strike>0,danger(m));
      if(!warning(m))assert.equal(pose.wind+pose.snap+pose.trail(.13),0);
      if(left===.42)assert.equal(pose.wind,1);
      if(left===.3) {
        assert.equal(pose.snap,1);
        assert.equal(pose.trail(.13),0);
      }
      if(left===.185)assert.ok(pose.trail(.13)>pose.snap);
      if(left===.005)assert.ok(pose.snap<.01 && pose.trail(.13)<.01);
      const entering=bossPose(1.2,phase,.5,false,{...m,intro:.7});
      assert.equal(entering.wind+entering.snap+entering.strike,0);
    }
  });

  test('all eight bodies change shape independently of colour and ambient time, phase '+phase,()=>{
    for(const id of ids) {
      const frame=(left,extra={})=>body(id,Object.freeze({phase,time:period({phase})-left,change:1,...extra}));
      const idle=frame(1.8),wind=frame(.39),strike=frame(.29);
      assert.ok(new Set(idle).size>24,id+' material ramps');
      assert.ok(silhouetteDelta(idle,frame(1.8,{intro:1.12}))>800,id+' entrance');
      assert.ok(silhouetteDelta(idle,wind)>700,id+' anticipation');
      assert.ok(silhouetteDelta(wind,strike)>1250,id+' contact');
      assert.ok(silhouetteDelta(strike,frame(.075))>450,id+' return');
      assert.ok(silhouetteDelta(idle,frame(1.8,{hurt:.11}))>300,id+' recoil');
      if(phase===2)assert.ok(silhouetteDelta(idle,frame(1.8,{change:.25}))>75,id+' transformation');
      assert.deepEqual(frame(.29),strike,id+' restored pose');
    }
  });
}

test('intro, attack, recoil and transformation fit the capture and the native HUD',()=>{
  for(const id of ids)for(const phase of [1,2])for(let tick=-14;tick<=30;tick++) {
    const t=tick/10;
    const m={phase,intro:Math.max(0,-t),time:Math.max(t,0)%period({phase}),
      change:Math.min(1,Math.max(0,t*.6)),hurt:tick%7===0?.12:0};
    const data=body(id,m,t+2.7);
    const foot=208+arenaFloor(id,bossX,phase),anchors=id==='mushroom'?[bossX,...copies]:[bossX];
    for(let i=0;i<data.length;i++)if(data[i]) {
      const x=i%width-pivot,y=Math.floor(i/width)-baseline,row=foot+y;
      if(Math.abs(x)>100 || y>6 || y<-164 || row<42)
        assert.fail(id+' '+JSON.stringify({m,x,y}));
      // The bar spans 184 px, the centred phase label is narrower.
      if(row<68)for(const anchor of anchors) {
        if(Math.abs(anchor+x)<=(row<56?92:50))
          assert.fail(id+' HUD '+JSON.stringify({m,anchor,x,row}));
      }
    }
  }
});

test('backlight follows the attack, leaves floor and HUD intact and goes behind danger markers',()=>{
  for(const id of ids)for(const phase of [1,2]){
    const x=256+bossX,y=208+arenaFloor(id,bossX,phase);
    const light=(left,change=1)=>{
      const b=new Screen();
      const m=Object.freeze({phase,time:period({phase})-left,change,intro:0,hp:8,target:bossX});
      drawBossLight(b,id,x,y,.24,m);
      assert.ok(b.data.some(Boolean),id);
      assert.ok(!b.data.subarray(0,68*b.w).some(Boolean),id+' HUD');
      assert.ok(!b.data.subarray(y*b.w).some(Boolean),id+' floor');
      const arena=new Screen();
      drawArena(arena,{t:.24,bossWins:new Set()},{portal:{biome:id},boss:m});
      if(left<=.8)assert.equal(arena.data[(y-1)*b.w+x],c(danger(m)?'ff684f':'ffd886'),id);
      return b.data;
    };
    const idle=light(1.8),wind=light(.4),strike=light(.27);
    assert.notDeepEqual(idle,wind,id);
    assert.notDeepEqual(wind,strike,id);
    if(phase===2)assert.notDeepEqual(idle,light(1.8,.3),id);
  }
});

test('each permanent altar portrait has a different golden silhouette after reload',()=>{
  const g=createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:9});
  const portraits=new Map();
  for(const id of ids){
    const old={...snapshot(g),bossWins:[id],coins:30};
    const clear=createGame(old),reward=createGame({...old,bossRematchWins:[id],coins:90});
    const arena={portal:reward.gates.find(p=>p.biome===id)};
    const baseline=new Screen(),golden=new Screen();
    drawArena(baseline,clear,arena);
    drawArena(golden,reward,arena);
    const silhouette=[];
    for(let i=0;i<golden.data.length;i++){
      const pixel=golden.data[i];
      if(pixel===baseline.data[i])continue;
      const x=i%golden.w-256-altar,y=Math.floor(i/golden.w);
      assert.ok(Math.abs(x)<38 && y>=120 && y<186,id+' altar extent');
      const r=pixel&255,g=(pixel>>>8)&255,b=(pixel>>>16)&255;
      assert.ok(r>g && g>b,id+' golden tint');
      silhouette.push(i);
    }
    assert.ok(silhouette.length>130,id+' portrait visible');
    for(const [other,shape] of portraits)assert.notDeepEqual(silhouette,shape,id+' and '+other);
    portraits.set(id,silhouette);
  }
});
