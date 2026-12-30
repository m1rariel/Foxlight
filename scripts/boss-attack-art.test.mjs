import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { drawArena } from '../game/boss-arena.js';
import { drawBossAttack, drawHealingPlant } from '../game/boss-attack-art.js';
import { arenaFloor, lavaY, period, tickArena } from '../game/boss-fight.js';
import { drawArrow } from '../game/arrow-art.js';
import { bossNames } from '../game/gates.js';
import { createGame } from '../game/world.js';

const ids=Object.keys(bossNames);
const boss=(arena,phase,left,target=0)=>({arena,phase,target,time:period({arena,phase})-left,hp:8,intro:0,change:1});
function paint(id,m,w=512,h=288) {
  const b=new Screen(w,h);
  drawBossAttack(b,id,m,w/2,h/2+64);
  return b;
}
for(const phase of [1,2]) {
  test('each arena warns, hits, dissipates and clears on its combat clock, phase '+phase,()=>{
    const silhouettes=new Set();
    for(const id of ids) {
      const m=boss(id,phase,.15);
      const before=structuredClone(m);
      const hit=paint(id,m);
      const pre=paint(id,boss(id,phase,.8)),late=paint(id,boss(id,phase,.31));
      const start=paint(id,boss(id,phase,.3)),finish=paint(id,boss(id,phase,.01));
      const center=256+(207+arenaFloor(id,0,phase))*512;
      assert.equal(pre.data[center],c('ffd886'),id);
      assert.equal(late.data[center],c('ffd886'),id);
      assert.equal(start.data[center],c('ff684f'),id);
      assert.equal(finish.data[center],c('ff684f'),id);
      assert.notDeepEqual(pre.data,late.data,id);
      assert.notDeepEqual(start.data,hit.data,id);
      assert.notDeepEqual(finish.data,hit.data,id);
      assert.notDeepEqual(hit.data,paint(id,boss(id,3-phase,.15)).data,id);
      assert.ok(new Set(hit.data).size>=7,id);
      assert.deepEqual(hit.data,paint(id,m).data,id);
      assert.deepEqual(m,before);
      for(const state of [{...m,intro:.1},{...m,time:0},boss(id,phase,.801)])
        assert.ok(!paint(id,state).data.some(Boolean),id);
      silhouettes.add(hit.data.filter(Boolean).length+':'+hit.data.map(p=>p?1:0).slice(172*512,208*512).join(''));
    }
    assert.equal(silhouettes.size,ids.length);
  });

  test('warning and impact fit each floor column and clip identically at both viewport sizes, phase '+phase,()=>{
    for(const id of ids) for(const target of [-218,218,...(id==='depths'?[-6,46,78]:id==='valley'?[27,61]:[0])]) {
      for(const left of [.65,.22]) {
        const m=boss(id,phase,left,target),small=paint(id,m),large=paint(id,m,640,360);
        const width=id==='desert'?50:30,height=id==='desert'?140:32;
        for(let y=0;y<288;y++) assert.deepEqual(small.data.subarray(y*512,y*512+512),
          large.data.subarray((y+36)*640+64,(y+36)*640+576),id+' '+target);
        for(let i=0;i<large.data.length;i++) {
          if(!large.data[i])continue;
          const x=i%640-320,y=Math.floor(i/640)-244-arenaFloor(id,x,phase);
          assert.ok(Math.abs(x-target)<=width && y>=-height && y<0,id+' '+[target,x,y]);
        }
        for(let x=target-width;x<=target+width;x++) {
          const y=244+arenaFloor(id,x,phase);
          assert.ok(large.data[(y-1)*640+x+320],id+' floor '+x);
        }
      }
    }
  });
}

test('the boundaries match real jumps, storm coverage and stepped terrain',()=>{
  const g=createGame();
  for(const [id,target,points] of [['valley',43,[13,14,26,27,61,62,72,73]],
    ['depths',18,[-12,-11,-7,-6,46,47,48]],['depths',78,[48,49,77,78,107,108]],
    ['desert',0,[-50,-49,0,49,50]]]) {
    for(const x of points) for(const jump of [0,31,32,33]) {
      const m={...boss(id,2,.3,target),change:0,hit:false,inv:0};
      const s={portal:{biome:id},x,y:arenaFloor(id,x,2)-jump,vy:0,grounded:jump===0,boss:m};
      Object.assign(g.h,{hp:100,inv:0,guarding:false,dash:0});
      tickArena(g,s,{},0);
      const expected=Math.abs(x-target)<(id==='desert'?50:30) && (id==='desert'||jump<32);
      assert.equal(g.h.hp<100,expected,id+' '+[target,x,jump]);
    }
  }
});

test('arrows pass in front of an active attack and the lava surface stays at its actual level',()=>{
  const g={t:.2,bossWins:new Set()};
  for(const id of ids) for(const [w,h] of [[512,288],[640,360]]) {
    const m=boss(id,2,.3,90),s={portal:{biome:id},boss:m};
    const a={x:90,y:arenaFloor(id,90,2)-12,dx:1,dy:0,kind:'poisonArrow',charged:true};
    const expected=new Screen(w,h),actual=new Screen(w,h);
    drawArena(expected,g,s);
    drawArrow(expected,w/2+a.x,h/2+64+a.y,a.dx,a.dy,a.kind,a.charged);
    drawArena(actual,g,{...s,arrows:[a]});
    assert.deepEqual(actual.data,expected.data,id);
    if(id==='depths') {
      const level=h/2+64+lavaY(m);
      assert.equal(actual.data[(level+5)*w+w/2],c('be3329'));
      assert.notEqual(actual.data[(level-4)*w+w/2],c('be3329'));
    }
  }
});

test('healing follows the two-second timer and a severed flower leaves no energy or stem',()=>{
  const m={...boss('jungle',1,2),plant:true};
  const draw=state=>{
    const b=new Screen(160,96);
    drawHealingPlant(b,state,16,80,120,80,.4);
    return b.data;
  };
  const pulse=c('aff56b');
  const center=heal=>{
    const p=draw({...m,heal});
    return p.findIndex(v=>v===pulse)%160;
  };
  assert.ok(center(.1)<center(1) && center(1)<center(1.95));
  assert.ok(!draw({...m,hp:320}).includes(pulse));
  assert.ok(!draw({...m,intro:1}).includes(pulse));
  assert.ok(!draw({...m,plant:false}).some(Boolean));
});
