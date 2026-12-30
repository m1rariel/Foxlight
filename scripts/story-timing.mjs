import { hold as holdMaterial } from './held-material.mjs';
import assert from 'node:assert/strict';
import { createGame, promptFor, snapshot, STEP, tick } from '../game/world.js';
import { handleAncientReward } from '../game/ancient-rewards.js';
import { yesterdayLight } from '../game/ancient-items.js';
import { editPack, selectSlot } from '../game/pack-controls.js';
import { quickItem, stockCount } from '../game/inventory.js';
import { portalPrompt } from '../game/portal.js';
import { unlocked } from '../game/gates.js';
import { fullJourney, portals, regions, rooms, total } from '../game/journey.js';
import { hop } from '../game/slime-motion.js';
import { blocked, blockTarget } from '../game/terrain.js';
import { dashCost, heartHP } from '../game/vitals.js';
import { CELL, materialAt } from '../game/grid.js';
import { BEACON_ITEMS } from '../game/catalog.js';
import { BEACON, beds, ground } from '../game/valley.js';
import { finaleRoute } from '../game/finale.js';
import { createMiniBoss, miniBossTimings } from '../game/mini-boss.js';
import { counter, miniCounter } from './arena-tactics.mjs';
import { craft } from './material-route.mjs';
import { towerColumn } from './finale-route.mjs';
import { reachDungeonRoom } from './dungeon-travel.mjs';

