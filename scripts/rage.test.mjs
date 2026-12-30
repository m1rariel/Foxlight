import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createRage,
  noteHit,
  noteDamage,
  tickRage,
  attackSpeedFactor,
  RAGE_MAX,
  SERIES_WINDOW,
  MAX_SPEEDUP,
  DECAY_SPEED,
  DAMAGE_TO_RAGE_COEFF,
  COMPANION_MAX_XP,
  COMPANION_MAX_LEVEL,
  createCompanion,
  noteCompanionPractice,
  getCompanionLevel,
  companionLevelUp,
  serialize,
  restore,
} from '../game/rage.js';

test('Rage max value is 10', () => {
  assert.equal(RAGE_MAX, 10);
});

test('SERIES_WINDOW is 3 seconds', () => {
  assert.equal(SERIES_WINDOW, 3);
});

test('MAX_SPEEDUP is 1.5', () => {
  assert.equal(MAX_SPEEDUP, 1.5);
});

test('createRage initializes with zero value, series 0', () => {
  const rage = createRage();
  assert.equal(rage.value, 0);
  assert.equal(rage.series, 0);
  assert.equal(rage.lastHit, 0);
});

test('noteHit builds series and adds base rage', () => {
  const rage = createRage();
  const now = 0;
  noteHit(rage, now);
  assert.equal(rage.series, 1);
  assert.equal(rage.value, 1);
  assert.equal(rage.lastHit, 0);

  noteHit(rage, 0.5);
  assert.equal(rage.series, 2);
  assert.equal(rage.value, 2);
  assert.equal(rage.lastHit, 0.5);
});

test('noteHit resets series after window expires', () => {
  const rage = createRage();
  noteHit(rage, 0);
  noteHit(rage, 4); // 4 > SERIES_WINDOW (3), series resets
  assert.equal(rage.series, 1); // new series starts at 1
  assert.equal(rage.value, 2); // still adds base rage
  assert.equal(rage.lastHit, 4);
});

test('noteDamage during series adds rage proportionally', () => {
  const rage = createRage();
  noteHit(rage, 0); // series = 1
  noteDamage(rage, 3);
  // 3 * 0.5 = 1.5 rage added
  assert.equal(rage.value, 1 + 1.5);
  assert.equal(rage.series, 1);
});

test('noteDamage does nothing when series is 0', () => {
  const rage = createRage();
  noteDamage(rage, 10);
  assert.equal(rage.value, 0);
});

test('attackSpeedFactor is 1.0 at zero rage', () => {
  const rage = createRage();
  assert.equal(attackSpeedFactor(rage), 1.0);
});

test('attackSpeedFactor is MAX_SPEEDUP at full rage', () => {
  const rage = createRage();
  rage.value = RAGE_MAX;
  assert.equal(attackSpeedFactor(rage), MAX_SPEEDUP);
});

test('attackSpeedFactor is monotonic between 1.0 and MAX_SPEEDUP', () => {
  const rage = createRage();
  rage.value = 5;
  const factor = attackSpeedFactor(rage);
  assert(factor > 1.0 && factor < MAX_SPEEDUP);
});

test('tickRage expires a series and then decays rage', () => {
  const rage = createRage();
  noteHit(rage, 0);
  tickRage(rage, 2);
  assert.equal(rage.value, 1);
  assert.equal(rage.series, 1);
  tickRage(rage, 2);
  assert.equal(rage.series, 0);
  assert.equal(rage.value, 0);
  noteDamage(rage, 10);
  assert.equal(rage.value, 0, 'damage after expiry does not add rage');
});

test('tickRage does not go below zero', () => {
  const rage = createRage();
  rage.value = 1;
  rage.series = 0;
  tickRage(rage, 5);
  assert.equal(rage.value, 0);
});

test('companion starts at level 1 with 0 XP', () => {
  const comp = createCompanion();
  assert.equal(getCompanionLevel(comp), 1);
  assert.equal(comp.xp, 0);
});

test('noteCompanionPractice adds XP and levels up', () => {
  const comp = createCompanion();
  // Level 2 requires 10 XP
  for (let i = 0; i < 10; i++) noteCompanionPractice(comp);
  assert.equal(getCompanionLevel(comp), 2);
  assert.equal(comp.xp, 10);
});

test('companion level is capped at 10', () => {
  const comp = createCompanion();
  // Add enough XP to reach well beyond level 10
  for (let i = 0; i < 100; i++) noteCompanionPractice(comp);
  assert.equal(getCompanionLevel(comp), 10);
  assert.equal(comp.xp, COMPANION_MAX_XP); // capped at max XP
});

