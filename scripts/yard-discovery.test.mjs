import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, promptFor, snapshot } from '../game/world.js';
import { addStock, removeStock, stockCount } from '../game/inventory.js';
import { blocked } from '../game/terrain.js';
import { place } from '../game/grid.js';
import { Screen } from '../game/art.js';
import { drawYardSites, visitYard } from '../game/yard-discovery.js';
import { recipeHint } from '../game/recipe-discovery.js';
import { run, walk } from './material-route.mjs';

const world=()=>createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9});
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const points={
  R125:[68],R126:[90],R127:[616,752],R130:[-48],R131:[-952],R132:[-32],R133:[264],
};
function stand(g,x,y=g.map.ground(x)) {
  assert.equal(blocked(g,x,y),false,String(x));
  Object.assign(g.h,{x,y,grounded:true,vx:0,vy:0});
}
function target(g,id) {
  const p=promptFor(g);
  assert.equal(p?.type,'yard',id+' '+p?.type);
  assert.equal(p.entity.id,id);
  assert.ok(p.label && recipeHint(id));
  return p.entity;
}
function use(g,id) {
  target(g,id);
  run(g,1,{press:true,use:true});
  run(g,80);
}
function learned(g,...ids) {
  for(const id of ids) assert.ok(g.knownRecipes.has(id),id);
}

test('small/42 v9: village walk, show produce without payment, actual E and reload',()=>{
  let g=world();
  for(const [id,item] of [['R133','mint'],['R125','mint'],['R130','apple'],['R132','berry']]) {
    walk(g,points[id][0]);
    if(!stockCount(g,item)) {
      use(g,id);
      assert.ok(!g.knownRecipes.has(id));
      addStock(g,item,1);
    }
    const before=stockCount(g,item);
    use(g,id);
    learned(g,id);
    assert.equal(stockCount(g,item),before);
  }
  g=reload(g);
  learned(g,'R125','R130','R132','R133');
  assert.ok(!g.knownRecipes.has('R124'));
  stand(g,-952);
  use(g,'R131');
  assert.ok(!g.knownRecipes.has('R131'));
  addStock(g,'mushroom',1);
  use(g,'R131');
  learned(g,'R131');
  assert.equal(stockCount(g,'mushroom'),1);
});

test('small/42 v9: paid plans need two separate actions, a current quote and funds',()=>{
  let g=world();
  g.coins=10;
  stand(g,...points.R126);
  use(g,'R126');
  assert.equal(g.coins,10);
  g=reload(g);
  stand(g,...points.R126);
  use(g,'R126');
  assert.equal(g.coins,10);
  assert.match(target(g,'R126').label,/Купить/);
  use(g,'R126');
  learned(g,'R126');
  assert.equal(g.coins,4);
  learned(reload(g),'R126');
});

test('R126 requires six coins and rechecks the balance at confirmation',()=>{
  const g=world();
  stand(g,...points.R126);
  g.coins=6;
  use(g,'R126');
  g.coins=5;
  use(g,'R126');
  assert.equal(g.coins,5);
  assert.ok(!g.knownRecipes.has('R126'));
  g.coins=6;
  use(g,'R126');
  assert.equal(g.coins,6);
  use(g,'R126');
  assert.equal(g.coins,0);
  learned(reload(g),'R126');
});

test('small/42 v9: late movement, lost ingredient, blocked point, expired or replayed quote',()=>{
  const g=world();
  stand(g,68);
  addStock(g,'mint',1);
  const bowl=target(g,'R125');
  removeStock(g,'mint',1);
  assert.match(visitYard(g,bowl),/мяту/);
  addStock(g,'mint',1);
  stand(g,...points.R126);
  assert.match(visitYard(g,bowl),/ближе/);
  g.coins=6;
  const first=target(g,'R126');
  visitYard(g,first);
  visitYard(g,first);
  const stale=target(g,'R126');
  g.t+=5;
  visitYard(g,stale);
  assert.equal(g.coins,6);
  stand(g,68);
  place(g.grid,64,192,'stone','front',g.map.baseAt);
  assert.match(visitYard(g,bowl),/ближе/);
  assert.notEqual(promptFor(g)?.type,'yard');
  assert.ok(!g.knownRecipes.has('R125') && !g.knownRecipes.has('R126'));
});

test('small/42 v9: every new point draws locally and leaves old targets available',()=>{
  const g=world();
  for (const [id,[x,y=g.map.ground(x)]] of Object.entries(points)) {
    stand(g,x,y);
    target(g,id);
    const b=new Screen(11,48);
    b.offsetY=48-y;
    drawYardSites(b,g,x-5);
    assert.ok(b.data.filter(Boolean).length>25,id);
  }
  for(const [x,type] of [[80,'workshop'],[144,'carpenter'],[162,'workshop'],[109,'home'],
    [-250,'dyer'],[-236,'dyeBush'],[-194,'waypost'],[1058,'modelLadder'],[1082,'abandoned']]) {
    stand(g,x);
    assert.equal(promptFor(g)?.type,type,String(x));
  }
});

for (const size of ['small','medium','large']) test(size+'/42 v9: original prompts and both home approaches',()=>{
  const g=createGame(undefined,'fox',{size,seed:42,generatorVersion:9});
  for(const s of g.workshopSites) {
    stand(g,s.x,s.y);
    assert.equal(promptFor(g)?.entity,s,s.item);
  }
  for(const [x,type] of [[-250,'dyer'],[-236,'dyeBush'],[-194,'waypost'],[-184,'villager'],
    [144,'carpenter'],[179,'plant'],[201,'plant'],[223,'plant'],[823,'beacon'],
    [1058,'modelLadder'],[1082,'abandoned'],[g.recipeSites.cache.x,'blueprint']]) {
    stand(g,x,type==='blueprint'?g.recipeSites.cache.y:undefined);
    assert.equal(promptFor(g)?.type,type,String(x));
  }
  // At equal distances the original herbalist and carpenter win over home.
  for(const [left,right,type] of [[94.5,94.5,'workshop'],[94.75,126.25,'home'],
    [126.5,126.5,'carpenter'],[286,336,'fire']]) {
    for(const face of [-1,1]) {
      g.h.face=face;
      for(let i=0;i<=(right-left)*4;i++) {
        const x=face===1?left+i/4:right-i/4;
        stand(g,x);
        assert.equal(promptFor(g)?.type,type,String(x));
      }
    }
  }
  const caves=size==='medium'?{R127:[728,848]}:{};
  for(const [id,position] of Object.entries({...points,...caves})) {
    stand(g,...position);
    target(g,id);
  }
});

test('large/147 v9: crystal discovery fits below a narrow seam',()=>{
  const g=createGame(undefined,'fox',{size:'large',seed:147,generatorVersion:9});
  stand(g,-456,784);
  assert.equal(g.map.biomeAt(g.h.x,g.h.y),'crystal');
  use(g,'R127');
  learned(reload(g),'R127');
});
