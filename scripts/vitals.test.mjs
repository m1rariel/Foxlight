import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, fires, snapshot, STEP, tick } from '../game/world.js';
import { ground, SPAWN } from '../game/valley.js';
import { renderer } from '../game/render.js';
import { session } from '../game/session.js';
import { maxVitals, spend } from '../game/vitals.js';

const reserves = ({ h }) => [h.hp, h.mana, h.stamina];

function advance(g, seconds, first = {}) {
  for (let i = 0; i < Math.round(seconds / STEP); i++)
    tick(g, STEP, i === 0 ? first : {});
}

function place(g, x) {
  Object.assign(g.h, { x, y: ground(x) });
}

test('Enemy jump spends only health and never leaves a negative balance', () => {
  const g = createGame();
  const slime = g.slimes[2];
  place(g, slime.x);
  Object.assign(g.h, { hp: 1, mana: 3, stamina: 2 });
  Object.assign(slime,{phase:0.9,grounded:true,vy:0,y:ground(slime.x)});
  tick(g, STEP);
  assert.deepEqual(reserves(g), [0, 3, 2]);
  advance(g, 0.2);
  assert.deepEqual(reserves(g), [0, 3, 2]);
  advance(g, 1.25);
  assert.equal(g.h.x, SPAWN);
  assert.deepEqual(reserves(g), [maxVitals.hp, maxVitals.mana, maxVitals.stamina]);
});

test('Spending mana changes only that reserve and rejects a cost above the current balance', () => {
  const g = createGame();
  g.h.mana = 1;
  assert.equal(spend(g.h, 'mana', 1), true);
  assert.deepEqual(reserves(g), [100, 0, 5]);
  assert.equal(spend(g.h, 'mana', 1), false);
  assert.deepEqual(reserves(g), [100, 0, 5]);
});

test('A dash moves through contact range, avoids damage and spends only stamina', () => {
  const g = createGame();
  const slime = g.slimes[2];
  place(g, slime.x - 13);
  Object.assign(slime,{phase:0.9,grounded:true,vy:0,y:ground(slime.x)});
  const initialX = g.h.x;
  advance(g, 0.15, { dash: true, right: true });
  assert.ok(g.h.x > initialX + 40);
  assert.deepEqual(reserves(g), [100, 5, 4]);
  assert.equal(slime.hp, 30);
});

test('A depleted dash produces feedback without movement, effects or charges', () => {
  const g = createGame();
  g.h.mana = 3;
  g.h.stamina = 0;
  const initialX = g.h.x;
  tick(g, STEP, { dash: true });
  assert.match(g.toast, /выносливости/);
  assert.equal(g.h.x, initialX);
  assert.deepEqual(reserves(g), [100, 3, 0]);
  assert.equal(g.particles.length, 0);
});

test('Apples replenish health, while rest at home or a fire replenishes all three reserves', () => {
  const g = createGame();
  Object.assign(g.h, { hp: 40, mana: 0, stamina: 1, tool: 4 });
  advance(g, 0.55, { press: true, attack: true });
  assert.deepEqual(reserves(g), [80, 0, 1]);
  for (const x of [109, fires[0]]) {
    place(g, x);
    Object.assign(g.h, { hp: 3, mana: 1, stamina: 2 });
    advance(g, 0.55, { press: true, use: true });
    assert.deepEqual(reserves(g), [100, 5, 5]);
  }
});

test('A save preserves current reserves, including zero, and loads older saves at full mana and stamina', () => {
  const g = createGame();
  Object.assign(g.h, { hp: 3, mana: 0, stamina: 2 });
  g.bag[0] = 4;
  const saved = JSON.parse(JSON.stringify(snapshot(g)));
  assert.deepEqual(reserves(createGame(saved)), [3, 0, 2]);
  const old = { ...saved };
  delete old.mana;
  delete old.stamina;
  const restored = createGame(old);
  assert.deepEqual(reserves(restored), [3, 5, 5]);
  assert.equal(restored.bag[0], 4);
  assert.deepEqual(reserves(createGame({ ...saved, mana: -3, stamina: 99 })), [3, 0, 5]);
});

test('The HUD displays mana and stamina changes on independent rows', () => {
  const g = createGame();
  const render = renderer();
  const app = { mode: 'play', px: -1, py: -1 };
  function cells() {
    const frame = render(g, app);
    return [frame.data[34 * frame.w + 131], frame.data[45 * frame.w + 131]];
  }
  const initial = cells();
  spend(g.h, 'mana', 1);
  const afterSpendingMana = cells();
  assert.notEqual(afterSpendingMana[0], initial[0]);
  assert.equal(afterSpendingMana[1], initial[1]);
  tick(g, STEP, { dash: true });
  const afterDash = cells();
  assert.equal(afterDash[0], afterSpendingMana[0]);
  assert.notEqual(afterDash[1], afterSpendingMana[1]);
});