test('serialize preserves companion level and XP', () => {
  const comp = createCompanion();
  for (let i = 0; i < 25; i++) noteCompanionPractice(comp); // ~2.5 -> level 3
  const state = { rage: createRage(), companion: comp };
  const data = serialize(state);
  assert.equal(data.companion.level, 3);
  assert.equal(data.companion.xp, 25);
});

test('restore preserves companion level', () => {
  const comp = createCompanion();
  for (let i = 0; i < 30; i++) noteCompanionPractice(comp); // level 4
  const state = { rage: createRage(), companion: comp };
  const data = serialize(state);
  const restored = restore(data);
  assert.equal(getCompanionLevel(restored.companion), 4);
});

test('restore handles broken data gracefully', () => {
  for (const broken of [null, undefined, 'nope', 42, [], {}, { companions: 'nope' }]) {
    const result = restore(broken);
    assert.deepEqual(result.rage, { value: 0, series: 0, lastHit: 0, seriesRemaining: 0 });
    assert.deepEqual(result.companion, { level: 1, xp: 0 });
  }
});

test('restore clamps level to max 10', () => {
  const data = {
    version: 1,
    rage: { value: 5, series: 0, lastHit: 0 },
    companion: { level: 15, xp: 999 },
  };
  const result = restore(data);
  assert.equal(result.companion.level, 10);
});

test('restore with missing companion fields defaults safely', () => {
  const data = {
    version: 1,
    rage: { value: 3, series: 1, lastHit: 100 },
  };
  const result = restore(data);
  assert.deepEqual(result.companion, { level: 1, xp: 0 });
  assert.equal(result.rage.value, 3);
  assert.equal(result.rage.series, 1);
  assert.equal(result.rage.lastHit, 100);
});

test('tickRage decays only the remainder after the series window', () => {
  const rage = createRage();
  noteHit(rage, 100);
  noteDamage(rage, 10);
  tickRage(rage, SERIES_WINDOW + 0.5);
  assert.equal(rage.series, 0);
  assert.equal(rage.value, 6 - DECAY_SPEED * 0.5);
});

test('a hit refreshes the window and split ticks match one full tick', () => {
  const rage = createRage();
  noteHit(rage, 0);
  tickRage(rage, 2);
  noteHit(rage, 2);
  tickRage(rage, 2);
  assert.equal(rage.series, 2);
  assert.equal(rage.value, 2);
  const oneTick = structuredClone(rage);
  tickRage(oneTick, 2);
  tickRage(rage, 0.5);
  tickRage(rage, 1.5);
  assert.deepEqual(rage, oneTick);
  assert.equal(rage.value, 1);
});

test('partial series window survives JSON save and restore', () => {
  const state = { rage: createRage(), companion: createCompanion() };
  noteHit(state.rage, 100);
  noteDamage(state.rage, 10);
  tickRage(state.rage, 2);
  const restored = restore(JSON.parse(JSON.stringify(serialize(state))));
  assert.deepEqual(restored, state);
  tickRage(restored.rage, 1.5);
  assert.equal(restored.rage.series, 0);
  assert.equal(restored.rage.value, 5.5);
});

test('legacy active series gets a finite window on restore', () => {
  const { rage } = restore({ rage: { value: 5, series: 2, lastHit: 50 } });
  tickRage(rage, SERIES_WINDOW);
  assert.equal(rage.series, 0);
  assert.equal(rage.value, 5);
  noteDamage(rage, 10);
  assert.equal(rage.value, 5);
});

test('invalid time or damage cannot corrupt rage', () => {
  const rage = createRage();
  noteHit(rage, 0);
  const before = structuredClone(rage);
  for (const bad of [NaN, Infinity, -Infinity, -1, '1', null, undefined]) {
    tickRage(rage, bad);
    noteDamage(rage, bad);
    noteHit(rage, bad);
  }
  assert.deepEqual(rage, before);
});

test('serialize handles partial states and restore bounds saved values', () => {
  for (const bad of [undefined, null, {}, { rage: null }, { companion: {} }]) {
    assert.doesNotThrow(() => serialize(bad));
  }
  const result = restore({ rage: { value: 999, series: 2, lastHit: -1, seriesRemaining: 0 }, companion: { xp: -1 } });
  assert.deepEqual(result.rage, { value: RAGE_MAX, series: 0, lastHit: 0, seriesRemaining: 0 });
  assert.deepEqual(result.companion, createCompanion());
  assert.equal(restore({ companion: { xp: 999 } }).companion.xp, COMPANION_MAX_XP);
});

test('#548 · a historic subtraction residue cannot revive an expired series',()=>{
  const {rage}=restore({rage:{value:1,series:1,lastHit:0,seriesRemaining:8.156669784042947e-15}});
  assert.equal(rage.series,0);
  assert.equal(rage.seriesRemaining,0);
  noteDamage(rage,4);
  assert.equal(rage.value,1);
});
