import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { restoreWolves, tickWolves, drawWolves, wolfVictory, wolfDelta } from '../game/wolf-pack.js';

function scene() {
  const g={h:{species:'wolf',x:1100,y:650,face:1,hp:100,vx:0},t:0,texts:[]};
  restoreWolves(g);
  // Arena simulation must never inspect terrain or world enemies.
  for(const key of ['map','mobs','miniSites','terrain','chests'])Object.defineProperty(g,key,{
    get(){throw new Error('World access in arena: '+key);},
  });
  return g;
}

test('arena wolves summon locally, follow Alpha and bite only the local boss through callback',()=>{
  const g=scene(),target={x:175,y:120,hp:100,id:'arenaBoss'};
  const arena={x:100,y:120,target};
  let hits=0;
  const damage=(world,m,y,face,scale,source,x)=>{
    assert.equal(world,g);assert.equal(m,target);assert.equal(y,120);
    assert.equal(Math.abs(face),1);assert.equal(scale,1);assert.equal(source,null);
    assert.ok(Math.abs(x-target.x)<=16);
    m.hp-=1;hits++;
  };
  tickWolves(g,0,true,damage,arena);
  assert.equal(g.used,true);
  assert.equal(g.wolves.ghosts.length,2);
  assert.ok(g.wolves.ghosts.every(w=>w.x===100 && w.y===120));
  for(let i=0;i<90;i++){g.t+=1/60;tickWolves(g,1/60,false,damage,arena);}
  assert.ok(hits>=2);
  assert.ok(Math.abs(g.wolves.alpha.x-77)<1);
  assert.equal(g.wolves.alpha.y,120);
  assert.ok(g.wolves.cooldown>18 && g.wolves.cooldown<20);
});

test('missing, dead, distant and foreign targets never trigger arena bites',()=>{
  for(const target of [null,{id:'arenaBoss',x:120,y:120,hp:0},
    {id:'arenaBoss',x:500,y:120,hp:10},{id:'worldEnemy',x:120,y:120,hp:10}]) {
    const g=scene(),arena={x:100,y:120,target};
    let hits=0;
    for(let i=0;i<60;i++)tickWolves(g,1/60,i===0,()=>hits++,arena);
    assert.equal(hits,0);
    assert.equal(g.wolves.ghosts.length,2);
  }
});

test('a boss killed by the first ghost cannot receive a second bite',()=>{
  const g=scene(),target={id:'arenaBoss',x:100,y:120,hp:1};
  let hits=0;
  tickWolves(g,1,true,(_,m)=>{m.hp=0;hits++;},{x:100,y:120,target});
  assert.equal(hits,1);
});

test('portal entry and exit preserve offsets, with no repeated rebasing inside arena',()=>{
  const g=scene();
  g.noclip=true;
  Object.assign(g.wolves.alpha,{x:1070,y:645});
  g.wolves.remaining=8;g.wolves.cooldown=20;
  g.wolves.ghosts=[{x:1112,y:646,face:-1,wait:.4,bite:.1}];
  tickWolves(g,0,false,()=>{},{x:100,y:120,target:null});
  assert.deepEqual([g.wolves.alpha.x,g.wolves.alpha.y],[70,115]);
  assert.deepEqual([g.wolves.ghosts[0].x,g.wolves.ghosts[0].y],[112,116]);
  tickWolves(g,0,false,()=>{},{x:150,y:130,target:null});
  assert.deepEqual([g.wolves.alpha.x,g.wolves.alpha.y],[70,115]);
  Object.assign(g.h,{x:2200,y:900});
  tickWolves(g,0,false,()=>{});
  assert.deepEqual([g.wolves.alpha.x,g.wolves.alpha.y],[2120,885]);
  assert.deepEqual([g.wolves.ghosts[0].x,g.wolves.ghosts[0].y],[2162,886]);
  assert.equal(g.wolves.ghosts[0].wait,.4);
  assert.equal(g.wolves.arena,null);
  assert.equal(Object.hasOwn(wolfDelta(g).wolves,'arena'),false);
});

test('arena death clears ghosts and expiry keeps the Alpha companion',()=>{
  for(const dead of [false,true]) {
    const g=scene(),arena={x:100,y:120,target:null};
    tickWolves(g,0,true,()=>{},arena);
    if(dead)g.h.hp=0;
    tickWolves(g,dead ? .1 : 8,false,()=>{},arena);
    assert.equal(g.wolves.ghosts.length,0);
    assert.equal(g.wolves.remaining,0);
    assert.ok(g.wolves.alpha);
  }
});

test('arena victory trains Alpha without leaking local text into home world',()=>{
  const g=scene();
  tickWolves(g,0,false,()=>{},{x:100,y:120,target:null});
  wolfVictory(g,{x:110,y:120});
  assert.equal(g.wolves.companion.xp,1);assert.deepEqual(g.texts,[]);
  wolfVictory(g,{x:500,y:120});
  assert.equal(g.wolves.companion.xp,1);
  g.noclip=true;tickWolves(g,0,false,()=>{});
  wolfVictory(g,{x:g.h.x,y:g.h.y});
  assert.equal(g.wolves.companion.xp,2);assert.equal(g.texts.length,1);
  assert.ok(g.texts[0].x>1000);
});

test('drawing offsets both Alpha and ghosts vertically without mutating coordinates',()=>{
  const g=scene();
  tickWolves(g,0,true,()=>{},{x:120,y:100,target:null});
  const before=JSON.stringify(g.wolves),plain=new Screen(256,220),shifted=new Screen(256,220);
  drawWolves(plain,g,0);drawWolves(shifted,g,0,35);
  assert.equal(JSON.stringify(g.wolves),before);
  assert.ok(plain.data.some(v=>v!==0));
  for(let y=0;y<185;y++)assert.deepEqual(plain.data.slice(y*256,(y+1)*256),shifted.data.slice((y+35)*256,(y+36)*256));
});

test('#490 · both ghosts bite every 108 steps and retain their waits on reload',()=>{
  const g=scene(),target={x:100,y:120,hp:100,id:'arenaBoss'};
  const arena={x:100,y:120,target},hits=[];
  for(let n=0;n<360;n++){
    tickWolves(g,1/120,n===0,()=>hits.push(n),arena);
    if(n===60)restoreWolves(g,JSON.parse(JSON.stringify(wolfDelta(g))));
  }
  assert.equal(hits.length,8);
  assert.deepEqual(hits.map(n=>n-hits[0]),[0,0,108,108,216,216,324,324]);
});
