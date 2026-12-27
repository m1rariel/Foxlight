import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,STEP,tick,dark,snapshot} from '../game/world.js';
import {creature} from '../game/encounters.js';
import {tickMob} from '../game/mob-ai.js';
import {weatherAt} from '../game/weather.js';
import {hearingCells,inStorm,inSun} from '../game/desert-weather.js';
import {daySeconds} from '../game/calendar.js';

const midnight=3*daySeconds-208;
const clear=midnight-36,storm=midnight+5,sun=midnight+144;
function scene(id,clock,gap=48) {
  const g=createGame();
  g.clock=clock;g.used=true;
  g.map={...g.map,ground:()=>208,biomeAt:()=> 'desert',baseAt:(_,y)=>y>=208?'sand':null};
  Object.assign(g.h,{x:640,y:208,grounded:true,face:1});
  const m=creature(id,640+gap,id==='vulture'?144:208,'desert');
  g.slimes=[m];
  return {g,m};
}
function advance(g,m) {
  g.clock+=STEP;g.t+=STEP;
  tickMob(g,m,STEP,dark(g)>=.5);
}

test('real calendar starts and ends storm influence at the weather boundaries',()=>{
  const {g,m}=scene('hound',midnight-STEP);
  assert.equal(hearingCells(g,m),8);
  tick(g,STEP);
  assert.equal(weatherAt(g.clock),'storm');
  assert.equal(hearingCells(g,m),9);
  g.clock=midnight+60-STEP;
  tick(g,STEP);
  assert.equal(weatherAt(g.clock),null);
  assert.equal(hearingCells(g,m),8);
  for(const day of [1,6,9]){
    g.clock=day*daySeconds-208+5;
    assert.ok(weatherAt(g.clock));
    assert.ok(!inStorm(g,m) && !inSun(g,m));
  }
  g.clock=storm;
  assert.equal(hearingCells(g,{...m,id:'doll'}),8);
  g.map.biomeAt=()=> 'jungle';
  assert.ok(!inStorm(g,m));
  g.map.biomeAt=()=> 'desert';m.y+=32;
  assert.ok(!inStorm(g,m));
  g.clock=sun;
  assert.ok(!inSun(g,m));
  m.y-=32;
  assert.ok(inSun(g,m));
  g.expedition={};
  assert.ok(!inSun(g,m));
});

test('generated desert approach at the same position: storm ambush then ordinary sting, v7–v9',()=>{
  for(const generatorVersion of [7,8,9])for(const clock of [clear,storm]){
    let g=createGame(undefined,'fox',{size:'small',seed:147,generatorVersion});
    g.clock=clock;g.used=true;
    Object.assign(g.h,{x:4128,y:224,grounded:true});
    const actor=creature('scorpion',4240,224,'desert');
    g.slimes=[actor];
    g=createGame(JSON.parse(JSON.stringify(snapshot(g))));
    const m=g.slimes[0];
    assert.equal(g.map.biomeAt(m.x,m.y-1),'desert');
    assert.equal(g.map.baseAt(m.x,m.y,'front'),generatorVersion===7?'dirt':'sand');
    let hidden=0;
    for(let i=0;i<180 && !m.warning;i++){
      advance(g,m);
      if(m.ai.hiddenSand){
        assert.equal(m.x,4240);
        assert.ok(m.perception.visible);
        hidden++;
      }
    }
    assert.equal(hidden,clock===storm?72:0);
    assert.equal(m.ai.venomMove,'sting');
    assert.ok(m.warning);
  }
});

test('same stationary target: one dive in three becomes a low sweep during a storm',()=>{
  for(const clock of [clear,storm]){
    const {g,m}=scene('vulture',clock);
    const moves=[];
    for(let i=0;i<3400 && moves.length<6;i++){
      const was=m.warning;
      advance(g,m);
      if(!was && m.warning)moves.push(m.ai.ruinsMove);
    }
    assert.deepEqual(moves,['dive','sweep','dive','sweep',clock===storm?'sweep':'dive','sweep']);
    assert.equal(weatherAt(g.clock),clock===storm?'storm':null);
  }
});

test('same footsteps behind cover: storm hound tracks the first step instead of the second',()=>{
  for(const clock of [clear,storm]){
    const {g,m}=scene('hound',clock,154);
    g.map.baseAt=(x,y)=>y>=208 || x===688?'stone':null;
    for(let i=0;i<55 && !m.perception?.searching;i++){
      tick(g,STEP,{right:true});
    }
    assert.ok(m.perception.searching && !m.perception.visible);
    assert.equal(g.sounds.filter(sound=>sound==='step').length,clock===storm?1:2);
    assert.equal(g.h.hp,100);
  }
});

test('Mimic stays disguised another quarter second unless the hero strikes or comes close',()=>{
  for(const clock of [clear,storm]){
    const {g,m}=scene('mimic',clock,38);
    let waiting=0;
    for(let i=0;i<48 && !m.awake;i++){
      advance(g,m);
      if(!m.awake){waiting++;assert.equal(m.x,678);}
    }
    assert.equal(waiting,clock===storm?30:0);
    assert.ok(m.awake);
    assert.deepEqual(g.sounds.filter(s=>s==='rattle'),['rattle']);
  }
  for(const gap of [38,18]){
    const {g,m}=scene('mimic',storm,gap);
    if(gap===38)m.hitAt=0;
    advance(g,m);
    assert.ok(m.awake);
  }
});

test('same cobra lunge: full sun shortens standard recovery, preserving the move list',()=>{
  for(const clock of [clear,storm,sun]){
    const {g,m}=scene('cobra',clock);
    let recovery=0;
    const moves=[];
    for(let i=0;i<900 && moves.length<4;i++){
      const was=m.warning;
      advance(g,m);
      if(moves.length===1 && m.ai.state==='recover')recovery++;
      if(!was && m.warning)moves.push(m.ai.venomMove);
    }
    assert.deepEqual(moves,['lunge','lunge','feint','spit']);
    assert.equal(recovery,clock===sun?108:120);
  }
});