// Reproduction: node scripts/story-timing.mjs [seed=0] [size=small] [digSteps=128]
// Exploration: node scripts/story-timing.mjs --explore
// Controllers observe the simulation to choose the next input. They only
// advance fixed game steps and use the same quick-slot action as the UI.
const args = process.argv.slice(2);
const explore = args.includes('--explore');
const [seedArg = '0', size = 'small', digArg = '128'] = args.filter(arg => arg !== '--explore');
const seed = Number(seedArg);
const digSteps = Number(digArg);
assert.ok(Number.isInteger(digSteps) && digSteps >= 98 && digSteps <= 240);
assert.ok(!explore || seed === 0 && size === 'small', '--explore использует новый мир small/0');
const rules = { mode: 1 };
let game = createGame(undefined, 'fox', { size, seed, generatorVersion: 9 }, rules);
let steps = 0;
let stage = 'Новый мир';
let activity = 'adventure';
let duringSkyDescent = false;
const deaths = [];
const counted = { adventure: 0, peace: 0, unknown: 0 };
const inspect = { press: true, use: true };
const record = (event, details = {}) => console.log(JSON.stringify({
  event, stage, steps, seconds: steps / 120, hp: game.h.hp,
  x: Math.round(game.h.x * 10) / 10, y: Math.round(game.h.y * 10) / 10,
  ...details,
}));
function advance(input) {
  const alive = game.h.hp > 0;
  game.journey.activity = activity;
  counted[activity]++;
  steps++;
  tick(game, STEP, input);
  if (alive && game.h.hp <= 0) {
    const death = { stage, step: steps, seconds: steps / 120, x: game.h.x, y: game.h.y };
    deaths.push(death);
    record('Смерть', { death });
  }
}
function step(input = {}) {
  advance(input);
  if (duringSkyDescent && game.h.hp <= 0 && !game.fallen) {
    for (let i = 0; i < 240 && (game.h.hp <= 0 || game.respawn > 0) && !game.fallen; i++) advance({});
    assert.ok(game.h.hp > 0 && !game.respawn && !game.fallen, 'Респаун на спуске не завершился');
    const death = deaths.at(-1);
    death.respawnStep = steps;
    death.respawnSeconds = steps / 120;
    record('Штатный респаун после спуска', { death });
  }
  assert.ok(game.h.hp > 0 && !game.respawn && !game.fallen, 'Герой погиб');
}
function hold(frames, input = {}) {
  for (let i = 0; i < frames; i++) step(input);
}
function idle(frames) {
  hold(frames);
}
function checkJourney(journey = game.journey) {
  assert.ok(journey && !journey.assisted, 'Нужен штатный замер без assisted');
  for (const [key, count] of Object.entries(counted)) assert.equal(journey[key], count, key);
  assert.equal(total(journey), steps);
}
function mark(key) {
  checkJourney();
  assert.deepEqual(game.journey.marks[key], counted, key);
}
function peaceful(action) {
  activity = 'peace';
  try {
    action();
  } finally {
    activity = 'adventure';
  }
}
function peacefulUse(x, type) {
  peaceful(() => {
    visitType(x, type);
    use(type);
  });
}
function until(limit, done, input, failure) {
  for (let i = 0; i < limit; i++) {
    if (done()) return;
    step(input(i));
  }
  assert.ok(done(), failure);
}
// Allow for jumps and knockback at an average of 80 px/s. Keep the
// original timeout for local movement and a finite limit for distant goals.
const localLimit = 14000;
const travelSteps = x => Math.ceil(Math.abs(x - game.h.x) / (80 * STEP));
function visit(point, ready = () => true, interrupted = () => false, evade = false) {
  let stalled = 0;
  until(Math.max(localLimit, travelSteps(point.x)), () => {
    const h = game.h;
    return interrupted() || Math.abs(h.x - point.x) <= 14 && Math.abs(h.y - point.y) <= 16 &&
      h.grounded && !h.stun && !h.action && Math.abs(h.vx) < 24 && ready();
  }, () => {
    const h = game.h;
    const dx = point.x - h.x, dy = point.y - h.y;
    // When stationary on the island lip, step towards the centre of the gap
    // between the tower and the island before resuming the descent.
    if (duringSkyDescent && h.grounded && !h.vx && dy > CELL && Math.abs(dx) <= 5 &&
        !front(point.x, h.y) && front(point.x + CELL, h.y)) {
      return { left: true, down: true };
    }
    // Only dash through an approaching enemy when there is room before the destination.
    if (evade && h.hp <= heartHP && !h.hurt && !h.dash && h.stamina >= dashCost && Math.abs(dx) > 48 &&
        game.slimes.some(m => m.hp > 0 && !m.respawn && !m.ai?.buried &&
          Math.abs(m.y - hop(m) - h.y) <= 32 && (m.x - h.x) * Math.sign(dx) >= 0 &&
          Math.abs(m.x - h.x) <= 24)) {
      return { left: dx < 0, right: dx > 0, dash: true };
    }
    const tolerance = ready() ? 5 : 1;
    // A one-cell rise can stop the last few steps inside the usual jump radius.
    const lip = h.grounded && !h.vx && Math.abs(dx) > 14 && Math.abs(dx) <= 24 &&
      blocked(game, h.x + Math.sign(dx), h.y);
    stalled = lip ? stalled + 1 : 0;
    return { left: dx < -tolerance, right: dx > tolerance, jump: stalled >= 15 || h.grounded && (dy < -16 || Math.abs(dx) > 24 &&
      !(duringSkyDescent && h.hp <= heartHP && dy > CELL)),
      down: Math.abs(dx) <= 12 && dy > 16 };
  }, 'Не удалось подойти к ' + JSON.stringify(point));
}
function visitType(x, type) {
  visit({ x, y: game.map.ground(x) }, () => promptFor(game)?.type === type);
}
function use(type) {
  assert.equal(promptFor(game)?.type, type);
  step({ press: true, use: true });
  idle(72);
}
const saved = () => JSON.parse(JSON.stringify(snapshot(game)));
function checkpoint(label, verify) {
  const state = saved();
  assert.ok(verify(state), 'Сохранение не содержит этап ' + label);
  record(label);
}
function cutWood(count = 1) {
  const tree = game.nodes.find(n => n.kind === 'tree' && n.x === 32);
  assert.ok(tree, 'Стартовое дерево');
  visit(tree);
  assert.ok(selectSlot(game, {}, 2));
  assert.equal(promptFor(game, 2)?.x, tree.x);
  until(480, () => stockCount(game, 'wood') >= count, () => ({ attack: true }), 'Древесина');
  idle(72);
}
function lightBeacon() {
  stage = 'Маяк';
  visitType(251, 'keeperNote');
  use('keeperNote');
  peacefulUse(201, 'plant');
  cutWood();
  visitType(390, 'ore');
  until(480, () => stockCount(game, 'stone') >= 1, () => ({ use: true }), 'Камень');
  idle(72);
  const slime = game.slimes.find(m => m.tutorial);
  assert.ok(slime, 'Обучающий слизень');
  until(1800, () => stockCount(game, 'spark') >= 1, () => {
    const dx = slime.x - game.h.x;
    const distance = slime.hp > 0 ? 29 : 4;
    return { right: dx > distance, left: dx < -distance, slash: slime.hp > 0, aim: slime.x,
      down: game.h.y < slime.y - 24 && Math.abs(dx) < 35,
      jump: game.h.grounded && Math.abs(dx) > 43 };
  }, 'Искра слизня');
  peacefulUse(201, 'pick');
  rest();
  const supplies = () => BEACON_ITEMS.map(id => stockCount(game, id));
  const before = supplies();
  for (let attempt = 0; attempt < 3; attempt++) {
    visit({ x: BEACON - 24, y: ground(BEACON) }, () => promptFor(game)?.type === 'beacon');
    const hp = game.h.hp;
    use('beacon');
    if (game.lit || game.h.hp >= hp) break;
    assert.deepEqual(supplies(), before, 'Ресурсы списаны при прерванном зажигании');
  }
  assert.deepEqual(supplies(), before.map(n => n - 1), 'Расход ресурсов маяка');
  assert.ok(game.lit && game.knowsSpark);
  checkpoint('Маяк зажжён', save => save.lit && save.keeperNoteRead);
}
function eatAppleIfHurt() {
  if (game.h.hp < 60 && quickItem(game, 4) === 'apple') {
    assert.ok(selectSlot(game, {}, 4));
    step({ press: true, attack: true });
    idle(72);
    assert.ok(selectSlot(game, {}, 1));
  }
}
function mini(site) {
  stage = 'Мини-босс ' + site.biome;
  function equipSword() {
    const app={packFilter:'equipment'};
    if (game.gear.mainHand !== yesterdayLight) {
      const sword = game.pack.cells.findIndex(c => c?.item === yesterdayLight);
      assert.ok(sword >= 0);
      editPack(game,app,'cell:'+sword);
      assert.ok(editPack(game,app,'wear:mainHand'));
    } else editPack(game,app,'wear:mainHand',true);
  }
  if(site.biome==='sky')equipSword();
  if (site.biome === 'sky') {
    // At the tower edge, dodge orbs in place before crossing the gap.
    const robot = game.fruit <= 1 && nearbyEnemy(3 * CELL, m => m.id === 'sky-automaton');
    for (let i = 0; i < 1800 && robot?.hp > 0 && game.slimes.includes(robot); i++) {
      const incoming = game.enemyShots?.some(p => p.kind === 'skyOrb' &&
        Math.abs(p.x - game.h.x) < 55 && p.vx * (game.h.x - p.x) > 0);
      const input = { slash: Math.abs(robot.x - game.h.x) < 3 * CELL, aim: robot.x,
        jump: incoming && game.h.grounded };
      if (i % 45 === 0 && game.knowsSpark && game.h.mana >= 1) input.cast = aimSpark(robot);
      step(input);
    }
  }
  visit(site, () => promptFor(game)?.type === 'miniSign');
  if (site.biome === 'sky') {
    // A phantom can blink behind the hero during the fight. Stay on the island when following it.
    const phantom = game.slimes.find(m => m.id === 'moon-phantom' && m.hp > 0 &&
      Math.abs(m.x - game.h.x) <= 12 * CELL && Math.abs(m.y - game.h.y) < CELL);
    if (phantom) {
      until(1800, () => phantom.hp <= 0 || !game.slimes.includes(phantom) ||
        Math.abs(phantom.x - game.h.x) > 12 * CELL, () => {
          const dx = phantom.x - game.h.x;
          const safe = !!front(game.h.x + Math.sign(dx) * CELL, game.h.y);
          return { slash: true, aim: phantom.x, right: safe && dx > 22, left: safe && dx < -22 };
        }, 'Фантом остался у знака');
      visit(site, () => promptFor(game)?.type === 'miniSign');
      eatAppleIfHurt();
    }
    // Don't summon a second opponent while a guard is already in sword range.
    const guard = game.slimes.find(m => m.id === 'winged-guard' && m.hp > 0 &&
      Math.abs(m.x - game.h.x) <= 40 && Math.abs(m.y - hop(m) - game.h.y + 7) <= 31);
    if (guard) {
      // If the approach ends beside a gap, step back toward the sign while fighting.
      const exposed = !front(game.h.x + Math.sign(game.h.x - site.x) * CELL, site.y);
      until(1200, () => guard.hp <= 0 || !game.slimes.includes(guard),
        i => {
          const dx = game.h.x - site.x;
          const edge = exposed && !front(game.h.x + Math.sign(dx) * CELL, site.y);
          const input = { slash: true, aim: guard.x, left: edge && dx > 0, right: edge && dx < 0 };
          if (i >= 900 && i % 45 === 0 && game.knowsSpark && game.h.mana >= 1 && Math.abs(guard.x - game.h.x) > 40)
            input.cast = aimSpark(guard);
          return input;
        }, 'Страж остался у знака');
      visit(site, () => promptFor(game)?.type === 'miniSign');
      eatAppleIfHurt();
    }
    // Fight from the sign before summoning. Avoid chasing
    // over the island edge or aiming through an enemy overlapping the hero.
    const ranged = m => ['cloud-drake', 'sky-automaton', 'star-deer', 'storm-spirit'].includes(m.id);
    function defendSign(threat, limit) {
      for (let i = 0; i < limit && threat.hp > 0 && game.slimes.includes(threat); i++) {
        const input = { slash: Math.abs(threat.x - game.h.x) < 3 * CELL, aim: threat.x };
        if (game.knowsSpark && game.h.mana >= 1 && i % 45 === 0) input.cast = aimSpark(threat);
        step(input);
      }
    }
    // Only trade shots with a distant spirit if we can heal on the return.
    const threat = nearbyEnemy(14 * CELL, m => ranged(m) &&
      (Math.abs(m.x - game.h.x) <= 8 * CELL || m.id === 'storm-spirit' && game.fruit >= 2));
    if (game.h.hp <= 4 * heartHP && threat && Math.abs(threat.x - game.h.x) >= CELL / 2) {
      const close = Math.abs(threat.x - game.h.x) <= 3 * CELL;
      const attempts = threat.id === 'storm-spirit' && Math.abs(threat.x - site.x) > 9 * CELL ? 4 :
        close || threat.id === 'cloud-drake' || threat.id === 'storm-spirit' ? 2 : 1;
      for (let attempt = 0; attempt < attempts && threat.hp > 0 && game.slimes.includes(threat); attempt++) {
        defendSign(threat, close ? 600 : 480);
        visit(site, () => promptFor(game)?.type === 'miniSign');
        eatAppleIfHurt();
      }
    }
    // A ranged hit while eating can push the hero outside the interaction radius.
    if (promptFor(game)?.type !== 'miniSign') {
      const attacker = nearbyEnemy(12 * CELL, ranged);
      if (attacker) defendSign(attacker, 480);
      eatAppleIfHurt();
      visit(site, () => promptFor(game)?.type === 'miniSign');
    }
  }
  if (!game.h.grounded) visit(site, () => promptFor(game)?.type === 'miniSign');
  step({ press: true, use: true });
  assert.equal(game.miniBoss?.biome, site.biome, game.toast);
  until(site.biome==='sky'?10800:5400, () => game.miniWins.has(site.biome), i => {
    const boss = game.miniBoss;
    assert.ok(boss, 'Герой вышел из зоны мини-босса до победы');
    const dx = boss.x - game.h.x;
    if (game.h.hp<=40 && game.fruit && !game.h.action && !game.h.hurt && !game.h.stun &&
        quickItem(game,4)==='apple') {
      selectSlot(game,{},4);
      return {press:true,attack:true};
    }
    if(site.biome==='sky' && !game.h.action && game.h.tool!==0) equipSword();
    const dodge=miniCounter(game);
    if(dodge)return dodge;
    if (['desert', 'jungle', 'frost', 'crystal', 'depths'].includes(site.biome) && boss.attack) {
      const windup = miniBossTimings(site.biome).warning;
      if (boss.phase === 'attack' || boss.phase === 'warning' && boss.time >= windup - .55) {
        const target = site.biome === 'desert' || site.biome === 'depths'
          ? boss.attack.targetX + (game.h.x < boss.x ? -52 : 52)
          : boss.x - boss.dir * 34;
        const dodge = Math.max(boss.arena.left + 5, Math.min(boss.arena.right - 5, target));
        return { left: game.h.x > dodge + 4, right: game.h.x < dodge - 4,
          jump: game.h.grounded && boss.time >= windup - .24 };
      }
    }
    // During the aerial warning the target is beyond a level sword swing.
    const strike = { left: dx < -28, right: dx > 28, slash: true, aim: boss.x };
    if (site.biome === 'sky' && boss.phase === 'warning' && game.knowsSpark &&
        game.h.mana >= 1 && i % 30 === 0) {
      const underFire = game.slimes.some(m => m.id === 'sky-automaton' && m.hp > 0 &&
        Math.abs(m.x - game.h.x) < 80 && Math.abs(m.y - game.h.y) <= CELL);
      if (game.h.hp <= 40 || underFire) strike.cast = { x: boss.x, y: boss.y - 12 };
    }
    return strike;
  }, 'Мини-босс остался жив');
  mark('mini:' + site.biome);
  checkpoint('Мини-босс побеждён', save => save.miniSites.some(p => p.biome === site.biome && p.hp === 0));
  // The final sword swing may still be in progress when the win is recorded.
  if (site.biome === 'sky' && game.h.hp <= heartHP && quickItem(game, 4) === 'apple') {
    for (let i = 0; i < 72 && (game.h.action || game.h.hurt > 0 || game.h.stun); i++) step();
    eatAppleIfHurt();
  }
  idle(96);
}
function moveArena(x, jump = false) {
  until(900, () => Math.abs(game.expedition.x - x) <= 1.5 && game.expedition.grounded, () => {
    const room = game.expedition;
    return { left: room.x > x + 1.5, right: room.x < x - 1.5, jump: jump && room.grounded && Math.abs(room.x - x) > 2 };
  }, 'Путь по арене к ' + x);
}
function enter(gate) {
  assert.ok(gate, 'Вход отсутствует');
  assert.ok(unlocked(game, gate), 'Портал заперт');
  visit(gate, () => promptFor(game)?.type === 'portal');
  step(inspect);
  assert.equal(game.expedition?.portal, gate);
}
function arena(gate, enhanced = false) {
  stage = (enhanced ? 'Усиленная арена ' : 'Арена ') + gate.biome;
  enter(gate);
  moveArena(-96);
  step({ press: true, use: true });
  assert.ok(game.expedition.boss);
  assert.equal(!!game.expedition.boss.enhanced, enhanced);
  const wins = enhanced ? game.bossRematchWins : game.bossWins;
  if (gate.biome === 'depths') {
    // The highest ledge needs a jump from the middle ledge.
    moveArena(40, true);
    step({ right: true, jump: true });
  }
  moveArena(106, true);
  // Real input only. Sidestep the storm and low-gravity strikes, jump the ground attacks.
  until(24000, () => wins.has(gate.biome), () => counter(game), 'Босс арены остался жив');
  mark((enhanced ? 'again:' : 'boss:') + gate.biome);
  checkpoint(enhanced ? 'Усиленная победа' : 'Руна получена',
    save => (enhanced ? save.bossRematchWins : save.bossWins).includes(gate.biome));
  moveArena(-176, true);
  step({ press: true, use: true });
  assert.ok(!game.expedition, 'Не удалось выйти из арены');
}
function rest() {
  const poisoned = () => game.h.conditions?.poison && game.h.hp < heartHP / 2 &&
    !game.h.stun && !game.h.action && game.h.hurt <= 0 && quickItem(game, 4) === 'apple';
  visit({ x: 109, y: game.map.ground(109) }, () => promptFor(game)?.type === 'home', poisoned, true);
  if (poisoned()) {
    eatAppleIfHurt();
    visitType(109, 'home');
  }
  peaceful(() => use('home'));
}

