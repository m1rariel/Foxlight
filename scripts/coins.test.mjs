import { renderer } from '../game/render.js';
import { createGrid, mine, place } from '../game/grid.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { text } from '../game/type.js';
import { hud } from '../game/ui.js';
import { interfaceLayer } from '../game/ui-scale.js';
import { createGame, snapshot, tick, STEP } from '../game/world.js';
import { expand, put } from '../game/backpack.js';
import { addStock, removeStock, stockCount, stockRoom } from '../game/inventory.js';

function win(g=createGame({...snapshot(createGame()),x:315,bag:[999,999,999,999]})) {
  for (let i=0;i<220;i++) tick(g,STEP,{attack:true,press:i===0});
  assert.equal(g.slimes.filter(m=>m.respawn>0).length,1);
  assert.equal(g.coinDrops.length,1);
  assert.equal(g.coins,0);
  return g;
}

function approach(g) {
  // A continuing combo slows movement. Assert pickup at the actual radius.
  const {x,amount}=g.coinDrops[0];
  assert.ok(amount===1 || amount===2);
  for (let i=0;i<65 && Math.abs(g.h.x-x)>18;i++) {
    assert.equal(g.coins,0);
    tick(g,STEP,{right:true});
  }
  assert.ok(Math.abs(g.h.x-x)<=18);
  assert.equal(g.coins,amount);
}

test('A defeated slime leaves one bundle until approached, across saves before and after pickup',()=>{
  const save = snapshot(win());
  const g = createGame(save);
  assert.equal(g.coinDrops.length,1);
  assert.equal(g.coins,0);
  approach(g);
  assert.deepEqual(g.coinDrops,[]);
  assert.equal(stockCount(g,'spark'),1000);
  assert.equal(save.coinDrops.length,1);
  const loaded = createGame(snapshot(g));
  for (let i=0;i<120;i++) tick(loaded,STEP,{left:true});
  assert.equal(loaded.coins,save.coinDrops[0].amount);
  assert.deepEqual(loaded.coinDrops,[]);
});

for (const capacity of [30,60]) test('Coin pickup with all '+capacity+' cells occupied leaves them intact',()=>{
  const g = win();
  // The current catalogue is smaller than the pack. Fill spare cells at the model boundary.
  if (capacity===60) g.pack=expand(g.pack);
  g.pack.cells.forEach((stack,i)=>{
    if (!stack) g.pack=put(g.pack,i,{item:'stone',count:1});
  });
  const before=structuredClone(g.pack);
  assert.equal(before.cells.filter(Boolean).length,capacity);
  approach(g);
  assert.deepEqual(g.pack,before);
  assert.equal(g.coinDrops.length,1);
  assert.equal(g.coinDrops[0].coin,false);
  assert.deepEqual(g.coinDrops[0].loot,[{item:'slimeGel',count:1}]);
  const paid=g.coins;
  removeStock(g,'stone',1,capacity-1);
  tick(g,STEP);
  assert.equal(stockCount(g,'slimeGel'),1);
  assert.equal(g.coins,paid);
  assert.deepEqual(g.coinDrops,[]);
});

test('A slime spark waits through reload after the coin is picked up with full storage',()=>{
  let g=createGame({...snapshot(createGame()),x:315});
  addStock(g,'spark',999);
  addStock(g,'stone',stockRoom(g,'stone'));
  win(g);
  assert.equal(g.coinDrops[0].spark,true);
  g=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  const reward=g.coinDrops[0].amount;
  approach(g);
  assert.equal(stockCount(g,'spark'),999);
  assert.equal(g.coinDrops.length,1);
  assert.equal(g.coinDrops[0].coin,false);
  assert.equal(g.coinDrops[0].spark,true);

  g=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  const [drop]=g.coinDrops;
  assert.equal(drop.coin,false);
  assert.equal(drop.spark,true);
  removeStock(g,'stone',999);
  Object.assign(g.h,{x:drop.x,y:drop.y});
  tick(g,STEP);
  assert.equal(g.coins,reward);
  assert.equal(stockCount(g,'spark'),1000);
  assert.deepEqual(g.coinDrops[0].loot,[{item:'slimeGel',count:1}]);
  removeStock(g,'stone',999);
  tick(g,STEP);
  assert.equal(stockCount(g,'slimeGel'),1);
  assert.equal(g.coins,reward);
  assert.deepEqual(g.coinDrops,[]);
});

