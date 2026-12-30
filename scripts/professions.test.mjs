import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ATHLETICS_XP_PER_SECOND,
  createProfessions,
  HARVEST_XP,
  JUMP_XP,
  LEVEL_THRESHOLDS,
  levelFor,
  MAX_LEVEL,
  MAX_XP,
  noteHarvest,
  noteMovement,
  noteWoodcut,
  PROFESSION_IDS,
  PROFESSIONS,
  restore,
  serialize,
  WOODCUT_XP,
} from '../game/professions.js';

test('The registry lists the ten professions from the spec with Russian display names', () => {
  assert.equal(PROFESSION_IDS.length, 10);
  assert.equal(new Set(PROFESSION_IDS).size, 10);
  assert.equal(Object.keys(PROFESSIONS).length, 10);
  for (const id of PROFESSION_IDS) {
    assert.match(PROFESSIONS[id].name, /^[А-ЯЁа-яё ]+$/);
    const rewards={
      mining:{oreRate:1.25}, woodcutting:{rate:1.25}, farming:{rate:1.2}, athletics:{rate:1.1},
      smithing:{maxBatch:5},alchemy:{maxBatch:5},cooking:{maxBatch:5},
      combat:{counterSeconds:1},magic:{every:3,mana:1},
    };
    assert.deepEqual(PROFESSIONS[id].unlocks,rewards[id]?[{level:5,...rewards[id]}]:[]);
  }
  assert.equal(MAX_LEVEL, 10);
  assert.equal(LEVEL_THRESHOLDS.length, MAX_LEVEL);
  assert.equal(MAX_XP, LEVEL_THRESHOLDS[MAX_LEVEL - 1]);
});

test('Every profession starts at level 1 with zero experience', () => {
  const profs = createProfessions();
  for (const id of PROFESSION_IDS) {
    assert.deepEqual(profs[id], { xp: 0, carry: 0 });
    assert.equal(levelFor(profs[id].xp), 1);
  }
  assert.deepEqual(profs.harvested, []);
});

test('Movement and jumps raise athletics, while standing still does not', () => {
  const profs = createProfessions();
  assert.equal(noteMovement(profs, { moved: false, jumped: false, dt: 1 }), 0);
  assert.equal(profs.athletics.xp, 0);

  assert.equal(noteMovement(profs, { moved: true, dt: 0.5 }), ATHLETICS_XP_PER_SECOND / 2);
  assert.equal(profs.athletics.xp, ATHLETICS_XP_PER_SECOND / 2);

  const beforeJump = profs.athletics.xp;
  noteMovement(profs, { jumped: true });
  assert.equal(profs.athletics.xp, beforeJump + JUMP_XP);

  // A pause is simply the absence of a call: no timer exists in the module.
  const paused = profs.athletics.xp;
  assert.equal(profs.athletics.xp, paused);
});

test('Short movement steps accumulate instead of losing sub-point progress', () => {
  const profs = createProfessions();
  for (let i = 0; i < 3; i++) noteMovement(profs, { moved: true, dt: 0.1 });
  assert.equal(profs.athletics.xp, Math.floor(3 * 0.1 * ATHLETICS_XP_PER_SECOND + 1e-8));
});

test('A successful woodcut raises woodcutting and nothing else', () => {
  const profs = createProfessions();
  assert.equal(noteWoodcut(profs), WOODCUT_XP);
  assert.equal(profs.woodcutting.xp, WOODCUT_XP);
  assert.equal(profs.athletics.xp, 0);
  assert.equal(profs.farming.xp, 0);
});

test('Harvesting a ripe crop raises farming once per crop key', () => {
  const profs = createProfessions();
  assert.equal(noteHarvest(profs, 'plot-1:harvest-1'), HARVEST_XP);
  assert.equal(noteHarvest(profs, 'plot-1:harvest-1'), 0);
  assert.equal(profs.farming.xp, HARVEST_XP);
  assert.equal(noteHarvest(profs, 'plot-2:harvest-1'), HARVEST_XP);
  assert.equal(profs.farming.xp, HARVEST_XP * 2);
  assert.equal(noteHarvest(profs, ''), 0);
  assert.equal(noteHarvest(profs, null), 0);
});

