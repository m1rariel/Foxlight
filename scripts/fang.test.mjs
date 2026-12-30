import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,STEP,tick,snapshot} from '../game/world.js';
import {creature} from '../game/encounters.js';
import {editPack,selectSlot} from '../game/pack-controls.js';
import {deposit,take} from '../game/chest-transfer.js';
import {CHEST_SIZE} from '../game/chests.js';
import {healthLimit,staminaLimit,walkingRate} from '../game/vitals.js';
import {gloveRate} from '../game/mimic-loot.js';
import {nextFang,fangDescription} from '../game/fang.js';
import {RARITIES} from '../game/rarity.js';
import {session} from '../game/session.js';
import {Screen,c} from '../game/art.js';
import {backpackWindow} from '../game/pack-ui.js';
import {width,text} from '../game/type.js';
import {upgradeDescription} from '../game/gear-limits.js';
import {expand} from '../game/backpack.js';

const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const step=(g,n)=>{for(let i=0;i<n;i++)tick(g,STEP);};
function equip(g,c) {
  const app={packFilter:'equipment'};
  editPack(g,app,'cell:'+g.pack.cells.indexOf(c));
  assert.ok(editPack(g,app,'wear:mainHand'));
  assert.equal(g.equippedFangId,c.instanceId);
  assert.equal(g.h.fangTier,c.rarity);
}
function scene(tier) {
  const g=createGame();
  g.used=true;
  Object.assign(g.h,{x:348,y:208,grounded:true,face:1,hp:70});
  g.slimes=[];
  const blades=Array.from({length:7},()=>nextFang(g));
  for(const c of blades) g.pack.cells[g.pack.cells.indexOf(null)]=c;
  if(tier!=null)equip(g,blades.find(c=>c.rarity===tier));
  return g;
}
function enemy(g,x,hp=30) {
  const m=creature('slime',x,208,'valley',g);
  Object.assign(m,{hp,maxHp:30,freeze:10});
  g.slimes.push(m);
  return m;
}
test('seven real Mimic kills with the blade loot roll give seven distinct persistent drops',()=>{
  let g=createGame();
  g.used=true;
  for(let i=0;i<7;i++){
    const m=creature('mimic',390,208,'desert',g);
    Object.assign(m,{awake:true,hp:1});
    g.slimes=[m];
    Object.assign(g.h,{x:348,y:208,face:1,grounded:true});
    g.combatSeed=1;
    for(let j=0;j<50 && m.hp;j++) tick(g,STEP,{slash:true});
    const drop=g.coinDrops[0];
    assert.equal(drop.treasure,'fangBlade');
    assert.equal(drop.fang.instanceId,'fang:'+i);
    g=reload(g);
    assert.deepEqual(g.coinDrops[0].fang,drop.fang);
    g.h.x=390;
    step(g,10);
    g=reload(g);
    assert.ok(g.used);
    assert.deepEqual(g.pack.cells.find(c=>c?.instanceId===drop.fang.instanceId),drop.fang);
  }
  const blades=g.pack.cells.filter(c=>c?.item==='fangBlade');
  assert.deepEqual(blades.map(c=>c.rarity).sort(),[0,1,2,3,4,5,6]);
  assert.equal(g.fangCount,7);
  assert.deepEqual(nextFang(reload(g)),nextFang(g));
});
test('same hand can switch instances, each rolled bonus works and only the equipped blade applies',()=>{
  let g=scene();
  for (let tier=0;tier<7;tier++) {
    const c=g.pack.cells.find(c=>c?.rarity===tier);
    const ids=new Set(c.properties.map(p=>p.id));
    assert.equal(ids.size,RARITIES[tier].bonusCount);
    equip(g,c);
    const h=g.h;
    assert.equal(healthLimit(h),ids.has('hp')?105:100);
    assert.equal(staminaLimit(h),ids.has('stamina')?10:5);
    assert.equal(gloveRate(h),ids.has('attack')?1.05:1);
    assert.equal(walkingRate(h,true),ids.has('walk')?1.05:1);
    h.hp=healthLimit(h);h.stamina=staminaLimit(h);
    g=reload(g);
    assert.equal(g.h.hp,h.hp);
    assert.equal(g.h.stamina,h.stamina);
    assert.deepEqual(g.h.fang,c);
    const [name,extra,power]=fangDescription(c);
    assert.ok(width('Надето · '+name+' · '+extra)<428 && width(power)<428);
  }
});
test('chest transfers keep two blades apart and never equip another in place of the stored one',()=>{
  let g=scene(6);
  const chest={id:1,x:344,y:208,slots:Array(CHEST_SIZE).fill(null)};
  g.chests=[chest];
  for(const tier of [5,6]) {
    const slot=g.pack.cells.findIndex(c=>c?.rarity===tier);
    assert.equal(deposit(g,chest,'fangBlade',false,slot),1);
  }
  assert.ok(!g.h.fangBlade);
  g=reload(g);
  assert.deepEqual(g.chests[0].slots,chest.slots);
  const unique={item:'stone',count:1,instanceId:'rare',rarity:2};
  g.chests[0].slots[2]=unique;
  g=reload(g);
  assert.equal(take(g,g.chests[0],2),1);
  g=reload(g);
  assert.deepEqual(g.pack.cells.find(c=>c?.instanceId==='rare'),unique);
  for(let i=0;i<2;i++)assert.equal(take(g,g.chests[0],i),1);
  assert.equal(reload(g).pack.cells.filter(c=>c?.item==='fangBlade').length,7);
});
test('legendary Hunger heals once across two kills, never rerolls the cooldown on load',()=>{
  const g=scene(4);
  enemy(g,383,1);enemy(g,396,1);
  tick(g,STEP,{slash:true});step(g,30);
  assert.equal(g.h.hp,75);
  assert.ok(reload(g).h.hungerCooldown>2);
});
test('mythic bite hits two distant targets ahead, never behind, and respects cooldown',()=>{
  const g=scene(5);
  g.h.x=300;
  const targets=[enemy(g,380),enemy(g,410),enemy(g,285),enemy(g,430)];
  tick(g,STEP,{bite:true});step(g,80);
  assert.deepEqual(targets.map(m=>m.hp),[5,5,30,30]);
  tick(g,STEP,{bite:true});
  assert.ok(!g.h.action);
  assert.ok(reload(g).h.biteCooldown>11);
});
test('ancient maw pulls just one ordinary enemy without damage and expires',()=>{
  const g=scene(6);
  const m=enemy(g,398,39);
  m.maxHp=40;
  tick(g,STEP,{slash:true});step(g,75);
  assert.ok(g.h.maw>0);
  Object.assign(m,{x:398,hp:30,knock:0,stun:0,stunGuard:0});
  const other=enemy(g,405);
  tick(g,STEP,{slash:true});step(g,27);
  assert.ok(m.x<380);
  assert.equal(m.hp,30);
  assert.equal(other.x,405);
  assert.equal(other.hp,30);
  assert.ok(g.h.pullCooldown>7);
  g.h.maw=1;
  step(g,130);
  assert.ok(!g.h.maw);
});
test('session Comma activates a worn mythic blade',()=>{
  const g=scene(5), key='foxlight.valley.v1';
  const files=new Map([[key,JSON.stringify(snapshot(g))],['foxlight.active',key]]);
  const app=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{enable(){},play(){}}});
  app.frame(1,512,288);
  app.keyDown('Comma');app.frame(51,512,288);app.release('Comma');
  app.save();
  assert.ok(JSON.parse(files.get(key)).fangTimers.biteCooldown>11);
});

