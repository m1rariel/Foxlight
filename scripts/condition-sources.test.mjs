import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, STEP, snapshot } from '../game/world.js';
import { creature } from '../game/encounters.js';

// Use the same isolated, supported arena as the contact/combat scenarios.
function arena(g = createGame()) {
  g.map = { ...g.map, ground: () => 208, baseAt: (_, y) => y >= 208 ? 'stone' : null };
  g.slimes = [];
  Object.assign(g.h, { y: 208, grounded: true });
  return g;
}

function encounter(id, gap = 60, conditions) {
  const save = snapshot(createGame());
  if (conditions) save.conditions = conditions;
  const g = arena(createGame(save));
  const m = creature(id, 620, 208, id === 'scorpion' ? 'desert' : 'frost');
  g.slimes = [m];
  Object.assign(g.h, { x: 620 + gap, face: -1 });
  return { g, m, h: g.h };
}

function receiveAttack(g) {
  const hp = g.h.hp;
  // Approach with input, release, and let the actual warning/attack land.
  for (let frame = 0; frame < 360; frame++) {
    tick(g, STEP, { left: frame < 10 });
    if (g.h.hp < hp) return;
  }
  assert.fail('No attack reached the hero after approaching for 10 frames');
}

function escape(g, frames) {
  for (let i = 0; i < frames; i++) tick(g, STEP, { right: true });
}

for (const [id, damage] of [['scorpion', 20], ['centipede', 25]]) {
  const afterHit = 100 - damage;
  test(`${id}: real attack poisons, then retreat takes exactly 3 HP/s for four seconds`, () => {
    const { g, h } = encounter(id);
    receiveAttack(g);
    assert.equal(h.hp, afterHit, 'one primary hit, without extra body damage');
    assert.equal(h.conditions?.poison?.remaining, 4);
    for (let second = 1; second <= 4; second++) {
      escape(g, 119);
      assert.equal(h.hp, afterHit - (second - 1) * 3, `before poison pulse ${second}`);
      tick(g, STEP, { right: true });
      assert.equal(h.hp, afterHit - second * 3, `poison pulse ${second}`);
    }
    assert.equal(h.conditions, null);
    escape(g, 120);
    assert.equal(h.hp, afterHit - 12, 'no fifth pulse or second enemy hit during retreat');
  });

  test(`${id}: saving between poison pulses preserves HP, next pulse and expiry`, () => {
    const { g } = encounter(id);
    receiveAttack(g);
    escape(g, 170);
    assert.equal(g.h.hp, afterHit - 3);
    const saved = JSON.parse(JSON.stringify(snapshot(g)));
    const loaded = arena(createGame(saved));
    // The persisted hero continues in the same empty retreat arena; no new source is supplied.
    g.slimes = [];
    assert.equal(loaded.h.hp, afterHit - 3, 'loading offers no free healing');
    assert.deepEqual(loaded.h.conditions, g.h.conditions);
    for (let frame = 171; frame <= 600; frame++) {
      tick(g, STEP, { right: true });
      tick(loaded, STEP, { right: true });
      const expected = afterHit - 3 * Math.min(4, Math.floor((frame + 1e-8) / 120));
      assert.equal(loaded.h.hp, expected, `loaded frame ${frame}`);
      assert.equal(loaded.h.hp, g.h.hp, `uninterrupted frame ${frame}`);
      assert.deepEqual(loaded.h.conditions, g.h.conditions, `condition frame ${frame}`);
    }
    assert.equal(loaded.h.conditions, null);
    assert.equal(snapshot(loaded).conditions, undefined, 'expired poison is absent from the next save');
  });

  test(`${id}: touching its body deals contact damage without supplying poison`, () => {
    const { g, h } = encounter(id, 8);
    tick(g, STEP, { left: true });
    assert.equal(h.hp, 100 - Math.round(damage / 2));
    assert.equal(h.conditions, null);
    escape(g, 600);
    assert.equal(h.hp, 100 - Math.round(damage / 2));
    assert.equal(h.conditions, null);
  });

  test(`${id}: an existing vulnerability increases a real primary hit by twenty percent`, () => {
    // Orange spore sources belong to later species work. This fixture verifies the
    // saved condition against actual combat, without inventing an available source.
    const { g, h } = encounter(id, 60, { vulnerable: { remaining: 3 } });
    receiveAttack(g);
    assert.equal(h.hp, 100 - damage * 1.2);
    assert.equal(h.conditions?.poison?.remaining, 4);
  });
}

test('An existing vulnerability increases real body contact and expires before a later contact', () => {
  const { g, h } = encounter('scorpion', 8, { vulnerable: { remaining: 3 } });
  tick(g, STEP, { left: true });
  assert.equal(h.hp, 88, '10 HP body contact becomes 12 HP');
  assert.equal(h.conditions?.poison, undefined, 'vulnerability does not turn contact into venom');
  escape(g, 360);
  assert.equal(h.conditions, null);
  // Introduce a fresh body in the hero's path after the condition has expired.
  g.slimes = [creature('scorpion', h.x + 8, 208, 'desert')];
  tick(g, STEP, { right: true });
  assert.equal(h.hp, 78, 'expired vulnerability restores ordinary 10 HP contact');
  assert.equal(h.conditions, null);
});

for (const [id, damage] of [['scorpion', 20], ['centipede', 25]]) {
  test(id + ': a second attack refreshes poison without delaying or duplicating pulses', () => {
    const {g, h, m} = encounter(id);
    // Wounded scorpions follow up with the sting, not the non-poisonous claws.
    if (id==='scorpion') m.hp=2;
    receiveAttack(g);
    let elapsed = 0;
    while (h.hp > 100 - 2 * damage && elapsed < 480) {
      tick(g, STEP);
      elapsed++;
    }
    assert.ok(elapsed < 480);
    assert.equal(h.conditions?.poison?.remaining, 4);
    for (let frame = 1; frame <= 600; frame++) {
      tick(g, STEP, {right: true});
      const pulses = Math.floor((elapsed + Math.min(frame, 480)) / 120);
      assert.equal(h.hp, 100 - 2 * damage - 3 * pulses, 'retreat frame ' + frame);
      assert.equal(!!h.conditions, frame < 480);
    }
  });
}