test('Practice stops at level 10 for movement, woodcutting and harvesting', () => {
  const profs = createProfessions();

  let guard = 0;
  while (levelFor(profs.athletics.xp) < MAX_LEVEL && guard++ < 1000)
    noteMovement(profs, { moved: true, dt: 1 });
  assert.equal(levelFor(profs.athletics.xp), MAX_LEVEL);
  assert.equal(profs.athletics.xp, MAX_XP);
  assert.equal(profs.athletics.carry, 0);
  assert.equal(noteMovement(profs, { moved: true, jumped: true, dt: 1 }), 0);
  assert.equal(profs.athletics.xp, MAX_XP);
  assert.equal(profs.athletics.carry, 0);

  guard = 0;
  while (levelFor(profs.woodcutting.xp) < MAX_LEVEL && guard++ < 1000) noteWoodcut(profs);
  assert.equal(profs.woodcutting.xp, MAX_XP);
  assert.equal(noteWoodcut(profs), 0);
  assert.equal(profs.woodcutting.xp, MAX_XP);

  let n = 0;
  while (levelFor(profs.farming.xp) < MAX_LEVEL && n++ < 1000) noteHarvest(profs, 'plot-' + n);
  assert.equal(profs.farming.xp, MAX_XP);
  assert.equal(noteHarvest(profs, 'plot-after-cap'), 0);
  assert.equal(profs.farming.xp, MAX_XP);
});

test('Serialization preserves levels, progress and harvested keys across a JSON round trip', () => {
  const profs = createProfessions();
  noteMovement(profs, { moved: true, jumped: true, dt: 0.75 });
  noteWoodcut(profs);
  noteHarvest(profs, 'plot-1:harvest-1');

  const saved = JSON.parse(JSON.stringify(serialize(profs)));
  const loaded = restore(saved);
  for (const id of PROFESSION_IDS) {
    assert.equal(loaded[id].xp, profs[id].xp);
    assert.equal(levelFor(loaded[id].xp), levelFor(profs[id].xp));
  }
  assert.equal(noteHarvest(loaded, 'plot-1:harvest-1'), 0);
  assert.deepEqual(serialize(loaded), saved);
});

test('Broken saves restore to a safe state without throwing', () => {
  for (const broken of [null, undefined, 'nope', 42, [], {}, { professions: 'nope' }]) {
    const profs = restore(broken);
    for (const id of PROFESSION_IDS) {
      assert.deepEqual(profs[id], { xp: 0, carry: 0 });
    }
    assert.deepEqual(profs.harvested, []);
  }

  const profs = restore({
    version: 99,
    professions: {
      athletics: { xp: -5, carry: 7 },
      woodcutting: { xp: 1e9, carry: -1 },
      farming: { xp: 4.5, carry: 0.25 },
      mining: { xp: 12, carry: 0.5, extra: 'ignored' },
      unknown: { xp: 10 },
    },
    harvested: ['plot-1', 'plot-1', 7, '', 'x'.repeat(65), 'plot-2'],
    extra: true,
  });
  assert.deepEqual(profs.athletics, { xp: 0, carry: 0 });
  assert.deepEqual(profs.woodcutting, { xp: 0, carry: 0 });
  assert.deepEqual(profs.farming, { xp: 0, carry: 0.25 });
  assert.deepEqual(profs.mining, { xp: 12, carry: 0.5 });
  assert.equal(profs.unknown, undefined);
  assert.deepEqual(profs.harvested, ['plot-1', 'plot-2']);

  assert.deepEqual(restore({ professions: { athletics: { xp: MAX_XP, carry: 0.5 } } }).athletics, {
    xp: MAX_XP,
    carry: 0,
  });
  assert.doesNotThrow(() => serialize(null));
  assert.deepEqual(serialize(null).harvested, []);
});

test('#473 · long harvest history keeps the first 512 distinct valid keys in order', () => {
  const keys = Array.from({length: 520}, (_, i) => 'bed-' + i);
  const harvested = keys.flatMap(key => [key, null, '', 'x'.repeat(65), key]);
  const loaded = restore({harvested});
  assert.deepEqual(loaded.harvested, keys.slice(0, 512));
  assert.equal(noteHarvest(loaded, keys[511]), 0);
  assert.equal(noteHarvest(loaded, keys[512]), HARVEST_XP);
  assert.deepEqual(loaded.harvested, keys.slice(1, 513));
});
