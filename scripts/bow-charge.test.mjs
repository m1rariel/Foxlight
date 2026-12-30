import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, STEP } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { addStock, removeStock, stockCount } from '../game/inventory.js';
import { editPack } from '../game/pack-controls.js';
import { bowTool, selectedBow, durability } from '../game/bow.js';

const run=(g,n,input={})=>{for(let i=0;i<n;i++)tick(g,STEP,input);};
function wear(g,item,slot) {
  const app={};
  editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
  assert.equal(editPack(g,app,'wear:'+slot),true);
}
function equip(g) {
  addStock(g,'bow',1);addStock(g,'arrow',12);addStock(g,'poisonArrow',3);
  wear(g,'sword','mainHand');wear(g,'bow','offHand');
  assert.equal(g.h.tool,bowTool);
}
function world() {
  const g=createGame();
  g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
  Object.assign(g.h,{x:1000,y:208,grounded:true,face:1});
  equip(g);
  const m=creature('boar',1120,208,'valley',g);
  // Existing frozen-target fixture, as in sword/loadout tests. Keep the
  // approved health pool; isolate weapon damage from movement and retaliation.
  m.freeze=60;g.slimes=[m];g.combatSeed=1;
  return {g,target:m,aim:{x:1120,y:192},hp:()=>m.hp};
}
function arena() {
  const g=createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:9});
  equip(g);
  const portal=g.gates.find(p=>p.biome==='valley');
  g.miniWins.add('valley');
  Object.assign(g.h,{x:portal.x,y:portal.y,grounded:true});
  tick(g,STEP,{use:true,press:true});
  const move=x=>{
    for(let frame=0;frame<500 && Math.abs(g.expedition.x-x)>1.3;frame++)
      tick(g,STEP,{right:g.expedition.x<x,left:g.expedition.x>x});
    assert.ok(Math.abs(g.expedition.x-x)<2);
  };
  move(-96);tick(g,STEP,{use:true,press:true});move(-24);
  while(g.expedition.boss.intro>0)tick(g,STEP);
  assert.equal(g.expedition.boss.hp,320);
  return {g,target:g.expedition.boss,aim:{x:386,y:192},hp:()=>g.expedition.boss.hp};
}
function reserves(g) {
  return {arrows:stockCount(g,'arrow'),poison:stockCount(g,'poisonArrow'),
    stamina:g.h.stamina,wear:durability(selectedBow(g))};
}
function charge(g,frames=84,aim) {
  run(g,frames,{charge:true});
  tick(g,STEP,aim?{bowAim:aim}:{});
}

for(const [name,make] of [['world',world],['arena',arena]]) {
  test(name+': 0.7-second G release fires one ordinary arrow for two stamina and double damage',()=>{
    for(const aimed of [false,true]) {
      const {g,hp,aim}=make(),before=hp(),stock=reserves(g);
      run(g,84,{charge:true});
      assert.deepEqual(reserves(g),stock,'Holding G spends nothing before release');
      tick(g,STEP,aimed?{bowAim:aim}:{});
      assert.deepEqual(reserves(g),{...stock,arrows:stock.arrows-1,stamina:3,wear:99});
      run(g,90);
      assert.equal(hp(),before-20);
      assert.equal(g.h.action,null,'The bow special must not turn into a sword swing');
      assert.equal(stockCount(g,'arrow'),stock.arrows-1,'One release fires exactly once');
    }
    const ordinary=make(),before=ordinary.hp();
    tick(ordinary.g,STEP,{cast:{kind:'arrow',...ordinary.aim}});run(ordinary.g,90);
    assert.equal(ordinary.hp(),before-10);
    assert.equal(ordinary.g.h.stamina,5);
  });

  test(name+': releasing before 0.7 seconds cancels without spending stock or durability',()=>{
    const {g,hp,aim}=make(),before=hp(),stock=reserves(g);
    charge(g,83,aim);run(g,90);
    assert.equal(hp(),before);
    assert.deepEqual(reserves(g),stock);
    assert.equal(g.h.action,null);
  });

  test(name+': a charged miss consumes its shot but never damages the target',()=>{
    const {g,hp}=make(),before=hp(),stock=reserves(g);
    const aim=name==='world'?{x:g.h.x,y:g.h.y-140}:{x:256+g.expedition.x,y:30};
    charge(g,84,aim);
    assert.equal(g.h.stamina,stock.stamina-2);
    assert.equal(stockCount(g,'arrow'),stock.arrows-1);
    assert.equal(durability(selectedBow(g)),stock.wear-1);
    run(g,150);assert.equal(hp(),before);
  });

  test(name+': missing ordinary arrow, exhausted bow and insufficient stamina refuse the special atomically',()=>{
    for(const reason of ['arrows','broken','stamina']) {
      const {g,hp,aim}=make(),before=hp();
      if(reason==='arrows')removeStock(g,'arrow',stockCount(g,'arrow'));
      if(reason==='broken')selectedBow(g).durability=0;
      if(reason==='stamina'){g.h.stamina=1;g.h.staminaRecovery=-.8;}
      const stock=reserves(g);
      charge(g,84,aim);
      assert.deepEqual(reserves(g),stock,reason);
      run(g,50);assert.equal(hp(),before,reason);
      assert.equal(stockCount(g,'poisonArrow'),stock.poison,'G cannot silently substitute a poison arrow');
      assert.equal(g.h.action,null);
    }
  });

  test(name+': switching the active weapon cancels a prepared bow shot, then the current weapon gets its own special',()=>{
    const {g,hp,aim}=make(),before=hp(),stock=reserves(g);
    run(g,84,{charge:true});
    editPack(g,{},'wear:mainHand',true);assert.equal(g.h.tool,0);
    tick(g,STEP,{});
    assert.deepEqual(reserves(g),stock);
    assert.equal(g.h.action,null,'Changing weapons must discard the old prepared shot');
    if(name==='arena') {
      const hp=g.h.hp;
      for(let frame=0;frame<500 && g.h.hp===hp;frame++)tick(g,STEP,{});
      assert.ok(g.h.hp<hp,'Wait for the real boss strike before preparing the second shot');
    }
    editPack(g,{},'wear:offHand',true);assert.equal(g.h.tool,bowTool);
    charge(g,84,aim);run(g,90);
    assert.equal(hp(),before-20);
    assert.equal(stockCount(g,'arrow'),stock.arrows-1);
    assert.equal(durability(selectedBow(g)),99);
  });

  test(name+': Z, Z, V is two ordinary hits followed by a poisoned hit and its delayed damage',()=>{
    const {g,hp,aim}=make(),before=hp(),stock=reserves(g);
    tick(g,STEP,{cast:{kind:'arrow',...aim}});run(g,60);
    assert.equal(hp(),before-10);
    tick(g,STEP,{cast:{kind:'arrow',...aim}});run(g,60);
    assert.equal(hp(),before-20);
    tick(g,STEP,{cast:{kind:'poisonArrow',...aim}});run(g,60);
    assert.equal(hp(),before-30);
    run(g,120);
    assert.equal(hp(),before-40);
    assert.equal(stockCount(g,'arrow'),stock.arrows-2);
    assert.equal(stockCount(g,'poisonArrow'),stock.poison-1);
    assert.equal(durability(selectedBow(g)),97);
    assert.equal(g.h.stamina,5);
  });
}

