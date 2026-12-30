import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, tick, STEP} from '../game/world.js';
import {creature} from '../game/encounters.js';
import {dropAhead, mobSupported} from '../game/mob-navigation.js';
import {solid} from '../game/terrain.js';

function ledge(id,zone,x,heroX) {
  const g=createGame();
  g.map={...g.map,ground:()=>208,baseAt:(x,y)=>y>=208&&(x!==560||y>=240)?'stone':null};
  Object.assign(g.h,{x:heroX,y:208,grounded:true});
  const m=creature(id,x,208,zone);
  g.slimes=[m];
  if(id==='mimic')m.awake=true;
  return {g,m};
}

for(const [id,zone,key] of [
  ['mimic','desert','mimicMove'],['hound','desert','houndMove'],
  ['leopard','frost','hunterMove'],['centipede','frost','hunterMove'],
  ['snail','mushroom','canopyMove'],['scarab','desert','ruinsMove'],
])test(id+' uses its own tell with only one foot on the ledge',()=>{
  for(const [x,hero] of [[562,536],[574,600]]) {
    const {g,m}=ledge(id,zone,x,hero);
    assert.equal(!!solid(g,m.x,m.y+1),false);
    tick(g,STEP);
    assert.ok(m.grounded && m.warning);
    assert.ok(m.ai[key],JSON.stringify(m.ai));
  }
});

test('Mimic ends a jump on a supported edge over an empty centre cell',()=>{
  const {g,m}=ledge('mimic','desert',520,562);
  m.ai={state:'idle',time:0,phase:1,cycle:1};
  let airborne=false,landed=false;
  for(let i=0;i<210;i++) {
    tick(g,STEP);
    if(m.ai.mimicMove!=='jump')continue;
    if(m.attacking && !m.grounded)airborne=true;
    if(airborne && m.grounded && !solid(g,m.x,m.y+1))landed=true;
    if(landed && m.ai.state==='recover')return;
  }
  assert.fail(JSON.stringify({airborne,landed,state:m.ai.state,x:m.x,y:m.y}));
});

for(const [id,zone] of [['leopard','frost'],['centipede','frost'],['snail','mushroom'],['mimic','desert']])
  test(id+' can attack along the top of a one-way platform by day and night',()=>{
    for(const clock of [224,64]) {
      const {g,m}=ledge(id,zone,516,562);
      g.clock=clock;
      g.map.baseAt=(_,y)=>y===208?'platform':y>=288?'stone':null;
      const before=JSON.stringify(g.grid);
      let signal=false;
      for(let i=0;i<720 && g.h.hp===100;i++) {
        tick(g,STEP);
        signal ||= m.warning;
        assert.ok(m.y<=208,'fell through the platform');
      }
      assert.ok(signal);
      assert.ok(g.h.hp<100,'out of reach at '+m.x+' on clock '+clock);
      assert.equal(JSON.stringify(g.grid),before);
    }
  });

test('a leopard can land over a gap if either foot reaches a ledge',()=>{
  const {g,m}=ledge('leopard','frost',516,562);
  tick(g,STEP);
  assert.equal(m.ai.hunterMove,'leap');
  for(let i=0;i<360 && g.h.hp===100;i++)tick(g,STEP);
  assert.ok(g.h.hp<100);
});

test('a rising slope without a filler block is not a pit at its lower lip',()=>{
  for(const dir of [1,-1]) {
    const g=createGame(),x=dir>0?516:556;
    g.map={...g.map,baseAt:(left,y)=>{
      if(left===528)return y===192?(dir>0?'slopeRight':'slopeLeft'):null;
      return y>=((left<528)===(dir>0)?208:192)?'stone':null;
    }};
    const m=creature('hedgehog',x,208,'valley');
    assert.ok(mobSupported(g,m));
    assert.equal(dropAhead(g,m,dir),false);
    m.x+=6*dir;m.y-=6;
    assert.ok(mobSupported(g,m));
    assert.equal(dropAhead(g,m,dir),false);
  }
});