test('hover compares every rarity, rolled stats and powers against the equipped blade',()=>{
  const g=scene(4);
  const colors=['ffffff','78df89','70b8ff','c788ff','ffad59','ff6575','a4e6cc'];
  for(const blade of g.pack.cells.filter(s=>s?.item==='fangBlade')){
    const b=new Screen(512,288),expected=new Screen(512,288);
    const hover='cell:'+g.pack.cells.indexOf(blade);
    backpackWindow(b,g,{},(_b,_app,id)=>id===hover?'ffcb62':'ffffff');
    function check(s,label,y,statsX,statsY,color) {
      const [name,extra]=fangDescription(s);
      text(expected,label+' · '+name+' · '+upgradeDescription(s),43,y,colors[s.rarity]);
      text(expected,extra,statsX,statsY,color);
      const mark=s.rarity===6?['ff6575','ffad59','ffdb8d','78df89','70b8ff','c788ff']:[colors[s.rarity]];
      mark.forEach((v,i)=>assert.equal(b.data[(y+3)*512+33+i],c(v)));
    }
    const power=s=>fangDescription(s)[2] || 'Зубастый клинок · +25% по раненым';
    if(blade.rarity!==4) {
      check(g.h.fang,'Надето',18,43,26,colors[4]);
      text(expected,power(g.h.fang),43,34,'fff1c8');
    }
    check(blade,blade.rarity===4?'Надето':'Клинок',223,36,233,'a4e6cc');
    text(expected,power(blade),43,blade.rarity===4?29:42,'fff1c8');
    expected.data.forEach((v,i)=>{if(v)assert.equal(b.data[i],v);});
  }
});
test('at 512px with 60 slots, a +21 ancient fang keeps bonuses, power and all three meters legible',()=>{
  const g=scene(4);
  g.pack=expand(g.pack);
  const blade=g.pack.cells.find(s=>s?.item==='fangBlade' && s.rarity===6);
  blade.properties=['attack','walk','hp'].map(id=>({id,value:5}));
  blade.enhancements={upgrade:21,sockets:1,enchantments:1};
  Object.assign(g.h,{mana:2,stamina:3});
  const slot=59, app={mode:'pack'};
  g.pack.cells[g.pack.cells.indexOf(blade)]=null;
  g.pack.cells[slot]=blade;
  const cell='cell:'+slot;
  function render(hover) {
    const screen=new Screen(512,288);
    backpackWindow(screen,g,app,(_b,_app,id)=>id===hover?'ffcb62':'ffffff');
    return screen;
  }
  function checkText(screen,label,x,y,color) {
    const expected=new Screen(512,288);
    text(expected,label,x,y,color,0,1,0);
    expected.data.forEach((pixel,i)=>{
      if(pixel) assert.equal(screen.data[i],pixel,`${label} at ${i%512},${Math.floor(i/512)}`);
    });
  }
  const baseline=render();
  function checkProtectedArea(screen, cursorVisible=false) {
    for(let y=223;y<242;y++) {
      const from=y*512+304;
      assert.deepEqual(screen.data.subarray(from,from+178),baseline.data.subarray(from,from+178),
        'vital meter pixels at row '+y);
    }
    if (cursorVisible) return;
    for(let y=197;y<221;y++) {
      // The final cell changes with hover and selection. Its neighbors must not.
      const from=y*512+32, to=y*512+275;
      assert.deepEqual(screen.data.subarray(from,to),baseline.data.subarray(from,to),
        'bottom inventory row '+y);
    }
  }
  const bonuses='+5% скорость атак +5% ходьба +5 HP';
  const power='Живая пасть · ударь раненого, затем X за 2 с притянет врага';
  const hovered=render(cell);
  checkText(hovered,'Клинок · Древняя · +21 · без ограничения',43,223,'a4e6cc');
  checkText(hovered,bonuses,36,233,'a4e6cc');
  checkText(hovered,power,43,42,'fff1c8');
  checkProtectedArea(hovered);

  editPack(g,app,cell);
  assert.equal(app.packSelection?.slot,slot);
  const selected=render(cell);
  checkText(selected,'Зубастый клинок · Древняя · +21 · без ограничения',36,223,'fff1c8');
  checkText(selected,bonuses,36,233,'a4e6cc');
  checkProtectedArea(selected);

  Object.assign(app,{px:287,py:214});
  const atBottom=render(cell);
  checkText(atBottom,'Зубастый клинок · Древняя · +21 · без ограничения',36,223,'fff1c8');
  checkText(atBottom,bonuses,36,233,'a4e6cc');
  checkProtectedArea(atBottom,true);
  Object.assign(app,{px:-1,py:-1});

  const comparing=render('cell:'+g.pack.cells.indexOf(g.h.fang));
  checkText(comparing,'Выбрано · Древняя · +21 · без ограничения',43,18,'a4e6cc');
  checkText(comparing,bonuses,43,26,'a4e6cc');
  checkText(comparing,power,43,34,'fff1c8');
  checkProtectedArea(comparing);
});
test('full bag retains the rolled blade after taking coins and restarting',()=>{
  let g=scene();
  const fang=nextFang(g);
  g.coinDrops=[{treasure:'fangBlade',fang,x:348,y:208,vy:0,amount:16}];
  g.pack.cells=g.pack.cells.map(s=>s??{item:'stone',count:1});
  step(g,5);
  g=reload(g);
  assert.deepEqual(g.coinDrops[0].fang,fang);
  assert.equal(g.coins,16);
  g.pack.cells[g.pack.cells.findIndex(s=>s?.item==='stone')]=null;
  step(g,5);
  assert.deepEqual(g.pack.cells.find(s=>s?.instanceId===fang.instanceId),fang);
  assert.equal(g.coins,16);
});
test('legendary Hunger also heals on a lethal sword strike in the valley arena',()=>{
  const g=createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9});
  const p=g.gates.find(p=>p.biome==='valley');
  let blade;
  do blade=nextFang(g);while(blade.rarity!==4);
  g.pack.cells[g.pack.cells.indexOf(null)]=blade;
  equip(g,blade);
  Object.assign(g.h,{x:p.x,y:p.y,grounded:true,hp:70});
  g.miniWins.add('valley');
  tick(g,STEP,{press:true,use:true});
  const s=g.expedition;
  s.x=-96;s.y=0;
  tick(g,STEP,{press:true,use:true});
  step(g,170);
  s.x=106;g.h.face=1;
  s.boss.hp=1;
  tick(g,STEP,{slash:true});step(g,30);
  assert.ok(g.bossWins.has('valley'));
  assert.equal(g.h.hp,75);
  assert.ok(g.h.hungerCooldown>2);
});

