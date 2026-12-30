import test from 'node:test';
import assert from 'node:assert/strict';
import { award, level, points, xp, loadProgress, progressDelta, readableProgression } from '../game/progression.js';
import { createGame } from '../game/world.js';
import { RECIPES } from '../game/craft.js';
import { mobStats } from '../game/mob-ai.js';
import { isArena } from '../game/boss-fight.js';
import { unlocked } from '../game/gates.js';

const totals = g => [xp(g), level(g), points(g)];
const restore = save => {
  const g = {};
  loadProgress(g, JSON.parse(JSON.stringify(save)));
  return g;
};

test('first beacon, remainder and two levels in one reward survive repeat loads', () => {
  const g = {};
  assert.deepEqual(totals(g), [0,1,0]);
  assert.equal(award(g,'beacon'), 100);
  const save = progressDelta(g);
  assert.equal(award(g,'biome','frost'), 60);
  assert.deepEqual(totals(restore(save)), [100,2,1]);
  const next = restore(progressDelta(g));
  assert.equal(award(next,'boss','valley'), 150);
  assert.deepEqual(totals(next), [310,4,3]);
  const saved = progressDelta(next);
  saved.progression.points = 1;
  loadProgress(next, saved);
  loadProgress(next, saved);
  for (const event of saved.progression.events) assert.equal(award(next,...event), 0);
  assert.deepEqual(totals(next), [310,4,1]);
  award(next,'boss','frost');
  assert.deepEqual(totals(next), [460,5,2]);
});

test('95 XP gives no point and the next reward carries the remainder', () => {
  const g = {};
  award(g,'mini','valley');
  award(g,'enemy','slime');
  assert.deepEqual(totals(g), [95,1,0]);
  const next = restore(progressDelta(g));
  assert.equal(award(next,'recipe','R001'), 10);
  assert.deepEqual(totals(next), [105,2,1]);
});

test('legacy worlds credit only recorded milestones once, with no inferred recipes', () => {
  const g = { miniWins:new Set(['crystal']), bossWins:new Set(['sky']) };
  loadProgress(g, {lit:true, knownRecipes:['R001']});
  assert.deepEqual(totals(g), [330,4,3]);
  loadProgress(g, {lit:true, ...progressDelta(g)});
  assert.equal(award(g,'beacon'), 0);
  assert.equal(award(g,'mini','crystal'), 0);
  assert.equal(award(g,'boss','sky'), 0);
  assert.equal(award(g,'recipe','R001'), 10);
  loadProgress(g, null);
  assert.deepEqual(totals(g), [0,1,0]);
  assert.deepEqual(progressDelta(g), {});
});

test('invalid IDs, duplicate events and fabricated totals cannot create XP', () => {
  const invalid = [
    ['beacon',1], ['biome','valley'], ['biome','sandstone'], ['biome','unknown'],
    ['enemy','elite'], ['enemy','constructor'], ['room',125], ['room',138],
    ['room','126'], ['room',126.5], ['mini','sandstone'], ['boss','sandstone'],
    ['boss',['sky']], ['boss','__proto__'], ['mini','red-valley'],
    ['recipe','R022'], ['recipe',1], ['recipe','R1'], ['recipe','R999'], ['toString'],
  ];
  const g = {};
  for (const event of invalid) assert.equal(award(g,...event), 0);
  assert.deepEqual(progressDelta(g), {});
  const events = [...invalid, null, {}, ['beacon',null], ['enemy','slime'], ['enemy','slime']];
  loadProgress(g, {progression:{xp:2900,points:29,events}});
  assert.deepEqual(totals(g), [15,1,0]);
  assert.deepEqual(progressDelta(g).progression.events, [['enemy','slime']]);
  assert.deepEqual(totals(restore({progression:{events:'beacon',xp:100}})), [0,1,0]);
});