test('returning to the sword restores its charged melee special and leaves arrows untouched',()=>{
  const {g,target,hp}=world();
  target.x=1040;
  editPack(g,{},'wear:mainHand',true);assert.equal(g.h.tool,0);
  const before=hp(),stock=reserves(g);
  run(g,84,{charge:true});tick(g,STEP,{});run(g,24);
  assert.equal(hp(),before-22);
  assert.equal(stockCount(g,'arrow'),stock.arrows);
  assert.equal(stockCount(g,'poisonArrow'),stock.poison);
  assert.equal(durability(selectedBow(g)),100);
  assert.equal(g.h.stamina,3);
});

test('the actual boss strike cancels a fully prepared bow charge without consuming its resources',()=>{
  const {g,hp,aim}=arena(),before=hp(),health=g.h.hp,stock=reserves(g);
  run(g,84,{charge:true});
  assert.deepEqual(reserves(g),stock);
  for(let frame=0;frame<150 && g.h.hp===health;frame++)tick(g,STEP,{charge:true});
  assert.ok(g.h.hp<health,'A boss attack must really hit during the held charge');
  run(g,30,{charge:true});
  tick(g,STEP,{bowAim:aim});run(g,40);
  assert.deepEqual(reserves(g),stock);
  assert.equal(hp(),before);
});

test('a target at 320 is beyond an ordinary arrow but within a charged shot, while 500 is out of reach',()=>{
  for(const [charged,distance,damage] of [[false,320,0],[true,320,20],[true,500,0]]) {
    const {g,target,hp}=world();target.x=g.h.x+distance;
    const aim={x:target.x,y:192},before=hp();
    if(charged)charge(g,84,aim);
    else tick(g,STEP,{cast:{kind:'arrow',...aim}});
    run(g,220);
    assert.equal(hp(),before-damage,JSON.stringify({charged,distance}));
    assert.equal(stockCount(g,'arrow'),11);
    assert.equal(durability(selectedBow(g)),99);
  }
});

test('projectiles actually travel 240 pixels ordinarily and 480 when charged before expiring',()=>{
  for(const charged of [false,true]) {
    const {g}=world();g.slimes=[];
    const origin=g.h.x,aim={x:origin+600,y:192};
    if(charged)charge(g,84,aim);
    else tick(g,STEP,{cast:{kind:'arrow',...aim}});
    assert.equal(g.sparks.length,1);
    const projectile=g.sparks[0];
    run(g,220);
    assert.equal(g.sparks.length,0);
    assert.ok(Math.abs(projectile.x-origin-(charged?480:240))<1e-6);
  }
});
