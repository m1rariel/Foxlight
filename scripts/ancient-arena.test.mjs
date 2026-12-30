import assert from 'node:assert/strict';
import test from 'node:test';
import { c } from '../game/art.js';
import { dawnThread, hollowStar, yesterdayLight } from '../game/ancient-items.js';
import { arenaFloor, bossPosition, bossX } from '../game/boss-fight.js';
import { editPack } from '../game/pack-controls.js';
import { renderer } from '../game/render.js';
import { session } from '../game/session.js';
import { createGame, snapshot, STEP, tick } from '../game/world.js';

const spec={seed:42,size:'small',generatorVersion:9};
const use={press:true,use:true};
const ice={kind:'ice',x:256+bossX,y:192};
const draw=renderer();
function run(g,frames,input) {
  for(let i=0;i<frames;i++)tick(g,STEP,input);
}
function position(s,x) {
  Object.assign(s,{x,y:arenaFloor(s.portal.biome,x,s.boss?.phase??1),vy:0,grounded:true});
}
function approach(item,id) {
  const g=createGame(undefined,'fox',spec);
  const app={mode:'pack'},slot=g.pack.cells.indexOf(null);
  g.pack.cells[slot]={item,count:1,instanceId:'test:'+item,rarity:6};
  editPack(g,app,'cell:'+slot);
  assert.ok(editPack(g,app,'wear:mainHand'));
  Object.assign(g,{lit:true,knowsSpark:true,grimoire:true,knowsIce:true,knowsBarrier:true,combatSeed:1});
  const portal=g.gates.find(p=>p.biome===id);
  Object.assign(g.h,{x:portal.x,y:portal.y,grounded:true});
  g.miniWins.add(id);
  return g;
}
function begin(g) {
  tick(g,STEP,use);
  const s=g.expedition;
  assert.ok(s);
  position(s,-96);
  tick(g,STEP,use);
  assert.ok(s.boss.intro>1);
  run(g,170);
  return s;
}
test('#556/#558 · ancient swords show their actual opening damage in HP',()=>{
  for(const [item,damage] of [[yesterdayLight,32],[dawnThread,40]]) {
    const g=approach(item,'valley'),s=begin(g);
    position(s,106);
    const hp=s.boss.hp;
    swing(g);
    assert.equal(hp-s.boss.hp,damage,item);
    assert.deepEqual(s.combatTexts.map(n=>n.str),['-'+damage],item);
  }
});

function swing(g) {
  tick(g,STEP,{slash:true});
  for(let i=0;g.h.action && i<180;i++)tick(g,STEP);
  assert.equal(g.h.action,null);
}
function charge(g) {
  run(g,84,{charge:true});
  assert.equal(g.h.charge,.7);
  tick(g,STEP);
  assert.ok(g.h.action?.heavy);
  run(g,23);
}
function painted(g,color) {
  return draw(g,{mode:'play'},512,288).data.includes(c(color));
}

for(const reach of [60,61]) {
  test('#106 · арена Долины: повтор с дистанции '+reach+' px',()=>{
    const g=approach(yesterdayLight,'valley'),s=begin(g);
    // The giant takes one step toward us from its first tree before winding up.
    const x=84-78*STEP-reach;
    position(s,x);
    swing(g);swing(g);
    assert.equal(s.ancient.echo,undefined);
    swing(g);
    assert.equal(s.ancient.echo.x,x);
    assert.deepEqual(s.ancient.echo.strokes.map(a=>a.index),[1,2,3]);
    position(s,-65);
    assert.ok(painted(g,'84d9cd'));
    const before=s.boss.hp;
    charge(g);
    assert.equal(s.ancient.echo,undefined);
    assert.equal(s.ancient.replay.x,x);
    assert.ok(painted(g,'84d9cd'));
    const hits=[];
    for(let i=0;i<130;i++) {
      const replay=s.ancient.replay,previous=replay?.next,hp=s.boss.hp;
      tick(g,STEP);
      if(replay && previous!==replay.next) {
        assert.equal(bossPosition(s.boss)-x,reach);
        assert.ok(s.boss.field.lift>=3.1,'ствол застрял');
        hits.push(hp-s.boss.hp);
      }
    }
    assert.equal(s.ancient.replay,undefined);
    assert.equal(s.ancient.echo,undefined);
    // Each stroke gets the opening bonus separately (32, 35, 48 at ×1.5).
    assert.deepEqual(hits,reach===60?[48,53,72]:[0,0,0]);
    assert.equal(s.boss.hp,before-(reach===60?173:0));
  });
}