test('only actual recipes count, limited to 30 unique crafts across saves', () => {
  const ids = new Set(RECIPES.map(r => r.id));
  for (let n=0; n<=999; n++) {
    const id = 'R' + String(n).padStart(3,'0');
    assert.equal(award({},'recipe',id), ids.has(id) ? 10 : 0, id);
  }
  const g = {};
  const events = [...ids].map(id => ['recipe',id]);
  for (const event of events.slice(0,29)) {
    assert.equal(award(g,...event), 10);
    assert.equal(award(g,...event), 0);
  }
  const next = restore(progressDelta(g));
  assert.equal(award(next,...events[29]), 10);
  assert.equal(award(next,...events[30]), 0);
  assert.deepEqual(totals(next), [300,4,3]);
  const saved = progressDelta(next);
  assert.ok(readableProgression(saved));
  saved.progression.events.push(events[30]);
  assert.equal(readableProgression(saved), false);
  assert.deepEqual(totals(restore({progression:{events}})), [300,4,3]);
});

test('level 10 example uses distinct real species and independent crafts', () => {
  const g = {};
  const species = ['slime', ...Object.keys(mobStats)];
  for (const id of species) assert.equal(award({},'enemy',id), 15, id);
  award(g,'beacon');
  for (const id of ['mushroom','desert'])
    for (const kind of ['biome','mini','boss']) award(g,kind,id);
  for (const id of species.slice(0,10)) award(g,'enemy',id);
  for (const {id} of RECIPES.slice(0,7)) award(g,'recipe',id);
  assert.deepEqual(totals(g), [900,10,9]);
});

test('v8 seed 42 has eight arenas and offers 3080 XP without crafts or ordinary enemies, capped at 2900', () => {
  const g = createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:8});
  const rooms = g.gates.filter(p => p.room);
  const arenas = g.gates.filter(isArena);
  assert.equal(rooms.length, 12);
  assert.equal(arenas.length, 8);
  const mirror = arenas.find(p => p.biome === 'crystal');
  assert.ok(mirror);
  assert.ok(!unlocked(g,mirror));
  const otherArenas = arenas.filter(p => p !== mirror);
  assert.equal(g.miniSites.length, 8);
  award(g,'beacon');
  for (const {biome} of g.miniSites) {
    if (biome !== 'valley') assert.equal(award(g,'biome',biome), 60);
    assert.equal(award(g,'mini',biome), 80);
    g.miniWins.add(biome);
  }
  for (const p of rooms) {
    assert.ok(unlocked(g,p));
    assert.equal(award(g,'room',p.room), 60);
  }
  assert.deepEqual(totals(g), [1880,19,18]);
  for (const p of arenas) assert.ok(unlocked(g,p));
  for (const p of otherArenas.slice(0,-1)) assert.equal(award(g,'boss',p.biome), 150);
  assert.deepEqual(totals(g), [2780,28,27]);
  const last = otherArenas.at(-1).biome;
  const edge = restore(progressDelta(g));
  award(edge,'enemy','slime');
  for (const {id} of RECIPES.slice(0,10)) award(edge,'recipe',id);
  assert.deepEqual(totals(edge), [2895,29,28]);
  assert.equal(award(edge,'enemy','wasp'), 5);
  assert.deepEqual(totals(restore(progressDelta(edge))), [2900,30,29]);
  const next = restore(progressDelta(g));
  assert.equal(award(next,'boss',last), 120);
  const save = progressDelta(next);
  const capped = restore(save);
  assert.deepEqual(totals(capped), [2900,30,29]);
  assert.equal(award(capped,'boss',last), 0);
  assert.equal(award(capped,'boss',mirror.biome), 0);
  assert.equal(award(capped,'enemy','slime'), 0);
  assert.equal(award(capped,'recipe','R001'), 0);
  assert.deepEqual(progressDelta(capped), save);
  assert.ok(readableProgression(save));
  save.progression.events.push(['enemy','slime']);
  assert.equal(readableProgression(save), false);

  const mirrorFirst = {};
  assert.equal(award(mirrorFirst,'boss',mirror.biome), 150);
  const savedMirror = restore(progressDelta(mirrorFirst));
  assert.deepEqual(totals(savedMirror), [150,2,1]);
  assert.equal(award(savedMirror,'boss',mirror.biome), 0);
});
