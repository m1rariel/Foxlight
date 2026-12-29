import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame,snapshot,tick,STEP } from '../game/world.js';
import { session } from '../game/session.js';
import { points,award,level } from '../game/progression.js';
import { talents,choose,buyTalent,hasTalent,chosen } from '../game/talents.js';
import { paths } from '../game/talent-menu.js';
import { width } from '../game/type.js';
import { names } from '../game/biomes.js';
import { bossNames } from '../game/gates.js';

const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function ready(species) {
  const g=createGame(undefined,species);
  g.used=g.lit=g.knowsSpark=true;
  award(g,'beacon');
  for(const id of Object.keys(names)){
    award(g,'biome',id);
    award(g,'mini',id);
  }
  for(let i=126;i<=137;i++)award(g,'room',i);
  for(const id of Object.keys(bossNames))award(g,'boss',id);
  assert.equal(level(g),30);
  return g;
}
test('prices, prerequisites and permanent purchases survive reload',()=>{
  const g=createGame();
  assert.equal(buyTalent(g,'build'),false);
  award(g,'beacon');
  assert.equal(buyTalent(g,'glow'),false);
  assert.equal(points(g),1);
  assert.equal(buyTalent(g,'build'),true);
  assert.equal(buyTalent(g,'reach'),false);
  assert.equal(choose(g,10,'a'),false);
  const full=ready('cat');
  for(const id of Object.keys(talents)){
    assert.ok(buyTalent(full,id));
    assert.ok(!buyTalent(full,id));
  }
  const next=reload(full);
  assert.equal(points(next),25);
  for(const id of Object.keys(talents))assert.ok(hasTalent(next.h,id));
});
for(const species of Object.keys(paths)) test(species+' keeps all eight combinations and cannot buy the other side',()=>{
  for(let mask=0;mask<8;mask++){
    const g=ready(species);
    for(const [i,rank] of [30,10,20].entries())assert.ok(choose(g,rank,mask>>i&1?'a':'b'));
    g.ultimateCooldown=17.5;
    const next=reload(g);
    assert.equal(next.ultimateCooldown,17.5);
    tick(next,STEP,{ultimate:true});
    assert.ok(next.ultimateCooldown<17.5 && next.ultimateCooldown>17.4);
    assert.equal(points(next),29);
    for(const [i,rank] of [30,10,20].entries()){
      assert.ok(chosen(next.h,rank,mask>>i&1?'a':'b'));
      assert.ok(!choose(next,rank,mask>>i&1?'b':'a'));
    }
  }
});
test('a malformed save cannot grant abilities of another species, unearned ranks or unspent points',()=>{
  const save=snapshot(ready('rabbit'));
  save.talents={species:'fox',choices:{10:'a',20:'b'},learned:['glow','glow','reach']};
  const next=createGame(save);
  assert.deepEqual(next.h.choices,{});
  assert.deepEqual(next.h.talents,[]);
  save.talents.species='rabbit';
  save.progression.events=[['beacon']];
  assert.deepEqual(createGame(save).h.choices,{});
});
test('all path descriptions fit their buttons',()=>{
  for(const line of Object.values(paths).flat(2))assert.ok(width(line)<=224,line);
});
test('Q menu needs confirmation, saves immediately and Enter activates only in play',()=>{
  for(const [w,h] of [[512,288],[640,360]]){
    const data=new Map([['foxlight.valley.v1',JSON.stringify(snapshot(ready('fox')))]]);
    const open=()=>session({storage:{probe(){},getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)},sound:{enable(){},play(){}}});
    const read=()=>JSON.parse(data.get('foxlight.valley.v1'));
    const s=open();
    let t=1;
    function click(x,y){
      s.frame(t+=20,w,h);
      s.pointerDown(0,x+(w-512)/2,y+(h-288)/2,false,false);
      s.release(0);
    }
    s.keyDown('KeyQ');
    click(256,249);
    assert.equal(s.status().mode,'talents');
    click(105,47);
    assert.equal(read().talents,undefined);
    click(330,255);
    assert.equal(read().progression.points,28);
    click(105,204);
    assert.deepEqual(read().talents.choices,{});
    click(330,255);
    assert.equal(read().talents.choices[30],'a');
    click(360,204);
    click(330,255);
    assert.equal(read().talents.choices[30],'a');
    const next=open();
    next.frame(1,w,h);
    next.keyDown('Enter');
    next.frame(51,w,h);
    assert.ok(read().talents.cooldown>29);
  }
});

test('every hero can confirm either column at each milestone through Q, with no charge',()=>{
  const key='foxlight.valley.v1';
  for(const species of Object.keys(paths))for(const side of ['a','b']){
    const data=new Map([[key,JSON.stringify(snapshot(ready(species)))]]);
    const s=session({storage:{probe(){},getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)},sound:{enable(){},play(){}}});
    let t=1;
    const click=(x,y)=>{
      s.frame(t+=20,512,288);
      s.pointerDown(0,x,y,false,false);
      s.release(0);
    };
    s.keyDown('KeyQ');
    click(256,249);
    for(const [index,rank] of [10,20,30].entries()){
      click(side==='a'?105:360,137+index*35);
      click(330,255);
      const save=JSON.parse(data.get(key));
      assert.equal(save.talents.choices[rank],side,species+' '+rank);
      assert.equal(save.progression.points,29);
    }
    const back=createGame(JSON.parse(data.get(key)));
    assert.equal(back.h.species,species);
    assert.deepEqual(back.h.choices,{10:side,20:side,30:side});
    assert.equal(back.ultimateCooldown,0);
  }
});