const front = (x, y) => materialAt(game.grid, x, y, 'front', game.map.baseAt);
function mineDirt(needed) {
  stage = 'Добыча земли';
  assert.ok(selectSlot(game, {}, 1));
  for (let x = 56; x >= -384 && stockCount(game, 'dirt') < needed; x -= CELL) {
    const y = game.map.ground(x);
    if (front(x, y) !== 'dirt') continue;
    // Two more columns can yield four blocks before the trip home to rest.
    if (game.h.hp <= 25 && needed - stockCount(game, 'dirt') > 4) eatAppleIfHurt();
    visit({ x, y });
    for (const top of [y, y + CELL]) {
      if (stockCount(game, 'dirt') >= needed) break;
      const block = { x, y: top };
      if (front(x, top) !== 'dirt' || !blockTarget(game, block)?.ok) break;
      const before = stockCount(game, 'dirt');
      for (let attempt = 0; attempt < 3; attempt++) {
        const hp = game.h.hp, recovering = game.h.hurt > 0;
        step({ block });
        // A full starter dig needs 98 ticks. Include time to land and aim again.
        if (game.h.hp <= heartHP && quickItem(game, 4) !== 'apple' && game.knowsSpark) {
          for (let i = 0; i < digSteps; i++) {
            const target = i % 30 === 0 && game.h.mana >= 1 && nearbyEnemy(72);
            const cast = target && aimSpark(target);
            step(cast ? { cast } : {});
          }
        } else idle(digSteps);
        const damage = hp - game.h.hp;
        if (damage > 0 && game.h.hurt <= 0 && game.h.hp <= damage * 1.5) eatAppleIfHurt();
        // Knockback can interrupt a swing or prevent the next swing from starting.
        if (stockCount(game, 'dirt') !== before || (damage <= 0 && !recovering) ||
            front(x, top) !== 'dirt' || attempt === 2) break;
        if (!blockTarget(game, block)?.ok) {
          const enemy = game.slimes.find(m => m.hp > 0 &&
            Math.abs(m.x - game.h.x) <= 48 && Math.abs(m.y - game.h.y) <= 55);
          if (enemy) {
            // After four seconds of stationary defence, close the gap for up to three more.
            until(840, () => enemy.hp <= 0 || !game.slimes.includes(enemy) || Math.abs(enemy.x - game.h.x) > 72,
              i => (i >= 480 && game.knowsSpark && fightNearby(72, i)) ||
                ({ slash: true, aim: enemy.x, jump: game.h.grounded && enemy.y < game.h.y - 36 }),
              'Не удалось отбиться при добыче');
          }
          visit({ x, y }, () => blockTarget(game, block)?.ok);
        }
      }
      assert.equal(stockCount(game, 'dirt'), before + 1, 'Добыча земли ' + JSON.stringify(block));
    }
  }
  assert.ok(stockCount(game, 'dirt') >= needed, 'Не хватило доступной земли');
  record('Земля добыта', { dirt: stockCount(game, 'dirt') });
}
function ascend(site, gate) {
  const x = towerColumn(game, site, gate);
  const surface = game.map.ground(x);
  mineDirt(Math.ceil((surface - site.y) / CELL) + 2);
  rest();
  // Both preceding victories and combat practice are earned on this route.
  stage='Меч маяка';
  visit({x:BEACON,y:ground(BEACON)});
  const app={beaconTab:'rewards'};
  handleAncientReward(game,app,'reward:select:'+yesterdayLight);
  assert.ok(handleAncientReward(game,app,'reward:take'),String(game.professions.combat.xp));
  record('Получен Вчерашний свет');
  const base = { x: Math.floor(x / CELL) * CELL + 8, y: surface };
  const far = travelSteps(base.x) > localLimit;
  if (far || game.fruit < (size === 'large' ? 3 : 2)) {
    stage = 'Припасы для дальней дороги';
    // Two harvests for the outward and return legs. Include all growing time.
    for (let cycle = 0; cycle < (far ? 2 : 1); cycle++) {
      for (const x of beds) peacefulUse(x, 'plant');
      for (const x of beds) peacefulUse(x, 'pick');
    }
    record('Запасы', { apples: stockCount(game, 'apple') });
  }
  stage = 'Путь к основанию башни';
  travelWithFood(base, 2 * heartHP);
  if (game.h.y > surface) {
    // A neighbouring step can be within visit tolerance but below the foundation.
    step({ jump: true });
    visit(base, () => game.h.y === surface);
  }
  record('Основание башни', { column: x, surface });
  buildTower(x, site.y);
  eatAppleIfHurt();
  return { x, surface };
}
function buildTower(x, altitude, reuseX, stone = false, tallSteps = false) {
  stage = stone ? 'Подъём из шахты' : 'Подъём на Небесные острова';
  assert.ok(selectSlot(game, {}, 1));
  while (game.h.y > altitude) {
    // A hit during the apple animation can knock the hero off the last step.
    if (!game.h.grounded) until(180, () => game.h.grounded,
      () => ({ left: game.h.x > x + 2, right: game.h.x < x - 2 }), 'Не вернулся на башню');
    const startY = game.h.y;
    const center = Math.floor(x / CELL) * CELL + 8;
    const tall = tallSteps && [3, 2].find(cells => {
      const top = startY - cells * CELL;
      return top >= altitude && !front(x, top) && !blocked(game, center, top - 4);
    });
    const y = startY - (tall || 1) * CELL;
    if (reuseX !== undefined && front(reuseX, y) === 'dirt') {
      const mine = { x: reuseX, y };
      assert.ok(blockTarget(game, mine)?.ok, 'Не достигнут блок прежней башни');
      assert.ok(selectSlot(game,{},1));
      step({ block: mine });
      idle(128);
      assert.equal(front(reuseX, y), null);
    }
    if (stone && stockCount(game, 'stone') + stockCount(game, 'dirt') === 0) {
      const wall = [startY - CELL, startY, startY - 2 * CELL, startY + CELL]
        .flatMap(row => [-CELL, CELL, -2 * CELL, 2 * CELL].map(dx => ({ x: x + dx, y: row })))
        .find(block => ['stone', 'dirt'].includes(front(block.x, block.y)) && blockTarget(game, block)?.ok);
      assert.ok(wall, 'Нет доступной породы для следующей ступени');
      assert.ok(selectSlot(game,{},1));
      step({ block: wall });
      idle(128);
      assert.ok(stockCount(game, 'stone') + stockCount(game, 'dirt') > 0, 'Порода не добыта для ступени');
    }
    const material = stone && !stockCount(game, 'dirt') ? 'stone' : 'dirt';
    holdMaterial(game,material);
    const block = { x, y, place: true, material };
    const before = stockCount(game, material);
    for (let attempt = 0; attempt < 3; attempt++) {
      const hpBeforeJump = game.h.hp;
      if (tall) {
        // Start the placement on the upswing so the hero clears the higher block.
        step({ jump: true });
        until(38, () => game.h.y <= y + 12, () => ({}), 'Не достигнута высота для высокой ступени');
        step({ block });
      } else {
        step({ jump: true, block });
      }
      // A hit on the descent can launch the hero upwards a second time.
      until(160, () => game.h.grounded && !game.h.action, i => {
        if (i === 100) assert.ok(!game.h.grounded && game.h.hp < hpBeforeJump, 'Затянувшийся прыжок без удара');
        const input = { left: game.h.x > center + 2, right: game.h.x < center - 2 };
        if (!stone && game.h.hp <= 3 * heartHP && game.knowsSpark && game.h.mana >= 1 && i % 15 === 0) {
          const bird = nearbyEnemy(96, m => m.id === 'owl' || m.id === 'magpie');
          if (bird) input.cast = aimSpark(bird);
        }
        return input;
      }, 'Приземление на блок башни');
      // Retry only a hit that cancelled placement and left the same footing and supply.
      if (front(x, y) || game.h.hp >= hpBeforeJump || game.h.y !== startY) break;
      assert.equal(stockCount(game, material), before, 'Прерванная постройка потратила блок');
    }
    assert.equal(stockCount(game, material), before - 1, 'Расход блока башни');
    assert.equal(front(x, y), material, 'Не установлен блок башни ' + JSON.stringify(block));
    assert.ok(game.h.y <= y, 'Герой промахнулся мимо блока башни');
    if (!stone && game.h.hp <= heartHP) eatAppleIfHurt();
  }
  record(stone ? 'Выход из шахты' : 'Небесная высота достигнута', { dirt: stockCount(game, 'dirt') });
}
function descendTo(point) {
  const deathCount = deaths.length;
  duringSkyDescent = true;
  try {
    visit(point, () => true, () => deaths.length !== deathCount);
  } finally {
    duringSkyDescent = false;
  }
  return deaths.length === deathCount;
}
// Dig through the base from the landing side so the column does not trap the return route.
function passTower({ x, surface }) {
  stage = 'Спуск и проход через основание башни';
  const left = Math.floor(x / CELL) * CELL;
  const side = left + CELL + 12;
  let approach = game.map.ground(side);
  if (!descendTo({ x: side, y: approach })) {
    // After respawn only a column between home and the beacon blocks the route.
    if (game.h.x >= left || left + CELL > BEACON) return;
    const homeSide = left - 12;
    approach = game.map.ground(homeSide);
    visit({ x: homeSide, y: approach });
  }
  assert.ok(selectSlot(game, {}, 1));
  // The landing can be a cell above the base. Open the visible face
  // first, then retry the lower block once the corner is exposed.
  const blocks = [];
  for (let y = surface - CELL; y >= Math.min(surface, approach) - 3 * CELL; y -= CELL) {
    if (front(x, y) === 'dirt') blocks.push({ x, y });
  }
  while (blocks.length) {
    const index = blocks.findIndex(block => blockTarget(game, block)?.ok);
    assert.ok(index >= 0, 'Нет доступного блока в основании ' + JSON.stringify(blocks));
    const [block] = blocks.splice(index, 1);
    step({ block });
    idle(128);
    assert.equal(front(x, block.y), null, 'Не удалось расчистить проход ' + JSON.stringify(block));
  }
  record('Проход под башней открыт');
}

