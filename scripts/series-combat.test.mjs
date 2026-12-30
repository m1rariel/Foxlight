import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { editPack } from '../game/pack-controls.js';
import { addStock } from '../game/inventory.js';
import { creature } from '../game/encounters.js';
import { swing } from '../game/sword.js';
import { bossX, restoreFight, tickArena } from '../game/boss-fight.js';

const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const item=n=>'gearR'+String(n).padStart(3,'0');
function wear(g,hand,id) {
  const app={mode:'pack'};
  if(id) {
    assert.equal(addStock(g,id,1),1);
    editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===id));
  }
  assert.equal(editPack(g,app,'wear:'+hand),true,app.packHint);
}
function scene(g) {
  g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
  Object.assign(g.h,{x:500,y:208,face:1,grounded:true});
  g.combatSeed=1;
  g.slimes=[];
  return g;
}
function attack(g,arena,gap) {
  const s={portal:{biome:'valley'},x:bossX-gap,y:0,vy:0,grounded:true};
  if(arena)restoreFight(s,{hp:180},g);
  else {
    const m=creature('boar',500+gap,208,'valley');
    m.freeze=5;
    g.slimes=[m];
  }
  const target=arena?s.boss:g.slimes[0],hp=target.hp;
  let frames=0;
  do {
    const input={slash:frames===0};
    if(arena)tickArena(g,s,input,STEP);
    else tick(g,STEP,input);
    assert.ok(++frames<120);
  } while(g.h.action);
  return {frames,power:(hp-target.hp)*1000+(target.swordRemainder??0)};
}
for(let tier=0;tier<5;tier++){
  const base=39+4*tier;
  for(const [offset,bonus,interval,force] of [[0,0,1,1],[2,16,1.25,1],[3,-8,.8,.8]]) {
    const id=item(base+offset);
    test(id+' — обе границы удара, темп и сила в мире и на арене, снятие и загрузка',()=>{
      const g=createGame(),power=[14,19,25,32,40][tier]*1000*force;
      wear(g,'mainHand',id);
      assert.equal(g.h.seriesWeapon.item,id);
      g.combatSeed=1;
      assert.equal(Math.round(swing(g,true).power*10000),Math.round(power*2.2));
      for(const arena of [false,true]){
        const reach=(arena?60:59)+bonus;
        const hit=attack(scene(reload(g)),arena,reach);
        const miss=attack(scene(reload(g)),arena,reach+1);
        assert.equal(hit.power,power);
        assert.equal(miss.power,0);
        assert.equal(miss.frames,Math.ceil(.455*interval/STEP));
        if(arena)assert.equal(hit.frames,miss.frames);
      }
      wear(g,'mainHand');
      assert.equal(g.h.seriesWeapon,undefined);
      assert.equal(reload(g).h.seriesWeapon,undefined);
      assert.equal(swing(g).power,1);
    });
  }
  const shield=item(base+1);
  test(shield+' — только успешный блок, обе руки после загрузки и снятия',()=>{
    const g=createGame();
    wear(g,'mainHand',item(base+2));
    wear(g,'offHand',shield);
    assert.equal(g.h.seriesShield.item,shield);
    function contact(world,dir,stamina,guard,jump=false){
      const h=scene(world).h;
      h.stamina=stamina;
      h.guardFlash=.14;
      const m=creature('slime',500+8*dir,208,'valley');
      if(jump)m.phase=.9;
      world.slimes=[m];
      tick(world,STEP,{guard});
      return [h.hp,h.stamina,Math.abs(h.knock),h.parryFlash>0];
    }
    const saved=reload(g);
    assert.equal(saved.h.seriesWeapon.item,item(base+2));
    assert.equal(saved.h.seriesShield.item,shield);
    assert.deepEqual(contact(saved,1,2,true),[98,0,155*((9-tier)/10),false]);
    assert.deepEqual(contact(reload(g),1,1,true),[94,0,155,false]);
    assert.deepEqual(contact(reload(g),-1,5,true),[94,5,155,false]);
    assert.deepEqual(contact(reload(g),1,5,false),[94,5,155,false]);
    assert.deepEqual(contact(reload(g),1,5,true,true),[100,3,0,true]);
    wear(g,'offHand');
    assert.equal(g.h.seriesShield,undefined);
    assert.equal(g.h.seriesWeapon.item,item(base+2));
    assert.deepEqual(contact(reload(g),1,5,true),[98,3,155,false]);
  });
}

test('Смена копья на кинжал в замахе действует со следующего удара',()=>{
  const g=scene(createGame());
  wear(g,'mainHand',item(57));
  const s={portal:{biome:'valley'},x:bossX-76,y:0,vy:0,grounded:true};
  restoreFight(s,{hp:180},g);
  tickArena(g,s,{slash:true},STEP);
  wear(g,'mainHand',item(42));
  for(let i=1;i<68;i++)tickArena(g,s,{},STEP);
  assert.equal(s.boss.hp,140);
  assert.equal(s.boss.swordRemainder,0);
  assert.ok(g.h.action);
  tickArena(g,s,{},STEP);
  assert.equal(g.h.action,null);
  tickArena(g,s,{slash:true},STEP);
  assert.equal(g.h.action.reach,-8);
  assert.equal(Math.round(g.h.action.power*1000),1232);
});

test('Щит уменьшает толчок снаряда без парирования и дополнительного снижения урона',()=>{
  const g=scene(createGame());
  wear(g,'offHand',item(56));
  g.enemyShots.push({x:503,y:192,vx:-1,vy:0,gravity:0,life:.3,kind:'bubble'});
  tick(g,STEP,{guard:true});
  assert.deepEqual([g.h.hp,g.h.stamina,g.h.knock,g.h.parryFlash],[96,3,-77.5,0]);
});

test('R057 — выбор меча во второй руке и возврат к копью после загрузки',()=>{
  const source=createGame();
  wear(source,'mainHand',item(57));
  const app={mode:'pack'};
  editPack(source,app,'cell:'+source.pack.cells.findIndex(c=>c?.item==='sword'));
  assert.ok(editPack(source,app,'wear:offHand'),app.packHint);
  for(const bound of [true,false]) for(const arena of [false,true]){
    const g=scene(reload(source));
    if(!bound)g.pack.quick.fill(null);
    editPack(g,app,'wear:offHand',true);
    assert.equal(g.h.tool,0);
    assert.deepEqual(attack(g,arena,68),{frames:Math.ceil(.455/STEP),power:0});
    g.h.comboLeft=0;
    editPack(g,app,'wear:mainHand',true);
    assert.equal(attack(scene(g),arena,68).power,40000);
  }
});

test('sword combo expires at exactly 96 steps both outdoors and in the arena',()=>{
  for(const arena of [true,false]) for(const delay of [95,96,97]) {
    const g=scene(createGame());
    const s={portal:{biome:'valley'},x:bossX-150,y:0,vy:0,grounded:true};
    if(arena) restoreFight(s,{hp:180},g);
    const step=input=>arena?tickArena(g,s,input,STEP):tick(g,STEP,input);
    step({slash:true});
    assert.equal(g.h.action.index,1);
    for(let i=0;g.h.action && i<120;i++) step({});
    assert.equal(g.h.comboLeft,.8);
    for(let i=1;i<delay;i++) step({});
    step({slash:true});
    assert.equal(g.h.action.index,delay<96?2:1,JSON.stringify({arena,delay}));
  }
});
