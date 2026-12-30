import {miniHP} from '../game/combat-scale.js';
import {enemyHealth} from '../game/difficulty.js';
import {series} from '../game/series.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,STEP,tick,promptFor,snapshot} from '../game/world.js';
import {landscapeAt} from '../game/biomes.js';
import {createMiniBoss,tickMiniBoss} from '../game/mini-boss.js';
import {solid} from '../game/terrain.js';
import {addStock} from '../game/inventory.js';
const scene=(seed=42,size='small')=>createGame(undefined,'fox',{seed,size,generatorVersion:8});
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const use=g=>tick(g,STEP,{press:true,use:true});
test('eight playable sites per map, real crystal wall, no signs retrofitted',()=>{
  for(const size of ['small','medium','large'])for(const seed of [0,1,6,26,42,43,62,69,147,999999]){
    const g=scene(seed,size);
    assert.equal(new Set(g.miniSites.map(s=>s.biome)).size,8,size+seed);
    for(const p of g.miniSites){
      assert.equal(landscapeAt(g,p.x,p.y-1),p.biome);
      g.miniBoss=createMiniBoss(g,p);
      assert.ok(g.miniBoss);
      if(p.biome==='crystal'){
        Object.assign(g.h,{x:p.x,y:p.y});
        tickMiniBoss(g,.7);
        const r=g.miniBoss.attack.reflection;
        assert.ok(r && (solid(g,r.x-1,r.y)||solid(g,r.x+1,r.y)));
      }
    }
  }
  const g=scene();g.used=true;
  const save=snapshot(g);delete save.miniSites;
  assert.equal(createGame(save).miniSites.length,0);
});
for(const p of scene().miniSites)test(p.biome+' summon by E, resume and win with bow once',()=>{
  let g=scene();
  g.slimes=[];
  g.encounters.remaining=60;
  Object.assign(g.h,{x:p.x,y:p.y,grounded:true});
  assert.equal(promptFor(g).type,'miniSign');
  use(g);
  assert.equal(g.miniBoss.biome,p.biome);
  addStock(g,'bow',1);addStock(g,'arrow',90);
  const shoot=()=>{
    const m=g.miniBoss;
    tick(g,STEP,{cast:{kind:'arrow',x:m.x,y:m.y-12}});
  };
  shoot();
  for(let i=0;i<30;i++)tick(g,STEP);
  assert.equal(g.miniBoss.hp,miniHP(p.biome)-10);
  g=reload(g);
  assert.equal(g.miniBoss.hp,miniHP(p.biome)-10);
  // Wait for take-off so the volley tracks the actual airborne target.
  if(p.biome==='sky')for(let i=0;i<74;i++)tick(g,STEP);
  for(let i=0;i<Math.ceil(miniHP(p.biome)/10)-1;i++)shoot();
  for(let i=0;i<36;i++)tick(g,STEP);
  assert.ok(g.miniWins.has(p.biome));
  assert.equal(g.coins,10);
  g=reload(g);
  use(g);
  assert.ok(!g.miniBoss);
  assert.equal(g.coins,10);
  assert.ok(g.miniWins.has(p.biome));
});

test('#518 · signs on stepped terrain restore the missing routes without rebuilding old worlds',()=>{
  for(const size of ['small','medium','large'])for(const seed of [571918,1650,1683,808,2805,4377,4161,4411]){
    const biome=seed===4411?'crystal':[808,2805,4377].includes(seed)?'mushroom':'jungle';
    const fresh=createGame(undefined,'fox',{seed,size,generatorVersion:9});
    const p=fresh.miniSites.find(s=>s.biome===biome);
    assert.ok(p,size+'/'+seed);
    const m=createMiniBoss(fresh,p);
    assert.ok(m.arena.right-m.arena.left>=(biome==='jungle'?80:64));
    assert.equal(fresh.miniSites.length,8);
    assert.equal(fresh.gates.length,24);
    assert.ok(fresh.gates.some(gate=>gate.room===({mushroom:131,jungle:130,crystal:127})[biome]));
    const old=snapshot(fresh);
    old.miniSites=old.miniSites.filter(site=>site.biome!==biome);
    old.gates=old.gates.filter(gate=>gate.biome!==biome);
    const legacy=reload(createGame(old));
    assert.equal(legacy.miniSites.length,7);
    assert.deepEqual(legacy.gates,old.gates);
    let g=reload(fresh);
    assert.ok(g.used);
    Object.assign(g.h,{x:p.x,y:p.y,grounded:true});
    assert.equal(promptFor(g).type,'miniSign');
    use(g);
    assert.equal(g.miniBoss?.biome,biome);
    assert.equal(landscapeAt(g,g.miniBoss.x,g.miniBoss.y-1),biome);
    addStock(g,'bow',1);addStock(g,'arrow',90);
    const shoot=()=>tick(g,STEP,{cast:{kind:'arrow',x:g.miniBoss.x,y:g.miniBoss.y-12}});
    shoot();
    for(let i=0;i<30;i++)tick(g,STEP);
    g=reload(g);
    assert.equal(g.miniBoss?.hp,miniHP(biome)-10);
    // Wait for take-off so the volley tracks the actual airborne target.
  if(p.biome==='sky')for(let i=0;i<74;i++)tick(g,STEP);
  for(let i=0;i<Math.ceil(miniHP(p.biome)/10)-1;i++)shoot();
    for(let i=0;i<36;i++)tick(g,STEP);
    assert.ok(g.miniWins.has(biome));
    g=reload(g);
    use(g);
    assert.ok(!g.miniBoss);
    assert.equal(g.coins,10);
    // After victory E can start a nearby gathering action instead.
    for(let i=0;i<120 && g.h.action;i++)tick(g,STEP);
    assert.ok(!g.h.action);
    const red=g.gates.find(gate=>gate.biome===biome);
    Object.assign(g.h,{x:red.x,y:red.y,grounded:true});
    use(g);
    assert.equal(g.expedition?.portal.biome,biome);
  }
});