function travelWithFood(destination, threshold) {
  const needsFood = () => game.h.hp <= threshold && !game.h.stun && !game.h.action &&
    game.h.hurt <= 0 && quickItem(game, 4) === 'apple';
  visit(destination, undefined, needsFood, true);
  while (needsFood()) {
    const apples = stockCount(game, 'apple');
    eatAppleIfHurt();
    // An interrupted use must not leave the route trying the same apple forever.
    if (stockCount(game, 'apple') >= apples) return visit(destination);
    visit(destination, undefined, needsFood, true);
  }
}

function reportJourney() {
  checkJourney();
  const savedJourney = saved().journey;
  checkJourney(savedJourney);
  assert.deepEqual(savedJourney.marks, game.journey.marks);
  for (const [key, entry] of Object.entries(savedJourney.marks)) {
    assert.equal(entry.unknown, 0, key);
    assert.ok(entry.adventure <= counted.adventure && entry.peace <= counted.peace, key);
  }
  const missing = ['finale', ...regions.flatMap(id => ['visit', 'mini', 'boss', 'again'].map(kind => kind + ':' + id)),
    ...rooms.map(id => 'room:' + id), ...portals.map(id => 'portal:' + id)]
    .filter(key => !savedJourney.marks[key]);
  record('Итог замера', { journey: savedJourney, full: fullJourney(savedJourney) ?? null, missing, deaths });
}
function goRoom(x, input = {}, ready = () => true) {
  until(1450, () => Math.abs(game.expedition.x - x) <= 3 && ready(), () => {
    const s = game.expedition;
    return { ...input, right: s.x < x - 3, left: s.x > x + 3,
      jump: input.jump && (s.grounded || input.up && s.y < 5) };
  }, 'Не достигнута точка помещения x=' + x);
}
function settleRoom(y) {
  until(180, () => game.expedition.y === y && game.expedition.vy === 0, () => ({}), 'Не достигнут ярус y=' + y);
}
function exitRoom() {
  step(inspect);
  assert.ok(!game.expedition, 'Не удалось выйти из помещения');
}
function colorGate(gate) {
  stage = 'Портал ' + (gate === game.greenPortal ? 'green' : gate?.color);
  enter(gate);
  reachDungeonRoom(game, step);
  const color = gate.color ?? 'green';
  if (color === 'green') {
    goRoom(168);
    step(inspect);
    assert.ok(gate.claimed, 'Зелёный сундук не открыт');
  } else {
    goRoom(176);
  }
  goRoom(-176);
  exitRoom();
  mark('portal:' + color);
  record('Цветной портал пройден', { color });
}
function trailRoom() {
  goRoom(-112);
  step(inspect);
  goRoom(48);
  step(inspect);
  goRoom(-64);
  step({ jump: true });
  settleRoom(-48);
  goRoom(-32);
  step(inspect);
  goRoom(160);
  step(inspect);
  assert.equal(game.expedition.progress, 15, 'Не осмотрена вся тропа');
  goRoom(-176);
  settleRoom(0);
}
function platformRoom(id) {
  const jump = { jump: true };
  if (id === 130) {
    for (const x of [-96, 96]) goRoom(x, { down: true });
    hold(100, { up: true });
    goRoom(184, { up: true, jump: true });
    settleRoom(-24);
  } else if (id === 134) {
    for (const [x, y] of [[-100, -28], [-44, -52], [48, -40]]) {
      goRoom(x, jump);
      settleRoom(y);
    }
    step(jump);
    hold(72, { right: true });
    goRoom(176, jump);
    settleRoom(-88);
  } else if (id === 135) {
    for (const [x, y] of [[-80, -28], [0, -56], [80, -84], [176, -92]]) {
      goRoom(x, jump);
      settleRoom(y);
    }
  } else {
    for (const [x, y] of [[-80, 0], [-4, -16], [72, 0], [184, -8]]) {
      goRoom(x, jump);
      settleRoom(y);
    }
  }
  step(inspect);
  assert.ok(game.expedition.roomSeen, 'Предмет не осмотрен');
  if (id === 130) {
    for (const x of [96, -96]) goRoom(x, { down: true });
    hold(100, { up: true });
    goRoom(-176, { up: true, jump: true });
  } else if (id === 134) {
    goRoom(48);
    idle(90);
    goRoom(-176, jump);
  } else if (id === 135) {
    goRoom(80);
    hold(100, { down: true });
    goRoom(-176);
  } else {
    for (const [x, y] of [[72, 0], [-4, -16], [-80, 0], [-176, 0]]) {
      goRoom(x, jump);
      settleRoom(y);
    }
  }
  settleRoom(0);
}
function roomRoute(gate) {
  assert.ok(gate, 'Вход в подземелье отсутствует');
  const id = gate.room;
  stage = 'Подземелье ' + id;
  enter(gate);
  reachDungeonRoom(game, step);
  if (id === 126) {
    goRoom(-120);
    assert.match(portalPrompt(game), /Сесть/);
    step(inspect);
    until(450, () => game.expedition.roomSeen && !game.expedition.riding, () => ({}), 'Поездка до штольни');
    step(inspect);
    until(450, () => !game.expedition.riding, () => ({}), 'Обратная поездка');
    goRoom(-176);
  } else if (id === 132) {
    goRoom(151);
    assert.ok(game.expedition.roomSeen, 'Двор крепости не достигнут');
    goRoom(-176);
  } else if ([130, 134, 135, 137].includes(id)) {
    platformRoom(id);
  } else {
    trailRoom();
  }
  exitRoom();
  mark('room:' + id);
  record('Подземелье пройдено', { room: id });
}
function campWood() {
  const tree = game.nodes.find(n => n.kind === 'tree' && n.x === 32);
  assert.ok(tree);
  // Repair the two soil blocks dug at the starter tree for the sky route.
  const neighbor = tree.x + 24;
  visit({ x: neighbor, y: game.map.ground(neighbor) + 2 * CELL });
  assert.ok(selectSlot(game, {}, 1));
  for (const y of [tree.y + CELL, tree.y]) {
    const block = { x: tree.x + 8, y, place: true, material: 'dirt' };
    if (front(block.x, y)) continue;
    holdMaterial(game,'dirt');
    assert.ok(blockTarget(game, block)?.ok, 'Не удалось восстановить подход к дереву');
    step({ block });
    idle(84);
    assert.equal(front(block.x, y), 'dirt');
  }
  while (stockCount(game, 'wood') < 6) {
    if (tree.respawn > 0) {
      until(6500, () => tree.respawn <= 0, () => ({}), 'Дерево не выросло');
      // Regrowth now finishes one tick earlier. Replay the recorded input on
      // its original tick so later encounters stay comparable across builds.
      assert.ok(tree.hp > 0);
      step();
      assert.equal(tree.respawn, 0);
    }
    const before = stockCount(game, 'wood');
    cutWood(before + 1);
  }
}
function makeCampfire() {
  stage = 'Изготовление походного костра';
  rest();
  campWood();
  assert.ok(selectSlot(game, {}, 1));
  for (let x = 56; stockCount(game, 'stone') < 4 && x >= -32; x -= CELL) {
    const y = game.map.ground(x) + 2 * CELL;
    if (front(x, y) !== 'stone' || front(x, y - CELL)) continue;
    visit({ x, y });
    const block = { x, y };
    assert.ok(blockTarget(game, block)?.ok);
    step({ block });
    idle(128);
  }
  assert.ok(stockCount(game, 'stone') >= 4, 'Не удалось добыть камень для костра');
  visit({ x: 288, y: game.map.ground(288) });
  craft(game, 'R001', true);
  craft(game, 'R157');
  assert.equal(stockCount(game, 'campfire'), 1);
  record('Походный костёр изготовлен');
}
function camp(x) {
  stage = 'Отдых у походного костра';
  const point = { x, y: game.map.ground(x) };
  visit(point);
  if (game.map.biomeAt(x, 0) === 'frost') {
    for (let i = 0; i < 720; i++) {
      const fight = fightNearby(90, i);
      if (!fight) break;
      step(fight);
    }
    visit(point);
  }
  assert.ok(selectSlot(game, {}, 1));
  const bodyX = Math.floor(game.h.x / CELL) * CELL;
  const options = [16, -16, 32, -32].map(dx => {
    const x = bodyX + dx + 8;
    return { x, y: game.map.ground(x) - CELL, place: true, material: 'campfire' };
  });
  const block = options.find(b => blockTarget(game, b)?.ok);
  holdMaterial(game,'campfire');
  assert.ok(block, 'Нет места для костра');
  step({ block });
  idle(84);
  const fire = game.decor.find(d => d.item === 'campfire' && d.x === Math.floor(block.x / CELL) * CELL && d.y === block.y);
  assert.ok(fire, 'Костёр не установлен');
  visit({ x: block.x, y: block.y + CELL }, () => promptFor(game)?.entity === fire);
  use('fire');
  assert.ok(selectSlot(game,{},1));
  const remove = { x: block.x, y: block.y };
  step({ block: remove });
  idle(84);
  if (!stockCount(game, 'campfire')) {
    until(900, () => stockCount(game, 'campfire') === 1, i => {
      const fight = fightNearby(65, i);
      if (fight) return fight;
      const dx = block.x - game.h.x;
      if (Math.abs(dx) > 24) return { left: dx < 0, right: dx > 0, jump: game.h.grounded };
      return { block: remove };
    }, 'Костёр не удалось забрать');
    idle(72);
  }
}
function nearbyEnemy(radius, filter = () => true) {
  const h = game.h;
  const targets = game.slimes.filter(m => m.hp > 0 && !m.respawn && !m.ai?.buried &&
    Math.abs(m.y - h.y) <= 68 && Math.abs(m.x - h.x) <= radius && filter(m));
  targets.sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x));
  return targets[0];
}
function aimSpark(target) {
  return { x: target.x, y: target.y - hop(target) - 12 };
}
function fightNearby(radius, i, filter) {
  const h = game.h;
  const target = nearbyEnemy(radius, filter);
  if (!target) return null;
  const dx = target.x - h.x;
  return { left: dx < -24, right: dx > 24, slash: Math.abs(dx) < 70, aim: target.x,
    jump: h.grounded && (Math.abs(dx) > 35 || h.y - target.y > 24),
    ...(i % 60 === 0 && game.knowsSpark && h.mana >= 1 ? { cast: aimSpark(target) } : {}) };
}
function unlockPurple(gate) {
  stage = 'Десять побед в Грибном лесу';
  const site = game.miniSites.find(p => p.biome === 'mushroom');
  visit(site);
  for (let i = 0; i < 18000 && !unlocked(game, gate); i++) {
    if (game.h.hp < 40) {
      stage = 'Лечение в Грибном лесу';
      visitType(-511, 'fire');
      use('fire');
      stage = 'Десять побед в Грибном лесу';
    }
    const fight = fightNearby(230, i, m => game.map.biomeAt(m.x, m.y - 1) === 'mushroom');
    const target = i % 680 < 340 ? gate.x - 100 : site.x - 20;
    step(fight ?? { left: game.h.x > target + 7, right: game.h.x < target - 7,
      jump: game.h.grounded && Math.abs(game.h.x - target) > 25 });
  }
  assert.ok(unlocked(game, gate), 'Побед в Грибном лесу: ' + game.forestWins);
  record('Элитное подземелье открыто', { forestWins: game.forestWins });
}
function excavate(point, approachX = point.x, underground = false) {
  stage = 'Шахта к ' + (point.room ?? point.biome);
  const x = Math.floor(approachX / CELL) * CELL + 8;
  const surface = game.map.ground(x);
  visit({ x, y: underground ? game.h.y : surface }, () => Math.abs(game.h.x - x) <= 2);
  assert.ok(selectSlot(game, {}, 1));
  while (game.h.y < point.y - 12) {
    const y = Math.floor(game.h.y / CELL) * CELL;
    const block = { x, y };
    assert.ok(blockTarget(game, block)?.ok, 'Не доступен пол шахты ' + JSON.stringify(block));
    step({ block });
    until(190, () => !front(x, y) && game.h.grounded && !game.h.action, () => ({
      left: game.h.x > x + 1, right: game.h.x < x - 1,
    }), 'Не удалось углубить шахту ' + JSON.stringify(block));
    assert.ok(game.h.y > y, 'Герой остался над выемкой');
  }
  record('Достигнута глубина входа', { target: point });
  return { x, surface };
}
function returnShaft({ x, surface }, ledge = false) {
  stage = 'Подъём из шахты';
  visit({ x, y: game.h.y - (ledge ? CELL : 0) }, () => Math.abs(game.h.x - x) <= 2);
  buildTower(x, surface, undefined, true, ledge);
}
function openDepthPassage(gate, shaftX) {
  if (game.h.y > gate.y) buildTower(shaftX + 8, gate.y, undefined, true);
  stage = 'Боковой проход к ' + (gate.room ?? gate.biome);
  assert.equal(game.h.y, gate.y, 'Шахта не вышла на уровень портала');
  for (let x = shaftX + CELL + 8; x <= gate.x + 8; x += CELL) {
    for (const y of [gate.y - 16, gate.y - 32]) {
      const block = { x, y };
      if (!front(x, y)) continue;
      assert.ok(blockTarget(game, block)?.ok, 'Не достигнута стенка бокового прохода');
      step({ block });
      idle(128);
      assert.equal(front(x, y), null);
    }
    visit({ x, y: gate.y });
  }
}
function exploreWorld(storyTower) {
  record('Цели исследования', { gates: game.gates, miniSites: game.miniSites, green: game.greenPortal });
  const color = id => game.gates.find(gate => gate.color === id);
  const room = id => game.gates.find(gate => gate.room === id);
  const red = id => game.gates.find(gate => gate.color === 'red' && gate.biome === id);
  colorGate(color('blue'));
  roomRoute(room(133));
  rest();
  arena(red('valley'), true);
  rest();
  roomRoute(room(131));
  arena(red('mushroom'), true);
  makeCampfire();
  colorGate(game.greenPortal);
  colorGate(color('gold'));
  roomRoute(room(128));
  roomRoute(room(129));
  const pair = biome => {
    const site = game.miniSites.find(site => site.biome === biome);
    if (biome !== 'frost') camp(site.x - 104);
    mini(site);
    if (biome === 'desert') camp(red(biome).x - 96);
    arena(red(biome));
  };
  pair('desert');
  arena(red('desert'), true);
  stage = 'Передышка у восточного костра';
  visitType(1466, 'fire');
  use('fire');
  roomRoute(room(130));
  pair('jungle');
  arena(red('jungle'), true);
  rest();
  unlockPurple(color('purple'));
  colorGate(color('purple'));
  rest();
  const skyGate = red('sky');
  const skyX = storyTower.x + CELL;
  const surface = game.map.ground(skyX);
  stage = 'Земля для восстановления пути наверх';
  assert.ok(selectSlot(game, {}, 1));
  for (const x of [72, 152, 168, 184, 232, 248]) {
    const y = game.map.ground(x);
    if (front(x, y) !== 'dirt') continue;
    visit({ x, y });
    const block = { x, y };
    if (!blockTarget(game, block)?.ok) continue;
    step({ block });
    idle(128);
  }
  stage = 'Путь к башне';
  visit({ x: skyX + 24, y: game.map.ground(skyX + 24) });
  visit({ x: skyX, y: surface });
  buildTower(skyX, skyGate.y, storyTower.x);
  roomRoute(room(135));
  arena(skyGate, true);
  stage = 'Спуск с Небесных островов к западу от башни';
  const landingX = skyX - 100;
  descendTo({ x: landingX, y: game.map.ground(landingX) });
  rest();
  roomRoute(room(132));
  roomRoute(room(134));
  rest();
  for (const id of [126, 127]) {
    const gate = room(id);
    const shaft = excavate(gate);
    roomRoute(gate);
    returnShaft(shaft);
  }
  rest();
  camp(-2576);
  pair('frost');
  arena(red('frost'), true);
  rest();
  const crystalSite = game.miniSites.find(site => site.biome === 'crystal');
  const crystalShaft = excavate(crystalSite, crystalSite.x + 32);
  if (!createMiniBoss(game, crystalSite)) {
    stage = 'Расчистка площадки мини-босса Кристальных пещер';
    const oldShaftX = room(127).x + 8;
    visit({ x: oldShaftX + 30, y: crystalSite.y });
    assert.ok(selectSlot(game, {}, 1));
    for (const y of [crystalSite.y - 16, crystalSite.y - 32]) {
      const block = { x: oldShaftX, y };
      if (!front(block.x, block.y)) continue;
      assert.ok(blockTarget(game, block)?.ok, 'Не достигнут блок старой шахты');
      step({ block });
      idle(128);
      assert.equal(front(block.x, block.y), null);
    }
    assert.ok(createMiniBoss(game, crystalSite), 'Площадка у знака всё ещё перекрыта');
  }
  mini(crystalSite);
  returnShaft(crystalShaft);
  rest();
  const crystalGate = red('crystal');
  const crystalArenaShaft = excavate(crystalGate);
  arena(crystalGate);
  arena(crystalGate, true);
  returnShaft(crystalArenaShaft);
  rest();
  for (const x of [-2580, -4700, -6700, -7860]) camp(x);
  const depthSite = game.miniSites.find(site => site.biome === 'depths');
  const depthAnchor = depthSite.x + 48;
  excavate(depthSite, depthAnchor);
  mini(depthSite);
  for (const id of [136, 137]) {
    const gate = room(id);
    excavate(gate, depthAnchor, true);
    openDepthPassage(gate, depthAnchor);
    roomRoute(gate);
  }
  const depthGate = red('depths');
  const depthShaft = excavate(depthGate, depthAnchor, true);
  openDepthPassage(depthGate, depthAnchor);
  arena(depthGate);
  arena(depthGate, true);
  returnShaft(depthShaft, true);
  for (const x of [-7860, -6700, -4700, -2580]) camp(x);
  stage = 'Возвращение домой после Глубин';
  // Land between the two crystal shafts before jumping over the second gap.
  visit({ x: crystalShaft.x + CELL, y: crystalShaft.surface });
  rest();
  const blackX = skyX - CELL;
  const blackSurface = game.map.ground(blackX);
  visit({ x: blackX, y: blackSurface });
  buildTower(blackX, skyGate.y, skyX);
  colorGate(color('black'));
  assert.deepEqual(fullJourney(game.journey), counted, 'Отсутствуют метки полного прохождения');
}

