import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, promptFor, STEP, tick } from '../game/world.js';
import { selectSlot } from '../game/pack-controls.js';
import { drawBiomes } from '../game/biome-surface.js';
import { paintGrove, paintObjects } from '../game/props.js';
import { c, Screen } from '../game/art.js';
import { addStock, bindQuick, removeStock, stockCount, stockRoom } from '../game/inventory.js';

const world=(seed,generatorVersion=6,size='small')=>createGame(undefined,'fox',{seed,generatorVersion,size});
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));

test('#499 · a camera above or below the valley skips the grove, ledges, ore and crops',()=>{
  const g=createGame();
  g.crops=[12,10,12];
  g.cropKinds=['mint','crop','mint'];
  for(const offsetY of [-500,700]){
    const b={w:512,h:288,offsetY};
    for(const name of ['blit','r','p','oval','stamp','poly','line','star'])
      b[name]=()=>assert.fail('hidden '+name);
    for(let cam=-600;cam<=1600;cam+=400){
      paintGrove(b,g,cam);
      paintObjects(b,g,cam);
    }
  }
  const b=new Screen();
  paintGrove(b,g,0);
  assert.ok(b.data.some(Boolean));
  b.data.fill(0);
  paintObjects(b,g,0);
  assert.ok(b.data.some(Boolean));
});
function swing(g,tool=2) {
  g.h.tool=tool;
  tick(g,STEP,{press:true,attack:true});
  for (let i=0;i<90;i++) tick(g,STEP);
}

test('Every valley tree, both forest palettes, every crown and legacy woodland yield wood once',()=>{
  const seen=new Set();
  for (const g of [createGame(),world(147,1),world(147,2),...Array.from({length:36},(_,i)=>world(i,3))]) {
    const save=snapshot(g);
    for(const n of g.nodes) {
      if(n.kind!=='tree') continue;
      const key=n.style==='woodland' ? g.mapSpec.generatorVersion+'/'+n.style+n.variant :
        ['jungle','mushroom'].includes(n.style) ? n.style+n.variant : 'valley'+n.x;
      if(seen.has(key)) continue;
      seen.add(key);
      const play=createGame({...save,x:Math.min(g.map.east-12,n.x),y:n.y,slimes:save.slimes.map(()=>24)});
      assert.equal(promptFor(play,2)?.x,n.x,key);
      swing(play); swing(play);
      assert.equal(play.bag[2],0,key);
      swing(play);
      assert.equal(play.bag[2],1,key);
      const next=reload(play);
      assert.equal(next.pack.cells.find(c=>c?.item==='wood').species,n.style??'valley',key);
      assert.ok(next.nodes.find(t=>t.x===n.x).respawn>51,key);
      swing(next);
      assert.equal(next.bag[2],1,key);
    }
  }
  assert.equal(seen.size,31+7*2+24*2);
});

test('Original timers survive old saves and a felled tree regrows after its remaining time',()=>{
  const save=snapshot(world(147));
  delete save.treeTimers;
  assert.equal(save.timers.length,19);
  save.timers[0]=23;
  save.timers[9]=18;
  const g=createGame({...save,x:1796,y:160});
  assert.deepEqual(snapshot(g).timers,save.timers);
  swing(g); swing(g); swing(g);
  const next=reload(g);
  const tree=next.nodes.find(n=>n.x===1796);
  assert.ok(tree.respawn>51);
  for(let i=0;i<52/STEP;i++) tick(next,STEP);
  assert.equal(tree.respawn,0);
  assert.equal(tree.hp,3);
  assert.equal(promptFor(next,2)?.x,1796);
});

test('A tree waits on its last hit until its wood can enter storage',()=>{
  const g=createGame();
  const tree=g.nodes.find(n=>n.kind==='tree');
  Object.assign(g.h,{x:tree.x,y:tree.y});
  for(const slime of g.slimes) slime.respawn=24;
  addStock(g,'wood',999);
  addStock(g,'stone',stockRoom(g,'stone'));
  swing(g); swing(g); swing(g);
  assert.equal(tree.hp,1);
  assert.equal(tree.respawn,0);
  assert.equal(stockCount(g,'wood'),999);
  assert.equal(g.professions.woodcutting.xp,0);

  const next=reload(g);
  assert.equal(next.nodes.find(n=>n.x===tree.x).hp,1);
  removeStock(next,'stone',999);
  swing(next);
  assert.ok(next.nodes.find(n=>n.x===tree.x).respawn>51);
  assert.equal(stockCount(next,'wood'),1000);
  assert.equal(next.professions.woodcutting.xp,5);
});