test('Old and malformed wallet data cannot grant coins or invalid drops',()=>{
  const old=snapshot(createGame());
  assert.equal(old.coins,undefined);
  assert.equal(old.coinDrops,undefined);
  for (const coins of [-1,1.1,'2',Infinity,2**53]) {
    const g=createGame({...old,coins,coinDrops:[null,{}, {x:0,y:Infinity},{x:1e10,y:208}]});
    assert.equal(g.coins,0);
    assert.deepEqual(g.coinDrops,[]);
  }
});

test('wallet keeps wide balances inside its border on every UI scale',()=>{
  const g=createGame();
  for(const scale of [100,90,80])for(const coins of [0,999,999999999999999,8999999999999999,Number.MAX_SAFE_INTEGER]){
    g.coins=coins;
    const screen=new Screen(513,291),app={mode:'pack',scale,px:-1,py:-1,hits:[]};
    interfaceLayer()(screen,app,b=>{
      hud(b,g,0,app);
      const x=Math.floor((b.w-476)/2)+112,y=Math.floor((b.h-265)/2)+11;
      const expected=new Screen(b.w,b.h);
      expected.textX=b.textX;expected.textY=b.textY;
      text(expected,coins,x+48,y+14,'ffcb62',.5);
      const border=c('624654');
      for(let j=13;j<=22;j++){
        const row=(y+j)*b.w;
        const left=b.data.indexOf(border,row+x-2);
        const right=b.data.lastIndexOf(border,row+x+97);
        assert.ok(left<=row+x && right>=row+x+95);
        for(let i=row+x-2;i<=row+x+97;i++)if(expected.data[i]){
          assert.ok(i>left && i<right);
          assert.equal(b.data[i],expected.data[i]);
        }
      }
    });
    assert.equal(g.coins,coins);
  }
});

test('#464 · неподвижная награда реагирует на замену опоры и подбирается после загрузки', () => {
  const g=createGame();
  g.coinDrops=[{x:408,y:208,vy:0,amount:6}];
  const [drop]=g.coinDrops;
  const advance=n=>{ for(let i=0;i<n;i++) tick(g,STEP,{}); };
  advance(3);
  assert.equal(drop.y,208);
  assert.ok(place(g.grid,400,192,'stone','front',g.map.baseAt).ok);
  advance(3);
  assert.equal(drop.y,192);
  assert.ok(mine(g.grid,400,192,'front',g.map.baseAt).ok);
  advance(1);
  assert.ok(drop.vy>0);
  advance(40);
  assert.equal(drop.y,208);
  assert.ok(mine(g.grid,400,208,'front',g.map.baseAt).ok);
  advance(40);
  assert.equal(drop.y,224);
  g.grid=createGrid();
  advance(3);
  assert.equal(drop.y,208);
  const loaded=createGame(snapshot(g));
  tick(loaded,STEP,{});
  assert.deepEqual(loaded.coinDrops,[drop]);
  loaded.h.x=drop.x;
  tick(loaded,STEP,{});
  assert.equal(loaded.coins,6);
  assert.deepEqual(loaded.coinDrops,[]);
});

test('#465 · награды за экраном пропускаются с учётом высоты камеры и значка', () => {
  const g=createGame(), app={mode:'play'}, draw=renderer();
  g.h.y=480;
  draw(g,app,512,288);
  assert.notEqual(app.viewTop,0);
  const drawn=new Set();
  g.coinDrops=[-50,-8,-6,0,287,306,307,390].map(row=>({
    x:app.cam+100,y:row+5-app.viewTop,vy:0,amount:18,
    get treasure(){ drawn.add(row); return 'springBoots'; },
  }));
  draw(g,app,512,288);
  assert.deepEqual([...drawn],[-6,0,287,306]);
});
