import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkEasterEggs,
  createEggState,
  serialize,
  restore,
} from '../game/eastereggs.js';

// Helper to build a minimal state
function makeState(overrides = {}) {
  return {
    minutes: overrides.minutes ?? 0,
    lit: overrides.lit ?? false,
    bag: overrides.bag ?? [0, 0, 0, 0],
    found: createEggState().found,
  };
}

test('Midnight beacon easter egg triggers at midnight with lit beacon', () => {
  const state = makeState({ minutes: 0, lit: true });
  const results = checkEasterEggs(state);
  assert.equal(results.length, 1);
  assert.equal(results[0].id, 'midnight-beacon');
  assert.equal(results[0].message, 'Полночь у зажжённого маяка');
});

test('Midnight beacon does not trigger when it is not midnight', () => {
  const state = makeState({ minutes: 600, lit: true }); // midday
  const results = checkEasterEggs(state);
  assert.equal(results.length, 0);
});

test('Midnight beacon does not trigger when beacon is not lit', () => {
  const state = makeState({ minutes: 0, lit: false });
  const results = checkEasterEggs(state);
  assert.equal(results.length, 0);
});

test('Resource limit easter egg triggers when bag reaches max', () => {
  const state = makeState({ bag: [999, 999, 999, 999] });
  const results = checkEasterEggs(state);
  assert.equal(results.length, 1);
  assert.equal(results[0].id, 'resource-limit');
  assert.equal(results[0].message, 'Предел ресурсов достигнут');
});

test('Resource limit does not trigger when bag is not full', () => {
  const state = makeState({ bag: [1, 2, 3, 4] });
  const results = checkEasterEggs(state);
  assert.equal(results.length, 0);
});

test('Serialize restores flags correctly', () => {
  const state = makeState({ minutes: 0, lit: true, bag: [999, 999, 999, 999] });
  checkEasterEggs(state); // trigger both eggs

  const serialized = serialize(state);
  const restored = restore(serialized);

  assert.equal(restored.found['midnight-beacon'], true);
  assert.equal(restored.found['resource-limit'], true);
});

test('Eggs do not repeat after being triggered (flag prevents re-fire)', () => {
  const state = makeState({ minutes: 0, lit: true, bag: [999, 999, 999, 999] });
  // Trigger once
  const results1 = checkEasterEggs(state);
  assert.equal(results1.length, 2);

  // Call again — flags should prevent re-triggering
  const results2 = checkEasterEggs(state);
  assert.equal(results2.length, 0);
});

test('Serialize → JSON → restore preserves flags', () => {
  const state = makeState({ minutes: 0, lit: true, bag: [999, 999, 999, 999] });
  checkEasterEggs(state);

  const json = JSON.stringify(serialize(state));
  const roundtripped = restore(JSON.parse(json));

  assert.equal(roundtripped.found['midnight-beacon'], true);
  assert.equal(roundtripped.found['resource-limit'], true);
});
test('Resource cap is per catalog slot, not the sum of all materials', () => {
  const state = makeState({ bag: [500, 499, 0, 0] });
  assert.deepEqual(checkEasterEggs(state), []);
  state.bag[1] = 999;
  assert.equal(checkEasterEggs(state)[0].id, 'resource-limit');
});

test('Discovery flags accept only known boolean values', () => {
  assert.deepEqual(serialize({}).found, createEggState().found);
  assert.deepEqual(restore({ found: { 'resource-limit': 'false', other: true } }), createEggState());
});
