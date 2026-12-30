import {series} from '../game/series.js';
import {counter,miniCounter} from './arena-tactics.mjs';
import { hold } from './held-material.mjs';
import assert from 'node:assert/strict';
import { createGame, promptFor, snapshot, tick, STEP } from '../game/world.js';
import { CELL, materialAt } from '../game/grid.js';
import { BEACON } from '../game/valley.js';
import { selectSlot, editPack } from '../game/pack-controls.js';
import { logs, run, walk } from './material-route.mjs';

export const reloadFinale = g => createGame(JSON.parse(JSON.stringify(snapshot(g))));
export const pressE = g => tick(g,STEP,{press:true,use:true});

export function use(g,type) {
  assert.equal(promptFor(g)?.type,type);
  pressE(g);
  run(g,72);
}

export function lightBeacon(g) {
  walk(g,201);
  use(g,'plant');
  run(g,1160);
  use(g,'pick');
  logs(g,1);
  walk(g,390);
  use(g,'ore');
  use(g,'ore');
  const slime=g.slimes.find(m=>m.tutorial);
  for (let i=0;i<1800 && g.bag[3]===0 && g.h.hp>0;i++) {
    const dx=slime.x-g.h.x,distance=slime.hp>0?29:4;
    tick(g,STEP,{right:dx>distance,left:dx<-distance,slash:slime.hp>0,aim:slime.x,
      down:g.h.y<slime.y-24 && Math.abs(dx)<35,
      jump:g.h.grounded && Math.abs(dx)>43});
  }
  assert.deepEqual(g.bag.slice(),[1,1,1,1]);
  if (g.h.hp<50) {
    walk(g,109);
    use(g,'home');
  }
  walk(g,BEACON-24);
  use(g,'beacon');
  assert.ok(g.lit && g.knowsSpark);
  assert.deepEqual(g.bag.slice(),[0,0,0,0]);
}

export function clearMini(g,site) {
  assert.equal(promptFor(g)?.type,'miniSign');
  pressE(g);
  assert.equal(g.miniBoss?.biome,site.biome);
  for (let i=0;i<10800 && g.miniBoss;i++) {
    const m=g.miniBoss, dx=m.x-g.h.x;
    if(g.h.hp<45) {
      const slot=g.pack.cells.findIndex(c=>c?.item==='healingPotion');
      if(slot>=0) {
        const app={};
        editPack(g,app,'cell:'+slot);
        assert.ok(editPack(g,app,'consume'));
      }
    }
    run(g,1,miniCounter(g)??{left:dx<-28,right:dx>28,slash:true,aim:m.x});
  }
  assert.ok(g.miniWins.has(site.biome),JSON.stringify({site,hero:[g.h.x,g.h.y],boss:g.miniBoss?.hp}));
  run(g,96);
}

export function moveInArena(g,x,jump=false) {
  const room=g.expedition;
  for (let i=0;i<900 && Math.abs(room.x-x)>1.5;i++) {
    run(g,1,{left:room.x>x,right:room.x<x,jump:jump && room.grounded});
  }
  assert.ok(Math.abs(room.x-x)<=2,[room.portal.biome,room.x,x].join(' / '));
}

export function clearArena(g,gate) {
  assert.equal(promptFor(g)?.type,'portal');
  // Building the tower switches the active tool. Equip the packed sword again.
  const sword=g.pack.cells.findIndex(c=>series[c?.item]?.kind==='sword');
  if(sword>=0 && !g.h.seriesWeapon) {
    const app={};
    editPack(g,app,'cell:'+sword);
    assert.ok(editPack(g,app,'wear:mainHand'));
    assert.equal(g.h.seriesWeapon.kind,'sword');
  }
  pressE(g);
  assert.equal(g.expedition?.portal,gate);
  moveInArena(g,-96);
  pressE(g);
  assert.ok(g.expedition.boss);
  run(g,170);
  moveInArena(g,106);
  for (let i=0;i<24000 && g.expedition.boss;i++) run(g,1,counter(g));
  assert.ok(g.bossWins.has(gate.biome));
  assert.equal(g.expedition.boss,null);
  g=reloadFinale(g);
  moveInArena(g,-176,true);
  run(g,160);
  pressE(g);
  assert.ok(!g.expedition);
  return g;
}

export function reachSite(g,point) {
  for (let i=0;i<5000;i++) {
    const dx=point.x-g.h.x,dy=point.y-g.h.y,close=Math.abs(dx)<=14;
    if (close && Math.abs(dy)<=16 && g.h.grounded && !g.h.stun) return;
    run(g,1,{left:dx<-8,right:dx>8,jump:g.h.grounded && (!close || dy<-16),
      down:close && dy>16});
  }
  assert.fail([point.x,point.y,g.h.x,g.h.y].join(' / '));
}

export function playSurfacePair(g,site,gate) {
  reachSite(g,gate);
  assert.equal(promptFor(g)?.type,'portal');
  assert.match(promptFor(g)?.label,/мини-босса/);
  pressE(g);
  assert.ok(!g.expedition);
  reachSite(g,site);
  clearMini(g,site);
  reachSite(g,gate);
  return clearArena(g,gate);
}

export function towerColumn(g,site,gate) {
  const away=Math.sign(site.x-gate.x);
  let x=site.x;
  while (g.map.baseAt(x,site.y,'front')) x+=away*CELL;
  return x+away*CELL;
}

export function reachSky(g,site,gate,x) {
  assert.ok(selectSlot(g,{},1));
  while (g.h.y>site.y-CELL) {
    const next=g.h.y-CELL;
    hold(g,'dirt');
    run(g,1,{jump:true,block:{x,y:next,place:true,material:'dirt'}});
    for(let i=0;i<180 && (!g.h.grounded || g.h.action);i++) {
      const shift=x-g.h.x;
      run(g,1,{left:shift<-2,right:shift>2});
    }
    assert.equal(materialAt(g.grid,x,next,'front',g.map.baseAt),'dirt');
    assert.ok(g.h.grounded && g.h.y<=next,[x,g.h.x,next,g.h.y,g.h.hp].join(' / '));
  }
  reachSite(g,site);
  clearMini(g,site);
  reachSite(g,gate);
  return clearArena(g,gate);
}