test('#519 · old partial signs, zero hp and fractional progress respect the saved difficulty',()=>{
  for(const generatorVersion of [8,9]){
    const raw=snapshot(createGame(undefined,'fox',{generatorVersion,size:'small',seed:42}));
    const [first,second,third]=raw.miniSites.map(({hpScale,...site})=>site);
    for(const [mode,hp] of [9,12,18,22].entries()){
      const save={...raw,rules:{mode},miniSites:[{...first,hp:0,offset:undefined},{...second,hp:1.75},{...third,hp}]};
      const g=reload(createGame(save));
      assert.ok(g.used);
      assert.equal(g.miniSites.length,3);
      assert.equal(g.miniSites[0].offset,48);
      assert.ok(g.miniWins.has(first.biome));
      assert.equal(g.miniHealth.get(second.biome),Math.ceil(1.75*enemyHealth(g,miniHP(second.biome))/hp));
      assert.equal(g.miniHealth.get(third.biome),enemyHealth(g,miniHP(third.biome)));
      assert.equal(createGame({...save,miniSites:[{...third,hp:hp+1}]}).used,false);
    }
  }
});

test('#522 · leaving or reloading a mini-boss preserves positive and negative sword fractions',async()=>{
  const {swordDamage}=await import('../game/sword.js');
  const {resumeNearby,damageMini}=await import('../game/mini-sites.js');
  for(const away of [false,true])for(const restart of [false,true]){
    let g=scene();
    const [site,other]=g.miniSites;
    const move=p=>{Object.assign(g.h,{x:p.x,y:p.y,grounded:true});resumeNearby(g);};
    move(site);use(g);
    const hit=power=>{
      const damage=swordDamage(g.miniBoss,power);
      if(damage)damageMini(g,g.miniBoss,damage);
    };
    for(const [power,hp,remainder] of [[1.3,11,300],[1.3,9,-400],[.3,9,-100],[.3,9,200],[.8,8,0]]){
      hit(power);
      if(away){
        move(other);
        if(!g.miniBoss){use(g);hit(.3);}
        assert.equal(g.miniBoss.biome,other.biome);
        assert.equal(g.miniBoss.swordRemainder,300);
      }
      if(restart)g=reload(g);
      move(site);
      assert.equal(g.miniBoss.hp,g.miniBoss.maxHp-12+hp);
      assert.equal(g.miniBoss.swordRemainder??0,remainder);
      assert.equal(snapshot(g).miniSites[0].swordRemainder,remainder||undefined);
    }
    hit(.3);hit(g.miniBoss.maxHp);
    const record=snapshot(g).miniSites[0];
    assert.equal(record.hp,0);
    assert.ok(!Object.hasOwn(record,'swordRemainder'));
    assert.ok(reload(g).miniWins.has(site.biome));
  }
});

test('#522 · charged copper sword preserves the fractional damage across reload',()=>{
  const g=scene();
  const p=g.miniSites.find(s=>s.biome==='valley');
  Object.assign(g.h,{x:p.x,y:p.y,grounded:true});
  use(g);
  g.h.seriesWeapon=series.gearR039;
  for(let i=0;i<20;i++)tick(g,STEP,{right:true});
  for(let i=0;i<84;i++)tick(g,STEP,{charge:true});
  tick(g,STEP);
  for(let i=0;i<60;i++)tick(g,STEP);
  assert.equal(g.miniBoss.swordRemainder,-200);
  const loaded=reload(g);
  assert.equal(loaded.miniBoss.hp,g.miniBoss.hp);
  assert.equal(loaded.miniBoss.swordRemainder,-200);
});
