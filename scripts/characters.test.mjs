import assert from 'node:assert/strict';
import test from 'node:test';
import { session } from '../game/session.js';
import { createGame, snapshot, STEP, tick } from '../game/world.js';

const saveKey = 'foxlight.valley.v1';
const species = ['fox', 'cat', 'wolf', 'raccoon', 'rabbit'];

function saveStore(saved) {
  const data = new Map();
  if (saved) data.set(saveKey, JSON.stringify(saved));
  return {
    raw: () => data.get('foxlight.world.v2') ?? data.get(saveKey),
    storage: {
      probe() {},
      getItem: key => data.get(key),
      setItem: (key, value) => data.set(key, value),
    },
  };
}

function launch({ storage }) {
  return session({ storage, sound: { enable() {}, play() {} }, fullscreen() {} });
}

function click(play, expected, x, y) {
  assert.equal(play.point(x, y)?.id, expected);
  play.pointerDown(0, x, y, false, false);
  play.release(0);
}

test('Each selected hero starts in the valley, renders a distinct sprite and loads directly', () => {
  const sprites = new Set();
  for (const [i, id] of species.entries()) {
    const store = saveStore();
    const play = launch(store);
    assert.equal(play.status().mode, 'create');
    play.keyDown('Digit' + (i + 1));
    play.save();
    play.blur();
    assert.equal(store.raw(), undefined);

    play.keyDown('Enter');
    assert.equal(play.status().mode, 'play');
    assert.equal(play.status().species, id);
    const saved = JSON.parse(store.raw());
    assert.equal(saved.species, id);
    assert.equal(saved.version, 2);
    assert.equal(saved.mapSpec.generatorVersion, 9);
    assert.equal(saved.mapSpec.size, 'small');
    assert.equal(store.storage.getItem(saveKey), undefined);

    const loaded = launch(store);
    assert.equal(loaded.status().mode, 'play');
    assert.equal(loaded.status().species, id);
    const frame = loaded.frame(1);
    // Sample the player near the starting point with the same background in all five frames.
    const rows = [];
    for (let y = 179; y < 225; y++) {
      const offset = (y * 512 + 208) * 4;
      rows.push(Buffer.from(frame.subarray(offset, offset + 66 * 4)));
    }
    sprites.add(Buffer.concat(rows).toString('base64'));
  }
  assert.equal(sprites.size, species.length);
});

test('The resized picker allows preview and cancellation before replacing a save', () => {
  const saved = { ...snapshot(createGame(undefined, 'cat')), x: 250, clock: 60 };
  const store = saveStore(saved);
  const play = launch(store);
  play.keyDown('Escape');
  play.frame(1);
  click(play, 'new', 350, 230);

  const previous = store.raw();
  play.frame(2, 700, 320);
  for (const [i, id] of species.entries()) {
    click(play, 'character-' + id, 165 + i * 92, 82);
    assert.equal(play.status().mode, 'create');
    play.frame(3 + i, 700, 320);
  }
  for (const key of ['KeyQ', 'KeyV', 'KeyH', 'KeyP', 'Space']) play.keyDown(key);
  play.blur();
  play.save();
  assert.equal(store.raw(), previous);
  assert.equal(play.status().species, 'cat');
  click(play, 'create-cancel', 270, 274);
  assert.equal(play.status().mode, 'help');
  assert.equal(store.raw(), previous);

  play.frame(10);
  click(play, 'new', 350, 230);
  play.keyDown('ArrowLeft');
  play.keyDown('ArrowRight');
  play.keyDown('ArrowRight');
  play.keyDown('ArrowRight');
  play.frame(11, 700, 320);
  click(play, 'create-confirm', 420, 274);
  assert.equal(play.status().mode, 'play');
  assert.equal(play.status().species, 'wolf');
  assert.equal(JSON.parse(store.raw()).clock, 0);
  assert.equal(launch(store).status().species, 'wolf');
});

test('Rapid repeat clicks cannot attack on confirmation and V cannot start a demo', () => {
  const { storage } = saveStore();
  const sounds = [];
  const play = session({ storage, sound: { enable() {}, play: id => sounds.push(id) } });
  play.frame(1);
  click(play, 'create-confirm', 256, 260);
  play.pointerDown(0, 256, 260, false, false);
  play.release(0);
  for (let i = 1; i <= 8; i++) play.frame(i * 35);
  assert.equal(sounds.includes('swing'), false);

  assert.notEqual(play.point(438,262)?.id,'demo');
  assert.equal(play.keyDown('KeyV'),undefined);
  assert.equal(play.status().mode,'play');
  assert.equal('demo' in play.status(),false);
});

test('An older valley save keeps its progress and continues as the fox', () => {
  const saved = { ...snapshot(createGame()), x: 251, clock: 75, bag: [1, 2, 3, 4] };
  delete saved.species;
  for (const legacy of [saved, { ...saved, species: 'unknown' }]) {
    const store = saveStore(legacy);
    const play = launch(store);
    assert.equal(play.status().mode, 'play');
    assert.equal(play.status().species, 'fox');
    play.save();
    assert.deepEqual(JSON.parse(store.raw()), { ...saved, species: 'fox', knownRecipes: ['R003','R007','R034','R243','R030','R005','R006','R029','R149'] });
  }
});

test('Repawning keeps the selected hero', () => {
  const game = createGame(undefined, 'raccoon');
  game.h.hp = 0;
  game.respawn = STEP;
  tick(game, STEP);
  assert.equal(game.h.species, 'raccoon');
  assert.ok(game.h.hp > 0);
  assert.equal(snapshot(game).species, 'raccoon');
});
