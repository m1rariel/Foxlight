import test from 'node:test';
import assert from 'node:assert/strict';
import {Screen} from '../game/art.js';
import {createGrid} from '../game/grid.js';
import {combatOptions} from '../game/combat-options.js';
import {createMiniBoss,tickMiniBoss} from '../game/mini-boss.js';
import {miniSky,miniStage,miniCut,miniTimeCost} from '../game/mini-stage.js';

const biomes=['valley','mushroom','desert','frost','jungle','crystal','depths','sky'];
const step=1/120;
function fight(biome) {
  const g={grid:createGrid(),map:{west:0,east:2000,top:0,bottom:600,ground:()=>208,
    baseAt:(x,y)=>y>=208?'stone':null},h:{x:620,y:208,hp:100,grounded:true}};
  g.miniBoss=createMiniBoss(g,{biome,x:620,y:208});
  return g;
}
for(const biome of biomes)test('#610 · '+biome+' uses five moves in live combat without forcing patterns',()=>{
  const seen=new Set(),specials=new Set();
  for(const style of ['camp','run','jump','press']) {
    const g=fight(biome),m=g.miniBoss;
    let last;
    for(let i=0;i<3600;i++) {
      if(style==='run')g.h.x=620+117*Math.sin(i/110);
      if(style==='jump'){
        g.h.y=208-42*Math.max(0,Math.sin(i/16));
        g.h.grounded=g.h.y===208;
      }
      if(style==='press')g.h.x=Math.max(460,Math.min(780,m.x-24));
      const before=m.phase;
      tickMiniBoss(g,step);
      if(before===m.phase || m.phase!=='warning')continue;
      const a=m.attack;
      assert.notEqual(a.kind,last);
      last=a.kind;
      seen.add(last);
      if(a.signature)specials.add(last);
    }
  }
  assert.equal(seen.size,5,[...seen].join(', '));
  assert.equal(specials.size,2);
});

test('#610 · blocking a burrow counts as a miss, the worm switches attacks',()=>{
  const g=fight('desert'),m=g.miniBoss;
  tickMiniBoss(g,.7);
  g.map.baseAt=(x,y)=>y>=208 || x===640?'stone':null;
  assert.equal(tickMiniBoss(g,1),false);
  assert.equal(m.read.turn,1);
  assert.ok(m.read.miss);
  tickMiniBoss(g,1.6);
  assert.equal(m.phase,'warning');
  assert.notEqual(m.attack.kind,'native');
});

test('#610 · short time cut spans the release only, stops on exit and preserves the attack clock',()=>{
  const g=fight('frost'),m=g.miniBoss;
  assert.equal(miniTimeCost(m),1);
  for(let i=0;i<1500 && !m.attack?.signature;i++) {
    assert.equal(miniTimeCost(m),1);
    tickMiniBoss(g,step);
  }
  assert.ok(m.attack.signature);
  assert.equal(miniTimeCost(m),1);
  tickMiniBoss(g,m.attack.warning-.04);
  assert.ok(miniTimeCost(m)>1);
  tickMiniBoss(g,.05);
  assert.equal(m.phase,'attack');
  assert.ok(miniTimeCost(m)>2 && miniTimeCost(m)<=2.35);
  assert.notEqual(miniCut(m).kick,0);
  tickMiniBoss(g,.14);
  assert.equal(miniTimeCost(m),1);
  g.h.x=m.arena.left-1;
  tickMiniBoss(g,step);
  assert.equal(miniCut(m),null);
  assert.equal(miniTimeCost(m),1);
});

test('#610 · eight distinct settings, stable paused frame, independent effect switches',()=>{
  const frames=new Set();
  for(const biome of biomes){
    const m={biome,x:600,y:208,hp:12,dir:1,phase:'attack',time:.025,attack:{signature:true,active:.6,warning:.7}};
    const paint=raw=>{
      const b=new Screen(320,220),options=combatOptions(raw),cut=miniCut(m);
      b.offsetY=-24;
      miniSky(b,m,440,cut,options);
      miniStage(b,m,440,cut,options);
      return b.data;
    };
    const normal=paint();
    assert.deepEqual(normal,paint());
    assert.notDeepEqual(normal,paint({flashes:false}));
    assert.notDeepEqual(normal,paint({particles:'off'}));
    assert.notDeepEqual(normal,paint({trails:false}));
    frames.add(normal[0]);
  }
  assert.equal(frames.size,8);
});
