import test from 'node:test';
import assert from 'node:assert/strict';
import { createGrid, place, mine } from '../game/grid.js';
import { blocked } from '../game/terrain.js';
import { tickMob } from '../game/mob-ai.js';
import { creature } from '../game/encounters.js';

const dt=1/120;
function scene(id, terrain, x=480, y=208, tx=608, ty=208, zone='valley') {
  const g={t:0,grid:createGrid(),map:{west:-2048,east:2048,top:0,bottom:640,
    ground:()=>208,baseAt:(x,y)=>terrain(x,y)?'stone':null,biomeAt:()=>zone},
    h:{x:tx,y:ty,hp:100,face:1}};
  const m=creature(id,x,y,zone);
  function run(seconds) {
    const grid=JSON.stringify(g.grid);
    const trace=[];
    for(let i=0;i<Math.round(seconds/dt);i++) {
      g.t+=dt;
      tickMob(g,m,dt);
      assert.ok(!blocked(g,m.x,m.y,12,17),id+' embedded at '+[m.x,m.y,g.t]);
      trace.push({x:m.x,y:m.y,attack:m.attacking,tell:m.warning});
    }
    assert.equal(JSON.stringify(g.grid),grid);
    return trace;
  }
  return {g,m,run};
}

test('A hovering wasp goes around a new wall after seeing the hero, without floor support',()=>{
  const {g,m,run}=scene('wasp',()=>false,480,176,608,208);
  run(.1);
  for(let y=128;y<640;y+=16) assert.ok(place(g.grid,544,y,'stone','front',g.map.baseAt).ok);
  const trace=run(4.9);
  assert.ok(trace.some(p=>p.y<=128));
  assert.ok(m.x>556);
  assert.ok(trace.some(p=>p.tell||p.attack));
});

test('Two wall crawlers climb a three-block face and lose their grip when it is mined',()=>{
  for (const id of ['snail','centipede']) {
    const {g,m,run}=scene(id,(x,y)=>y>=208,512,208,592,160);
    run(.1);
    for(let x=544;x<624;x+=16) for(let y=160;y<208;y+=16)
      assert.ok(place(g.grid,x,y,'stone','front',g.map.baseAt).ok);
    // Keep an unseen destination beyond the wall, then remove the support.
    run(id==='snail'?1.5:.85);
    assert.ok(m.y<200 && m.y>160,id+' '+m.y);
    for(let y=160;y<208;y+=16) assert.ok(mine(g.grid,544,y,'front',g.map.baseAt).ok);
    const before=m.y;
    run(.15);
    assert.ok(m.y>before,id);
  }
});

test('Crawlers crest a ledge; ordinary walkers cannot scale the same wall',()=>{
  for (const id of ['snail','centipede','hedgehog']) {
    const {g,m,run}=scene(id,(x,y)=>y>=208,512,208,592,160);
    run(.1);
    for(let x=544;x<624;x+=16) for(let y=160;y<208;y+=16)
      assert.ok(place(g.grid,x,y,'stone','front',g.map.baseAt).ok);
    const trace=run(4.5);
    if(id==='hedgehog') assert.ok(trace.every(p=>p.y===208 && p.x<=532));
    else assert.ok(m.x>=544 && m.y<=160,id+' '+[m.x,m.y]);
  }
});

test('Pursuit jumps a small fissure with a clear arc and refuses the low roof',()=>{
  for (const roof of [false,true]) {
    const {m,run}=scene('ibex',(x,y)=>y>=208&&(x<528||x>=560)||roof&&y<176);
    const trace=run(3);
    if (roof) assert.ok(m.x<=516 && trace.every(p=>p.y===208));
    else {
      assert.ok(trace.some(p=>p.y<192&&!p.attack));
      assert.ok(m.x>=560);
    }
  }
});

test('A shallow drop is walkable; a cautious creature turns back from a deep drop',()=>{
  for(const depth of [32,96]){
    const {g,m,run}=scene('hedgehog',(x,y)=>y>=208+(x>=528?depth:0),480,208,608,208);
    // The target drops out of sight after being spotted at the same height.
    run(.1);
    g.h.y+=depth;
    const trace=run(depth===32?3:6.5);
    if(depth===32) assert.ok(m.x>=560 && m.y===240);
    else {
      assert.ok(trace.every(p=>p.y===208));
      assert.ok(m.x<510);
    }
  }
});

test('An aggressive committed charge can fall while a careful ibex brakes at the edge',()=>{
  for(const id of ['boar','ibex']){
    const {m,run}=scene(id,(x,y)=>y>=208+(x>=528?96:0),480,208,516,208);
    const trace=run(2);
    assert.ok(trace.some(p=>p.attack));
    assert.equal(m.y,id==='boar'?304:208);
  }
});

test('On frozen stone a heavy charge takes longer to stop, bounded by walls',()=>{
  const distance=(zone,wall)=>{
    const {m,run}=scene('ibex',(x,y)=>y>=208||wall&&x>=576,480,208,544,208,zone);
    run(1.8);
    return m.x;
  };
  assert.ok(distance('frost',false)>distance('valley',false)+10);
  assert.ok(distance('frost',true)<=564);
});

test('A walker abandons a visible but unreachable high target instead of attacking below it',()=>{
  const {m,run}=scene('hedgehog',(x,y)=>y>=208,480,208,560,144);
  const trace=run(4.5);
  assert.ok(trace.every(p=>!p.attack&&!p.tell));
  assert.ok(m.x<510);
});

test('A mole hearing digging below a shelf reaches the lower floor via the open side',()=>{
  const {m,run}=scene('mole',(x,y)=>y>=256 ||
    (x>=448 && y===208),
    480,208,512,256);
  m.heard={x:512,y:256,until:1.8};
  const trace=run(4.8);
  assert.ok(trace.some(p=>p.x<=436 && p.y>208));
  assert.ok(m.y===256 && m.x>=480,JSON.stringify([m.x,m.y]));
});

test('Flight cannot squeeze a 17 px body through a one-block opening',()=>{
  const {g,m,run}=scene('wasp',()=>false,480,176,608,208);
  run(.1);
  for(let y=0;y<640;y+=16) if(y!==160)
    assert.ok(place(g.grid,544,y,'stone','front',g.map.baseAt).ok);
  const trace=run(6);
  assert.ok(trace.every(p=>p.x<=532 && !p.attack));
  assert.ok(m.x<520);
});

test('Only crawlers follow a ceiling and fall when its blocks are removed',()=>{
  for (const id of ['snail','centipede','hedgehog']) {
    const {g,m,run}=scene(id,(x,y)=>y>=320,480,161,576,176);
    for(let x=448;x<=608;x+=16)
      assert.ok(place(g.grid,x,128,'stone','front',g.map.baseAt).ok);
    const trace=run(1);
    if(id==='hedgehog') { assert.equal(m.y,320); continue; }
    assert.ok(trace.every(p=>p.y===161) && m.x>500,id);
    for(let x=448;x<=608;x+=16)
      assert.ok(mine(g.grid,x,128,'front',g.map.baseAt).ok);
    run(1);
    assert.equal(m.y,320);
  }
});