try {
  assert.equal(STEP, 1 / 120);
  assert.deepEqual([game.rules.mode, game.rules.hp, game.rules.damage, game.rules.wear], [1, 100, 100, 100]);
  record('Старт', { seed, size, sites: game.miniSites.filter(p => finaleRoute.some(r => r.biome === p.biome)),
    redGates: game.gates.filter(p => p.color === 'red' && finaleRoute.some(r => r.biome === p.biome)) });
  lightBeacon();
  let storyTower;
  for (const { biome } of finaleRoute) {
    stage = 'Отдых перед ' + biome;
    if (biome === 'sky') eatAppleIfHurt();
    rest();
    const site = game.miniSites.find(p => p.biome === biome);
    const gate = game.gates.find(p => p.biome === biome && p.color === 'red');
    assert.ok(site && gate, 'Нужны знак и красный портал');
    const tower = biome === 'sky' ? ascend(site, gate) : null;
    mini(site);
    arena(gate);
    if (tower) {
      storyTower = tower;
      passTower(tower);
    }
  }
  stage = 'Возвращение к маяку';
  travelWithFood({ x: BEACON, y: ground(BEACON) }, 25);
  if (promptFor(game)?.type === 'studyLens') use('studyLens');
  if (promptFor(game)?.type === 'studyFire') use('studyFire');
  assert.equal(promptFor(game)?.type, 'storyFinale');
  step({ press: true, use: true });
  until(120, () => game.finale?.completed === true, () => ({}), 'Действие storyFinale не сработало');

  mark('finale');
  const finaleMark = { ...game.journey.marks.finale };
  // Round-trip the exact snapshot with no checkpoint edits or extra inputs.
  game = createGame(saved());
  assert.equal(game.rules.mode, 1);
  assert.equal(game.finale?.completed, true);
  assert.ok(finaleRoute.every(({ biome }) => game.miniWins.has(biome) && game.bossWins.has(biome)));
  mark('finale');
  record('Затмение снято, сохранение загружено', { mark: finaleMark, mode: explore ? 'explore' : 'story' });
  if (explore) {
    exploreWorld(storyTower);
    const data = saved();
    const restored = createGame(data);
    assert.deepEqual(restored.journey, data.journey);
    assert.deepEqual(restored.journey.marks, game.journey.marks);
    checkJourney(restored.journey);
    assert.deepEqual(fullJourney(restored.journey), counted);
  }
  reportJourney();
} catch (error) {
  record('Остановка', { reason: error.message, toast: game.toast, prompt: game.expedition ? null : promptFor(game),
    mini: game.miniBoss && { hp: game.miniBoss.hp, x: game.miniBoss.x, y: game.miniBoss.y },
    dirt: stockCount(game, 'dirt'), room: game.expedition && { x: game.expedition.x, y: game.expedition.y, boss: game.expedition.boss?.hp },
    miniWins: [...game.miniWins], bossWins: [...game.bossWins] });
  if (game.journey) reportJourney();
  process.exitCode = 1;
}