test('Keyboard and touch each trigger one dash per press, and K is inactive before the beacon', () => {
  const data = new Map();
  const play = session({
    storage: {
      probe() {},
      getItem: key => data.get(key),
      setItem: (key, value) => data.set(key, value),
    },
    sound: { enable() {}, play() {} },
    touch: true,
  });
  let now = 100;
  function frames(count) {
    while (count--) play.frame(now += 1000 / 30);
  }
  function saved() {
    play.save();
    return JSON.parse(data.get('foxlight.world.v2'));
  }

  frames(1);
  assert.equal(play.status().mode, 'create');
  assert.equal(data.has('foxlight.valley.v1'), false);
  // A keyboard confirmation switches to keyboard controls and hides the touch HUD.
  assert.equal(play.point(256, 260).id, 'create-confirm');
  play.pointerDown('confirm', 256, 260, false, true);
  play.release('confirm');
  frames(1);
  assert.equal(play.status().mode, 'play');
  const beforeK = saved();
  assert.equal(play.keyDown('KeyK'), undefined);
  frames(9);
  play.release('KeyK');
  const afterK = saved();
  for (const field of ['hp', 'mana', 'stamina', 'x', 'species'])
    assert.equal(afterK[field], beforeK[field]);

  assert.equal(play.point(433, 210), undefined);
  assert.equal(play.point(479, 210).id, 'dash');
  play.pointerDown('dash', 479, 210, false, true);
  frames(9);
  play.release('dash');
  frames(2);
  assert.deepEqual([saved().mana, saved().stamina], [5, 4]);

  assert.equal(play.keyDown('KeyC'), true);
  frames(9);
  play.release('KeyC');
  frames(2);
  assert.deepEqual([saved().mana, saved().stamina], [5, 3]);
  const beforeWalk = saved().x;
  play.keyDown('KeyA');
  frames(6);
  play.release('KeyA');
  assert.ok(saved().x < beforeWalk);
  assert.deepEqual([saved().mana, saved().stamina], [5, 3]);
});

test('Five heroes migrate hearts once in valley and generated worlds, including saves at 1 HP', () => {
  for (const species of ['fox','cat','wolf','rabbit','raccoon']) {
    for (const spec of [undefined, {generatorVersion:7,size:'small',seed:209}]) {
      const fresh = createGame(undefined,species,spec);
      assert.deepEqual(reserves(fresh),[100,5,5]);
      const old = snapshot(fresh);
      delete old.hpUnit;
      Object.assign(old,{hp:3,mana:1,stamina:2,coins:19});
      const migrated = createGame(old);
      assert.equal(migrated.h.species,species);
      assert.deepEqual(reserves(migrated),[60,1,2]);
      for (const hp of [60,1,3,5,99,100]) {
        migrated.h.hp=hp;
        const restored=createGame(JSON.parse(JSON.stringify(snapshot(migrated))));
        assert.deepEqual(reserves(restored),[hp,1,2]);
        assert.equal(restored.coins,19);
        assert.equal(restored.h.species,species);
      }
    }
  }
});

test('Apple healing stops at 100 and full health keeps the next apple',()=>{
  const g=createGame();
  Object.assign(g.h,{hp:82,tool:4,mana:2,stamina:3,staminaRecovery:-.8});
  const fruit=g.fruit;
  for(let i=0;i<2;i++){
    advance(g,0.65,{press:true,attack:true});
    assert.deepEqual(reserves(g),[100,2,3]);
    assert.equal(g.fruit,fruit-1);
  }
});

test('HUD fills five separate hearts in 20 HP steps and shows a partial heart',()=>{
  const g=createGame(), draw=renderer();
  function hearts(hp) {
    g.h.hp=hp;
    const frame=draw(g,{mode:'play',px:-1,py:-1});
    return Array.from({length:5},(_,i)=>Array.from({length:11},(_,row)=>
      frame.data[(17+row)*frame.w+39+i*16+5]));
  }
  const empty=hearts(0)[0], full=hearts(100)[0];
  assert.notDeepEqual(full,empty);
  for(let i=0;i<=5;i++)
    assert.deepEqual(hearts(i*20),Array.from({length:5},(_,j)=>j<i?full:empty));
  const half=hearts(50);
  assert.notDeepEqual(half[2],full);
  assert.notDeepEqual(half[2],empty);
  assert.deepEqual(half[3],empty);
});

test('positive HP below one survives poison and repeated reload without healing or reviving a fallen hero',()=>{
  for (const spec of [undefined,{generatorVersion:9,size:'small',seed:42}]) {
    const data=snapshot(createGame(undefined,'wolf',spec));
    const g=createGame({...data,hp:3.5,conditions:{poison:{remaining:2,next:STEP}}});
    assert.ok(g.used);
    tick(g,STEP);
    assert.equal(g.h.hp,.5);
    const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
    const first=reload(g);
    assert.ok(first.used);
    assert.equal(first.h.hp,.5);
    const again=reload(first);
    assert.ok(again.used);
    assert.equal(again.h.hp,.5);
    assert.equal(again.h.species,'wolf');
    assert.equal(again.h.conditions.poison.next,g.h.conditions.poison.next);
    for(const hp of [0,-1,NaN,Infinity,'0.5',100.01])
      assert.equal(createGame({...data,hp}).used,false);
    assert.equal(createGame({...data,hp:.5,hpUnit:undefined}).used,false);
    assert.equal(createGame({...data,hp:.5,fallen:true}).used,false);
    const fallen=createGame({...data,hp:0,fallen:true});
    assert.ok(fallen.used && fallen.fallen);
    assert.equal(fallen.h.hp,0);
  }
});
