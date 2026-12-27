import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../game/world.js';
import {creature} from '../game/encounters.js';
import {thornStep} from '../game/valley-thorn.js';
import {houndStep} from '../game/desert-hound.js';

function scene(id,mode) {
  const g=createGame();g.rules=mode===undefined?undefined:{...g.rules,mode};
  g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
  const m=creature(id,500,208,id==='hound'?'desert':'valley');
  m.ai={state:'idle',time:0};m.grounded=true;m.pack={canAttack:true};
  const p={visible:true,reaction:1},seen={},s={cooldown:1};
  const stage=(m,state)=>{m.ai.state=state;m.ai.time=0;m.warning=state==='warning';m.attacking=state==='attack';};
  const ops={stage,finish:m=>stage(m,'recover'),move:()=>false,wallStun:m=>{m.stun=.5;stage(m,'recover');},
    launch:m=>stage(m,'attack'),travel:()=>{}};
  const step=()=>id==='hound'?houndStep(g,m,s,0,p,seen,ops):thornStep(g,m,s,0,p,seen,ops);
  function start(gap=id==='hound'?20:33) {
    m.x=500;m.y=208;m.vy=0;m.grounded=true;m.ai.closeNext=false;m.ai.second=false;m.ai.repeat=false;
    Object.assign(g.h,{x:500+gap,y:208});stage(m,'idle');
    assert.ok(step());assert.equal(m.ai.state,'warning');
  }
  function launch() {m.ai.time=m.ai.windup;step();assert.equal(m.ai.state,'attack');}
  function end() {m.ai.time=m.ai.duration;step();}
  function approach() {
    start();launch();end();
    const repeated=m.ai.state==='warning';
    if(repeated) {
      assert.ok(id==='hound'?m.ai.second:m.ai.repeat);
      assert.equal(m.attacking,false,'A second attack needs its own tell');
      assert.equal(m.ai.windup,id==='hound'?.35:.4);
      launch();end();
    }
    assert.equal(m.ai.state,'recover','A chain has at most two attacks');
    return repeated;
  }
  return {g,m,p,step,start,launch,end,approach,stage};
}

for(const id of ['hedgehog','hound'])for(const mode of [0,1,2,3,undefined])test(id+' eight primary approaches follow mode '+(mode??'default'),()=>{
  const {approach,m}=scene(id,mode),every=[4,2,1,1][mode??1];
  const actual=Array.from({length:8},()=>approach());
  assert.deepEqual(actual,Array.from({length:8},(_,i)=>i%every===0));
  assert.equal(m.ai[id==='hound'?'biteApproaches':'rollApproaches'],8);
});

for(const id of ['hedgehog','hound'])test(id+' cancelled tells and other attacks do not advance eligible cadence',()=>{
  const c=scene(id,0),key=id==='hound'?'biteApproaches':'rollApproaches';
  c.start();c.p.visible=false;c.step();assert.equal(c.m.ai.state,'recover');
  assert.equal(c.m.ai[key],undefined);c.p.visible=true;
  c.start(id==='hound'?44:20);c.launch();
  assert.equal(c.m.ai[key],undefined,id==='hound'?'Leaps are not primary bites':'Short bites are not primary rolls');
  assert.equal(c.approach(),true,'First eligible primary attack keeps its original repeat');
  assert.equal(c.approach(),false);
});

for(const id of ['hedgehog','hound'])test(id+' repeat still requires visibility, attack budget and distance',()=>{
  const cases=[
    c=>{c.p.visible=false;},c=>{c.m.pack.canAttack=false;},
    c=>{c.g.h.x=c.m.x+(id==='hound'?39:73);},
  ];
  if(id==='hound')cases.push(c=>{c.g.h.y=c.m.y+17;});
  for(const deny of cases) {
    const c=scene(id,3);c.start();c.launch();deny(c);c.end();
    assert.equal(c.m.ai.state,'recover');
    assert.equal(c.m.warning,false);
  }
});

test('a blocked primary roll still stuns against a wall and never begins a repeat',()=>{
  const c=scene('hedgehog',3);c.start();c.launch();
  c.g.map.baseAt=(x,y)=>y>=208||x>=512?'stone':null;
  // End next to the wall through the real roll-collision path.
  c.m.ai.time=c.m.ai.duration;
  thornStep(c.g,c.m,{cooldown:1},.01,c.p,{}, {
    stage:c.stage,finish:m=>c.stage(m,'recover'),move:()=>true,
    wallStun:m=>{m.stun=.5;c.stage(m,'recover');},
  });
  assert.equal(c.m.stun,.5);assert.equal(c.m.ai.state,'recover');assert.equal(c.m.warning,false);
});