for(const hand of ['mainHand','offHand']) test('quick slots switch exact Mimic trophies in '+hand+' across sorting and reload',()=>{
  let g=scene();
  const app={packFilter:'equipment'};
  const blades=[6,5].map(t=>g.pack.cells.find(c=>c?.rarity===t));
  const other=hand==='mainHand'?'offHand':'mainHand';
  const pick=c=>editPack(g,app,'cell:'+g.pack.cells.indexOf(c));
  pick(g.pack.cells.find(c=>c?.item==='axe'));
  assert.ok(editPack(g,app,'wear:'+other));
  if(hand==='offHand'){
    pick(blades[0]);
    assert.ok(editPack(g,app,'wear:'+hand));
  }
  for(const [i,c] of blades.entries()){
    pick(c);
    assert.ok(editPack(g,app,'slot'+(8+i)));
  }
  assert.ok(selectSlot(g,app,8));
  assert.equal(g.equippedFangId,blades[0].instanceId);
  g.h.maw=1;
  assert.ok(editPack(g,app,'sort'));
  assert.ok(selectSlot(g,app,9));
  assert.equal(g.quickSlot,9);
  assert.equal(g.h.maw,undefined);
  assert.deepEqual(g.h.fang.properties,blades[1].properties);
  tick(g,STEP,{bite:true});
  assert.ok(g.h.biteCooldown>11);
  g=reload(g);
  assert.equal(g.gear[other],'axe');
  assert.equal(g.gear[hand],'fangBlade');
  assert.equal(g.equippedFangId,blades[1].instanceId);
  assert.equal(g.h.fangTier,5);
  assert.ok(selectSlot(g,app,8));
  assert.equal(g.h.fang.instanceId,blades[0].instanceId);
  assert.ok(g.h.biteCooldown>11);
  g.pack.cells[g.pack.quick[9].slot]=null;
  assert.equal(selectSlot(g,app,9),false);
  assert.equal(g.quickSlot,8);
});

