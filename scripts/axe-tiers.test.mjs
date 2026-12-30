import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick, promptFor } from '../game/world.js';
import { addStock, bindQuick, stockCount } from '../game/inventory.js';
import { selectSlot } from '../game/pack-controls.js';

const axes=['axe','gearR060','gearR064','gearR068','gearR072','gearR076'];
const minimum={valley:0,shade:0,green:1,maple:2,mushroom:3,jungle:4};
const names=['','медный','бронзовый','железный','стальной'];
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function choose(g,tier) {
  const item=axes[tier];
  if(!stockCount(g,item))assert.equal(addStock(g,item,1),1);
  assert.ok(bindQuick(g,8,{slot:g.pack.cells.findIndex(c=>c?.item===item)}));
  assert.ok(selectSlot(g,{},8));
}
function scene(style,tier,version=9) {
  const g=createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:version});
  choose(g,tier);
  // E belongs to the valley sign until its fight is won. The live sign
  // and a held left click are covered separately in series-tools.
  if(style==='maple')g.miniWins.add('valley');
  let tree;
  for(const candidate of g.nodes.filter(n=>n.kind==='tree' && (n.style??'valley')===style)){
    for(const offset of [0,-24,24,-36,36]){
      Object.assign(g.h,{x:candidate.x+offset,y:g.map.ground(candidate.x+offset),vx:0,vy:0,grounded:true});
      if(promptFor(g)?.entity===candidate && promptFor(g,2)?.entity===candidate){tree=candidate;break;}
    }
    if(tree)break;
  }
  assert.ok(tree,'real '+style+' tree reachable by E and attack');
  assert.equal(promptFor(g,2)?.x,tree.x);
  return {g,tree};
}
function idle(g,n=90){for(let i=0;i<n;i++)tick(g,STEP);}
function swing(g,use){tick(g,STEP,{press:true,...(use?{use:true}:{attack:true})});idle(g);}

for(const [style,min] of Object.entries(minimum))test('#575 · '+style+' checks six axes through E and attack',()=>{
  for(let tier=0;tier<axes.length;tier++)for(const use of [false,true]){
    const {g,tree}=scene(style,tier);
    const wood=stockCount(g,'wood'),xp=g.professions.woodcutting.xp;
    if(tier<min){
      assert.match(promptFor(g,2).label,new RegExp('Нужен '+names[min]+' топор'));
      for(let hit=0;hit<3;hit++)swing(g,use);
      assert.equal(tree.hp,3,`${style}/${tier}/${use}: locked tree health`);
      assert.equal(tree.respawn,0);
      assert.equal(stockCount(g,'wood'),wood);
      assert.equal(g.professions.woodcutting.xp,xp);
    }else{
      for(let hit=0;hit<3;hit++)swing(g,use);
      assert.ok(tree.respawn>0,`${style}/${tier}/${use}: harvested`);
      assert.equal(stockCount(g,'wood'),wood+1);
      assert.equal(g.pack.cells.filter(c=>c?.item==='wood'&&c.species===style).reduce((n,c)=>n+c.count,0),1,'harvested species');
      assert.ok(g.professions.woodcutting.xp>xp);
    }
  }
});

test('#575 · changing axe before contact cancels a locked species hit',()=>{
  for(const use of [false,true]){
    const {g,tree}=scene('jungle',4);
    tick(g,STEP,{press:true,...(use?{use:true}:{attack:true})});
    assert.ok(g.h.action);
    choose(g,0);idle(g);
    assert.equal(tree.hp,3);
    assert.equal(stockCount(g,'wood'),0);
    assert.equal(g.professions.woodcutting.xp,0);
  }
});

test('#575 · save/load preserves axe selection, tree health and gating',()=>{
  let {g,tree}=scene('jungle',4);
  swing(g,false);assert.equal(tree.hp,2);
  const x=tree.x;
  g=reload(g);tree=g.nodes.find(n=>n.kind==='tree'&&n.x===x);
  assert.equal(tree.hp,2);
  swing(g,true);assert.equal(tree.hp,1);
  choose(g,0);g=reload(g);tree=g.nodes.find(n=>n.kind==='tree'&&n.x===x);
  assert.match(promptFor(g,2).label,/Нужен стальной топор/);
  swing(g,false);assert.equal(tree.hp,1);
  assert.equal(stockCount(g,'wood'),0);
});

test('#575 · deep axe contacts every species faster than its minimum axe',()=>{
  for(const [style,min] of Object.entries(minimum)){
    const contact=tier=>{
      const {g,tree}=scene(style,tier);
      tick(g,STEP,{press:true,attack:true});
      let frames=1;
      while(tree.hp===3&&frames<90){tick(g,STEP);frames++;}
      assert.equal(tree.hp,2,style+' contact');return frames;
    };
    assert.ok(contact(5)<contact(min),style+' deep axe speed');
  }
});

test('#575 · pre-v7 worlds keep unrestricted starter axe harvesting',()=>{
  for(const style of ['green','maple','mushroom','jungle']){
    const {g,tree}=scene(style,0,6);
    for(let i=0;i<3;i++)swing(g,true);
    assert.ok(tree.respawn>0,style);
    assert.equal(stockCount(g,'wood'),1);
  }
});