test('Surface trunks have exactly one live node and disappear after a cut on every map size',()=>{
  for (const size of ['small','medium','large']) for (const seed of [0,147,999999]) {
    const g=world(seed,6,size), b=new Screen(9216,384);
    const trees=g.nodes.filter(n=>n.style);
    function positions(play) {
      const xs=[];
      b.blit=(sprite,x)=>{
        if(sprite.w===104 || sprite.w%2 || sprite.data.includes(c('221d36')))
          xs.push(x+Math.floor(sprite.w/2)-4608);
      };
      paintGrove(b,play,-4608);
      drawBiomes(b,play,-4608);
      return xs.sort((a,b)=>a-b);
    }
    const xs=trees.map(n=>n.x).sort((a,b)=>a-b);
    assert.deepEqual(positions(g),xs);
    for(const style of ['jungle','mushroom']) {
      const group=trees.filter(n=>n.style===style);
      assert.ok(group.length>=5);
      for(const [i,n] of group.entries()) {
        assert.equal(g.map.biomeAt(n.x,0),style);
        if(i) assert.ok(Math.abs(n.x-group[i-1].x)>=192);
      }
    }
    for(const tree of trees) tree.respawn=30;
    assert.deepEqual(positions(reload(g)),[]);
  }
});

test('Legacy woodland roots reach the lower step on both sides of the trunk',()=>{
  for (const version of [1,2]) {
    const g=world(0,version);
    let checked=0;
    paintGrove({w:512,blit(image,x,y){
      if(x+Math.floor(image.w/2)!==256) return;
      for(let dx=-16;dx<=16;dx++) {
        const col=Math.floor(image.w/2)+dx;
        let row=image.h-1;
        while(row>=0 && !image.data[row*image.w+col]) row--;
        if(row<image.h-8) continue;
        assert.ok(y+row+1>=g.map.ground(-8232+dx));
        checked++;
      }
    }},g,-8232-256);
    assert.ok(checked>12);
  }
});

test('each saved strike survives reload up to a single harvest and profession reward',()=>{
  for(const initial of [createGame(),world(147,6),world(147,9)]) {
    const targets=[390,447];
    if(initial.mapSpec) targets.push(1796,initial.nodes.find(n=>n.style==='jungle').x);
    for(const x of targets) {
      let g=reload(initial);
      const n=g.nodes.find(t=>t.x===x), tree=n.kind==='tree';
      const item=tree?'wood':'stone',job=tree?'woodcutting':'mining';
      Object.assign(g.h,{x,y:n.y});
      if (initial.mapSpec?.generatorVersion>=7 && tree && n.style) {
        const axe=n.style==='jungle'?'gearR072':'gearR068';
        assert.equal(addStock(g,axe,1),1);
        assert.ok(bindQuick(g,8,{slot:g.pack.cells.findIndex(c=>c?.item===axe)}));
        assert.ok(selectSlot(g,{},8));
      }
      const full=n.hp;
      for(let hit=1;hit<=full;hit++) {
        swing(g,tree?2:1);
        g=reload(g);
        const current=g.nodes.find(t=>t.x===x);
        if(hit<full) assert.equal(current.hp,full-hit,[x,hit].join('/'));
        assert.equal(current.respawn>0,hit===full);
        assert.equal(stockCount(g,item),hit===full?1:0);
        if(hit<full) assert.equal(g.professions[job].xp,0);
      }
      const xp=g.professions[job].xp;
      assert.equal(xp,5);
      assert.equal(snapshot(g).nodeHealth,undefined);
      swing(g,tree?2:1);
      assert.equal(g.professions[job].xp,xp);
      assert.equal(stockCount(g,item),1);
    }
  }
});

test('missing, corrupt and stale node health never weakens a different tree or a regrowing node',()=>{
  const g=createGame(),tree=g.nodes.find(n=>n.x===447);
  tree.hp=1;
  const save=snapshot(g);
  const [key]=Object.keys(save.nodeHealth);
  for(const hp of [0,-1,3,4,1.5,'1',true,{},null]) {
    const loaded=createGame({...save,nodeHealth:{[key]:hp}});
    assert.equal(loaded.nodes.find(n=>n.x===447).hp,3);
  }
  assert.equal(createGame({...save,nodeHealth:undefined}).nodes.find(n=>n.x===447).hp,3);
  save.timers[g.nodes.indexOf(tree)]=4;
  const loaded=createGame(save);
  assert.equal(loaded.nodes.find(n=>n.x===447).respawn,4);
  assert.equal(snapshot(loaded).nodeHealth,undefined);
  assert.ok(loaded.nodes.every(n=>n.hp===(n.kind==='tree'?3:2)));
});