test('#106 · смена фазы и выход не переносят местные записи в мир или новый бой',()=>{
  const g=approach(yesterdayLight,'valley');
  g.ancient={echo:{x:2400},strokes:[{}],replay:{at:g.t}};
  const s=begin(g);
  assert.equal(g.ancient.strokes,undefined);
  assert.equal(g.ancient.replay,undefined);
  assert.equal(s.ancient,undefined);
  s.boss.hp=240;
  position(s,67);
  swing(g);swing(g);swing(g);
  assert.equal(s.boss.phase,2);
  assert.equal(s.ancient.echo.x,67);
  const loaded=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.ok(loaded.expedition?.boss);
  assert.equal(loaded.expedition.ancient,undefined);
  position(s,-176);
  tick(g,STEP,use);
  assert.equal(g.expedition,null);
  assert.equal(g.ancient.echo.x,2400);
  assert.equal(begin(g).ancient,undefined);
});

test('#107 · на арене обычный удар и заряд создают нить, замедляют босса и дают дорожку',()=>{
  const g=approach(dawnThread,'valley'),s=begin(g);
  position(s,67);
  swing(g);
  tick(g,STEP,{special:true});
  assert.equal(s.ancient.bridge,undefined);
  charge(g);
  assert.ok(s.ancient.thread);
  assert.equal(s.ancient.burst,undefined);
  position(s,76);
  assert.ok(painted(g,'ffe8a2'));
  run(g,60);
  s.boss.time=0;
  const before=s.boss.hp;
  run(g,80);
  assert.ok(s.boss.time<80*STEP);
  assert.equal(s.boss.hp,before-10);
  tick(g,STEP,{special:true});
  assert.ok(s.ancient.bridge);
  assert.equal(s.ancient.thread,undefined);
  assert.ok(painted(g,'92576f'));
});

test('#107 · заряд вне досягаемости руки всё равно взрывает готовую нить на боссе',()=>{
  const g=approach(dawnThread,'valley'),s=begin(g);
  position(s,67);
  swing(g);swing(g);
  assert.ok(s.ancient.thread);
  // Bait the wind-up on the thread before retreating beyond sword reach.
  for(let i=0;i<60 && s.boss.field.lift<2.2;i++)tick(g,STEP);
  assert.ok(s.boss.field.lift>=2.2);
  position(s,-65);
  // Start just after a pulse so the next one lands during the charge.
  const pulse=s.ancient.thread.pulseAt;
  for(let i=0;i<80 && s.ancient.thread.pulseAt===pulse;i++)tick(g,STEP);
  run(g,84,{charge:true});
  const before=s.boss.hp;
  assert.ok(s.ancient.thread.pulseAt>g.t+24*STEP);
  assert.ok(bossPosition(s.boss)-s.x>100);
  tick(g,STEP);
  run(g,23);
  assert.equal(s.ancient.thread,undefined);
  assert.equal(s.ancient.mark,undefined);
  assert.ok(s.ancient.burst?.fired);
  assert.equal(s.boss.hp,before-30);
  assert.ok(painted(g,'fff6b8'));
});

test('#107 · опора пропускает героя снизу, поддерживает сверху и отпускает по Down',()=>{
  const g=approach(dawnThread,'valley'),s=begin(g);
  s.ancient={bridge:{a:{x:-120,y:-24},b:{x:-60,y:-24},at:g.t}};
  position(s,-100);
  run(g,65,{jump:true});
  assert.ok(s.y<=-24);
  run(g,24);
  assert.equal(s.y,-24);
  assert.ok(s.grounded);
  run(g,20,{right:true});
  assert.ok(s.x>-90);
  assert.equal(s.y,-24);
  run(g,32,{down:true});
  assert.equal(s.y,0);
});

