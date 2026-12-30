import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,snapshot,tick,STEP} from '../game/world.js';
import {reachDungeonRoom} from './dungeon-travel.mjs';
import {addStock,stockCount} from '../game/inventory.js';
import {editPack} from '../game/pack-controls.js';
import {JUMP_XP,MAX_XP} from '../game/professions.js';

const fresh=()=>createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:9});
const use={press:true,use:true};
const saved=g=>JSON.parse(JSON.stringify(snapshot(g)));
const reload=g=>createGame(saved(g));
function run(g,n,input){for(let i=0;i<n;i++)tick(g,STEP,input);}
function enter(g,p) {
  Object.assign(g.h,{x:p.x,y:p.y,grounded:true});
  tick(g,STEP,use);
  assert.equal(g.expedition?.portal,p);
}
function hall(color) {
  const g=fresh();
  g.forestWins=10;
  enter(g,color==='green'?g.greenPortal:g.gates.find(p=>p.color===color));
  reachDungeonRoom(g);
  return g;
}

test('#586 · walking and jumping earn practice, idle time and pushing against a wall do not',()=>{
  const g=fresh();
  enter(g,g.greenPortal);
  const a=g.professions.athletics;
  run(g,60,{left:true});
  assert.ok(a.xp>0);
  const atWall={...a};
  run(g,30,{left:true});
  run(g,30);
  assert.deepEqual(a,atWall);
  run(g,10,{jump:true});
  assert.equal(a.xp,atWall.xp+JUMP_XP);
  assert.deepEqual(reload(g).professions.athletics,a);
});

test('#586 · full purple route, subsequent hall movement, level cap and riding',()=>{
  const g=hall('purple'),a=g.professions.athletics;
  assert.ok(a.xp>0);
  const before=a.xp;
  run(g,30,{right:true});
  assert.equal(a.xp,before+1);
  a.xp=MAX_XP;a.carry=0;
  run(g,30,{left:true,jump:true});
  assert.deepEqual(a,{xp:MAX_XP,carry:0});
  const mine=fresh();
  const gate=mine.gates.find(p=>p.room===126);
  mine.expedition={portal:gate,x:0,y:0,vy:0,grounded:true,riding:true,cart:0,speed:0,direction:1};
  run(mine,60,{right:true,jump:true});
  assert.ok(mine.expedition.x>0);
  assert.deepEqual(mine.professions.athletics,{xp:0,carry:0});
});

for(const color of ['green','purple'])test('#589 · '+color+' hall jump keeps height and trajectory',()=>{
  const g=hall(color);
  run(g,25,{right:true});
  tick(g,STEP,{jump:true});
  let r;
  for(let i=0;i<85;i++){
    if([0,38,64].includes(i)){
      assert.ok(g.expedition.y<0);
      r=reload(g);
    }
    assert.equal(r.expedition.y,g.expedition.y);
    assert.equal(r.expedition.vy,g.expedition.vy);
    tick(r,STEP);
    tick(g,STEP);
  }
  assert.equal(g.expedition.y,0);
  const raw=saved(g);
  for(const y of [undefined,1,-500,'-10']){
    raw.greenPortal.inside.y=y;
    assert.equal(createGame(raw).expedition.y,0);
  }
});

function shoot(kind,charged=false) {
  const g=fresh(),app={};
  addStock(g,'bow',1);addStock(g,kind,1);
  editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item==='bow'));
  editPack(g,app,'wear:mainHand');
  g.miniWins.add('valley');
  enter(g,g.gates.find(p=>p.biome==='valley'));
  run(g,69,{right:true});tick(g,STEP,use);run(g,170);
  const aim={x:386,y:192};
  if(charged)run(g,90,{charge:true});
  tick(g,STEP,charged?{bowAim:aim}:{cast:{...aim,kind}});
  assert.equal(g.expedition.arrows?.length,1);
  return g;
}
for(const [kind,charged] of [['arrow',false],['poisonArrow',false],['arrow',true]]) {
  test('#588 · '+kind+' charged='+charged+' survives two saves without a second payment',()=>{
    const g=shoot(kind,charged);
    const r=reload(reload(g));
    assert.deepEqual(r.expedition.arrows,g.expedition.arrows);
    for(const w of [g,r]){
      run(w,210);
      assert.equal(stockCount(w,kind),0);
      assert.equal(w.pack.cells.find(c=>c?.item==='bow').durability,99);
      assert.equal(w.professions.combat.xp,1);
    }
    assert.equal(r.expedition.boss.hp,g.expedition.boss.hp);
    assert.equal(r.h.stamina,g.h.stamina);
  });
}
test('#588 · missing and malformed arrows cannot add damage',()=>{
  const raw=saved(shoot('arrow')),s=raw.greenPortal.inside;
  const shot=s.arrows?.[0];
  for(const arrows of [undefined,{},[null],...[{dx:0,dy:0},{power:30},{remaining:12},{kind:'ice'},{x:500},{y:-900},{fromShadow:true,power:3}].map(p=>[{...shot,...p}])]){
    s.arrows=arrows;
    const g=createGame(raw);
    assert.ok(g.expedition.boss);
    assert.ok(!g.expedition.arrows?.length);
  }
});

test('#586 · level five boosts dry running only, not takeoff, ice, a swing or lava',()=>{
  function speed(xp,room,x,y,input={},frames=1){
    const g=fresh();
    g.professions.athletics.xp=xp;
    enter(g,g.gates.find(p=>p.room===room));
    Object.assign(g.expedition,{x,y,grounded:true});
    run(g,frames,{right:true,...input});
    return Math.round(g.h.vx);
  }
  for(const xp of [0,40]){
    assert.equal(speed(xp,132,64,0),xp?154:140);
    assert.equal(speed(xp,132,64,0,{jump:true}),140);
    assert.equal(speed(xp,132,64,0,{slash:true},2),140);
    assert.equal(speed(xp,132,270,-32,{},60),189);
    assert.equal(speed(xp,137,512,80),140);
  }
});