test('missing or stale drop counter never reuses a stored blade number',()=>{
  for(const place of ['pack','chest','display','ground']){
    const g=scene();
    const blade=nextFang(g);
    if(place==='pack') g.pack.cells[g.pack.cells.indexOf(null)]=blade;
    if(place==='chest') g.chests=[{id:1,x:344,y:208,slots:[blade,...Array(CHEST_SIZE-1).fill(null)]}];
    if(place==='display') g.decor=[{x:0,y:32,item:'mannequin',display:blade}];
    if(place==='ground') g.coinDrops=[{treasure:'fangBlade',fang:blade,x:348,y:208,vy:0,amount:16}];
    const expected=nextFang(g);
    for(const count of [undefined,3,Number.MAX_SAFE_INTEGER]){
      const loaded=createGame({...snapshot(g),fangCount:count});
      assert.ok(loaded.used);
      const drop=nextFang(loaded);
      assert.deepEqual(drop,expected,place+' '+count);
      loaded.pack.cells[loaded.pack.cells.indexOf(null)]=drop;
      const again=reload(loaded);
      assert.ok(again.used);
      assert.equal(again.fangCount,9);
    }
  }
});

test('exhausted safe blade numbers skip occupied IDs after wraparound',()=>{
  const g=scene();
  g.fangCount=Number.MAX_SAFE_INTEGER-1;
  const last=nextFang(g);
  assert.equal(last.instanceId,'fang:9007199254740990');
  g.pack.cells[g.pack.cells.indexOf(null)]=last;
  const loaded=reload(g);
  for(const id of [7,8]){
    const blade=nextFang(loaded);
    assert.equal(blade.instanceId,'fang:'+id);
    loaded.pack.cells[loaded.pack.cells.indexOf(null)]=blade;
  }
  assert.ok(reload(loaded).used);
});

