// Reproduce the field approaches for the player's #208 checks.
// Run separately from unit tests. A different viewport or route can change spawns.
import assert from 'node:assert/strict';
import { characters } from '../game/characters.js';
import { createGame, tick, STEP } from '../game/world.js';
import { presets } from '../game/difficulty.js';
import { viewport } from '../game/viewport.js';
import { selectSlot } from '../game/pack-controls.js';

const routes=[
  [1,'jelly',-1,true],[999999,'snail',-1,true],[87,'mimic',1,true],
  [42,'scorpion',1],[42,'scarab',1],[42,'vulture',1],[42,'cobra',1],[0,'hound',1],
  [42,'golem',-1],[147,'leopard',-1],[198210,'owl',-1],[198210,'ibex',-1],
];
for(const [seed,id,direction,approach] of routes){
  const g=createGame(undefined,'fox',{size:'small',seed,generatorVersion:9},presets[0]);
  g.viewWidth=512;g.viewHeight=288;
  let stop=false,seen=false;
  for(let i=0;i<6300&&!g.respawn;i++){
    const actor=g.slimes.find(m=>m.id===id && (approach ? Math.abs(m.x-g.h.x)<150 :
      m.warning && Math.abs(m.x-g.h.x)<180 && Math.abs(m.y-g.h.y)<105));
    if(approach && actor && Math.abs(actor.x-g.h.x)<34)stop=true;
    if(actor?.warning){
      const view=viewport(g,g.viewWidth,g.viewHeight);
      assert.ok(actor.x>view.x && actor.x<view.x+view.width);
      assert.ok(actor.y>view.y && actor.y<view.y+view.height);
      if(id==='mimic'){
        assert.ok(actor.awake);
        assert.equal(actor.ai.mimicMove,'bite');
        assert.equal(actor.ruin,g.recipeSites.cache.x);
      }
      console.log({seed,id,step:i,seconds:+(i*STEP).toFixed(2),heroX:Math.round(g.h.x),
        mobX:Math.round(actor.x),mobY:Math.round(actor.y),hp:g.h.hp});
      seen=true;
      break;
    }
    // Pause for half a second on the western approach to meet the ibex.
    const wait=stop || (id==='ibex' && i>=3000 && i<3060);
    tick(g,STEP,{left:!wait&&direction<0,right:!wait&&direction>0,jump:!wait&&g.h.grounded});
  }
  assert.ok(seen,'No live warning from '+id+' on seed '+seed);
}

// The last two frost species need a cave. Centre the fox over a single
// column, descend with the starting pickaxe, then follow the cave east.
function iceCave(){
  const g=createGame(undefined,'fox',{size:'small',seed:0,generatorVersion:9},presets[0]);
  g.viewWidth=512;g.viewHeight=288;
  const x=-4424,waitSteps=180,signals=new Set();
  let step=0;
  function advance(input){
    tick(g,STEP,input);
    step++;
    assert.ok(g.h.hp>0 && !g.respawn,'Defeat before both ice cave warnings');
  }
  for(let i=0;i<9000;i++){
    const gap=x-g.h.x;
    if(Math.abs(gap)<1.5){
      for(let j=0;j<30;j++)advance();
      if(Math.abs(g.h.x-x)<2 && g.h.grounded)break;
    }
    advance({left:gap<0,right:gap>0,jump:Math.abs(gap)>12 && g.h.grounded});
  }
  assert.ok(Math.abs(g.h.x-x)<2 && g.h.grounded);
  assert.ok(selectSlot(g,{},1));
  let bottom;
  for(let i=0;i<7200 && signals.size<2;i++){
    for(const m of g.slimes){
      if(!['bat','centipede'].includes(m.id) || signals.has(m.id) || !m.warning ||
         Math.abs(m.x-g.h.x)>=220 || Math.abs(m.y-g.h.y)>=120)continue;
      const view=viewport(g,g.viewWidth,g.viewHeight);
      assert.ok(m.x>view.x && m.x<view.x+view.width && m.y>view.y && m.y<view.y+view.height);
      signals.add(m.id);
      console.log({seed:0,id:m.id,step,seconds:+(step*STEP).toFixed(2),
        heroX:Math.round(g.h.x),mobX:Math.round(m.x),mobY:Math.round(m.y),hp:g.h.hp});
    }
    if(g.h.y>=736)bottom??=i;
    if(bottom!==undefined && i<bottom+waitSteps)advance();
    else if(bottom!==undefined){
      if(i===bottom+waitSteps)assert.ok(selectSlot(g,{},0));
      // Keep walking through the jump instead of resuming the dig in midair.
      advance({right:true,jump:g.h.grounded});
    }
    else if(i%66===0 && g.h.grounded)advance({block:{x:x-8,y:g.h.y}});
    else advance();
  }
  assert.equal(signals.size,2);
}
iceCave();

// A live tutorial encounter. No spawns, health, drops, equipment or terrain
// are overridden. Expert lets the slime survive three ordinary hits.
for(const {id} of characters){
  const g=createGame(undefined,id,{size:'small',seed:42,generatorVersion:9},presets[2]);
  const m=g.slimes[0],hits=[];
  let start=false,parry=false;
  for(let frame=0;frame<620 && m.hp;frame++){
    const dx=m.x-g.h.x,hp=m.hp;
    if(dx<=48)start=true;
    const guard=!parry && hits.length===3 && m.attacking && Math.abs(dx)<32;
    tick(g,STEP,{right:dx>(start?27:48),left:dx< -25,
      jump:g.h.x>388 && g.h.x<420 && g.h.grounded,
      slash:start && hits.length<3,guard,special:parry});
    if(m.hp<hp)hits.push(hp-m.hp);
    if(g.sounds.includes('parry'))parry=true;
    g.sounds.length=0;
  }
  assert.deepEqual(hits,[10,11,15,9],id);
  assert.ok(parry && g.h.hp===100 && g.professions.combat.xp===4,id);
  assert.equal(g.toast,'Добивание');
  console.log('Expert ·',id,'· 3 hits, parry, finisher ·',g.h.hp,'HP');
}