test('#108 · F на арене Змея повторяет последнее штатное заклинание из точки перед обменом',()=>{
  const g=approach(hollowStar,'crystal'),s=begin(g);
  position(s,-33);
  tick(g,STEP,{cast:{kind:'barrier'}});
  assert.equal(s.ancient.imprint.kind,'barrier');
  assert.equal(g.h.mana,3);
  position(s,-3);
  tick(g,STEP,{cast:ice});
  assert.equal(s.ancient.imprint.kind,'ice');
  assert.equal(s.ancient.imprint.x,-3);
  const original=s.boss.iceLances.at(-1);
  assert.equal(g.h.mana,1);
  position(s,-56);
  assert.ok(painted(g,'d6a8f7'));
  tick(g,STEP,{special:true});
  assert.equal(g.h.mana,1);
  assert.equal(s.x,-56);
  assert.equal(s.ancient.imprint.x,-3);
  g.h.mana=2;
  tick(g,STEP,{special:true});
  assert.equal(s.x,-3);
  assert.equal(g.h.mana,0);
  assert.equal(s.ancient.imprint,undefined);
  assert.equal(s.boss.iceLances.at(-1).x,-56);
  assert.equal(s.boss.iceLances.at(-1).y,-16);
  assert.equal(s.boss.iceLances.at(-1).dx,original.dx);
  assert.equal(s.boss.iceLances.at(-1).dy,original.dy);
  assert.ok(painted(g,'d6a8f7'));
});

test('#108 · занятая боссом точка и выросший уступ отменяют обмен, край арены доступен',()=>{
  for(const [x,blocked] of [[130,true],[35,true],[218,false]]) {
    const g=approach(hollowStar,'crystal'),s=begin(g);
    position(s,x);
    tick(g,STEP,{cast:ice});
    assert.equal(s.ancient.imprint.x,x);
    s.boss.phase=2;
    position(s,-32);
    tick(g,STEP,{special:true});
    assert.equal(s.x,blocked?-32:x);
    assert.equal(g.h.mana,blocked?3:1);
    assert.equal(s.ancient.imprint?.x,blocked?x:undefined);
  }
});

function playArena(g) {
  const key='foxlight.world.v2';
  const data=new Map([[key,JSON.stringify(snapshot(g))],['foxlight.active',key]]);
  const play=session({storage:{probe(){},getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)},
    sound:{enable(){},play(){}}});
  let now=0,frame;
  const advance=n=>{for(let i=0;i<n;i++)frame=play.frame(now+=50,512,288);};
  advance(2);
  return {play,advance,tap(key,n) {play.keyDown(key);play.release(key);advance(n);},
    painted(color) {return new Uint32Array(frame.buffer,frame.byteOffset,frame.byteLength/4).includes(c(color));},
    saved() {play.save();return JSON.parse(data.get(key));}};
}

test('ввод X, G и F на арене через session и отрисовка в локальных координатах',()=>{
  for(const item of [yesterdayLight,dawnThread,hollowStar]) {
    const g=approach(item,item===hollowStar?'crystal':'valley'),s=begin(g);
    position(s,item===hollowStar?-32:58);
    const {play,advance,tap,painted,saved}=playArena(g);
    if(item===hollowStar) {
      tap('KeyU',2);
      assert.equal(saved().mana,3);
      play.keyDown('KeyA');advance(7);play.release('KeyA');
      assert.ok(saved().greenPortal.inside.x<-45);
      tap('KeyF',2);
      assert.equal(saved().mana,1);
      assert.equal(saved().greenPortal.inside.x,-32);
      assert.ok(painted('d6a8f7'));
    } else {
      tap('KeyX',11);tap('KeyX',11);
      if(item===yesterdayLight) {
        tap('KeyX',14);
        play.keyDown('KeyA');advance(13);play.release('KeyA');
        assert.ok(painted('84d9cd'));
        const before=saved().greenPortal.inside.boss.hp;
        play.keyDown('KeyG');advance(16);play.release('KeyG');advance(22);
        assert.ok(saved().greenPortal.inside.boss.hp<before);
      } else {
        tap('KeyF',2);
        assert.ok(painted('92576f'));
      }
    }
  }
});