test('a repeated ground trophy stays separate from coins and never makes the next save unreadable',()=>{
  for(const place of ['pack','chest','display','ground']){
    let g=scene();
    const fang=nextFang(g),other=nextFang(g);
    const drop={treasure:'fangBlade',fang,x:348,y:208,vy:0,amount:16};
    g.coinDrops=[drop,{...drop,fang:other}];
    if(place==='pack')g.pack.cells[g.pack.cells.indexOf(null)]=fang;
    if(place==='chest')g.chests=[{id:1,x:344,y:208,slots:[fang,...Array(CHEST_SIZE-1).fill(null)]}];
    if(place==='display')g.decor=[{x:0,y:32,item:'mannequin',display:fang}];
    if(place==='ground')g.coinDrops.push({...drop});
    for(let i=0;i<3;i++){
      g=reload(g);
      assert.ok(g.used,place);
      step(g,5);
      assert.equal(g.coins,place==='ground'?48:32);
      assert.deepEqual(g.coinDrops.map(d=>d.fang),[fang],place);
      assert.deepEqual(g.pack.cells.find(s=>s?.instanceId===other.instanceId),other);
      const stored=[...g.pack.cells,...g.chests.flatMap(c=>c.slots),...g.decor.map(d=>d.display)];
      assert.deepEqual(stored.filter(s=>s?.instanceId===fang.instanceId),[fang]);
    }
  }
});

test('#391 · non-string bonus IDs cannot disappear between two saves',()=>{
  const g=scene();
  const blades=game=>game.pack.cells.filter(c=>c?.item==='fangBlade');
  const expected=blades(g);
  assert.equal(new Set(expected.map(c=>c.rarity)).size,7);
  assert.deepEqual(blades(reload(reload(g))),expected);
  for(const id of [['hp'],{toString:null}]) {
    const data=JSON.parse(JSON.stringify(snapshot(g)));
    const blade=data.inventory.cells.find(c=>c?.item==='fangBlade' && c.properties.length===2);
    blade.properties[0].id='hp';
    blade.properties[1].id=id;
    assert.equal(createGame(data).used,false);
  }
});

test('switching hands or quick slots keeps the Fang bonus off the starter sword',()=>{
  for(const hand of ['mainHand','offHand']) {
    const g=scene(),app={packFilter:'equipment'};
    const other=hand==='mainHand'?'offHand':'mainHand';
    for(const [item,slot] of [['fangBlade',hand],['sword',other]]){
      editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
      assert.ok(editPack(g,app,'wear:'+slot),app.packHint);
    }
    function hit(damage) {
      g.slimes=[];
      const m=enemy(g,386,99);
      m.maxHp=100;
      g.combatSeed=1;
      g.h.comboLeft=0;
      tick(g,STEP,{slash:true});
      step(g,80);
      assert.equal(99-m.hp,damage,hand);
    }
    editPack(g,app,'wear:'+other,true);
    hit(10);
    editPack(g,app,'wear:'+hand,true);
    hit(31);
    assert.ok(selectSlot(g,app,0));
    hit(10);
  }
});
