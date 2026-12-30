import { takeFromPack } from './held-material.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { session } from '../game/session.js';
import { createGame, snapshot } from '../game/world.js';
import { materialAt } from '../game/grid.js';

const at = (g, x, y) => materialAt(g.grid, x, y, 'front', g.map.baseAt);

// Persistence is shared across launches; setup changes only the starting position.
function savedSession(initial) {
  const key = initial.version === 1 ? 'foxlight.valley.v1' : 'foxlight.world.v2';
  const files = new Map([[key, JSON.stringify(initial)], ['foxlight.active', key]]);
  return function launch() {
    const play = session({
      storage: { probe() {}, getItem: k => files.get(k), setItem: (k, v) => files.set(k, v) },
      sound: { enable() {}, play() {} },
    });
    let now = 1;
    const frame = () => play.frame(now += 60);
    const advance = (count = 12) => { for (let i = 0; i < count; i++) frame(); };
    const read = () => { play.save(); return JSON.parse(files.get(key)); };
    const game = () => createGame(read());
    frame();
    return {
      read, game, advance,
      press(key, count = 1) {
        play.keyDown(key);
        advance(count);
        play.release(key);
      },
      toggleLayer() {
        assert.equal(play.point(183, 132)?.id, 'wallLayer');
        play.pointerDown(0,183,132,false,false);
        play.release(0);
        frame();
      },
      select(material) {
        const button=id=>{
          for(let y=0;y<288;y+=5) for(let x=0;x<512;x+=5) {
            if(play.point(x,y)?.id!==id) continue;
            play.pointerDown(0,x,y,false,false);play.release(0);frame();return;
          }
          assert.fail('Missing '+id);
        };
        takeFromPack({key:k=>this.press(k),button,load:game},material);
      },
      block(x, y, secondary = false) {
        const g = game();
        // The hero stays at x=-96 throughout: both camera axes are settled,
        // and harvesting shake has expired before any pointer interaction.
        assert.equal(g.h.x, -96);
        const sx = x + 8 - Math.round(g.cam), sy = y + 8 - Math.round(g.camY);
        assert.ok(sx >= 0 && sx < 512 && sy >= 0 && sy < 288);
        assert.equal(play.point(sx, sy), undefined, 'World click must avoid HUD');
        play.pointerDown(0, sx, sy, secondary, false);
        if (!secondary) advance(14);
        play.release(0);
        advance();
      },
    };
  };
}

for (const version of [1, 2]) for (const order of [['dirt', 'stone'], ['stone', 'dirt']]) {
  test(`Mined resources build adjacent blocks through input and persist v${version}, ${order.join(' then ')}`, () => {
    const spec = version === 2 ? { seed: 147, size: 'small', generatorVersion: 6 } : undefined;
    const initial = { ...snapshot(createGame(undefined, 'fox', spec)), x: -96 };
    const launch = savedSession(initial), p = launch();
    assert.deepEqual(p.read().bag, [0, 0, 0, 0]);
    assert.equal(p.read().dirt, 0);
    const destinations = { dirt: [-80, 176], stone: [-64, 176] };
    for (const [x, y] of Object.values(destinations)) assert.equal(at(p.game(), x, y), null);

    p.press('Digit2');
    p.press('KeyJ', 30);
    p.advance(12);
    assert.deepEqual(p.read().bag, [0, 1, 0, 0], 'J mines the nearby rock at x=-96');
    assert.ok(p.game().nodes.find(n => n.x === -96).respawn > 0);
    for (const x of [-112, -128]) {
      assert.equal(at(p.game(), x, 192), 'dirt');
      p.block(x, 192);
      assert.equal(at(p.game(), x, 192), null, `mined x=${x}, hero=${p.game().h.x},${p.game().h.y}`);
    }
    assert.equal(p.read().dirt, 2);
    assert.deepEqual(p.read().bag, [0, 1, 0, 0]);

    p.block(-80,176,true);
    assert.equal(at(p.game(),-80,176),null);
    assert.equal(p.read().dirt,2);
    for (const material of order) {
      p.select(material);
      const before = p.read();
      assert.ok(material === 'stone' ? before.bag[1] > 0 : before.dirt > 0);
      p.block(-96, 176, true); // Empty cell intersects the standing hero.
      assert.equal(at(p.game(), -96, 176), null);
      p.block(-96, 192, true); // Existing natural terrain cannot be overwritten.
      assert.equal(at(p.game(), -96, 192), 'dirt');
      const refused = p.read();
      assert.deepEqual(refused.bag, before.bag);
      assert.equal(refused.dirt, before.dirt);
      assert.deepEqual(refused.grid, before.grid);

      const [x, y] = destinations[material];
      p.block(x, y, true);
      assert.equal(at(p.game(), x, y), material);
      const after = p.read();
      assert.equal(after.dirt, before.dirt - Number(material === 'dirt'));
      assert.equal(after.bag[1], before.bag[1] - Number(material === 'stone'));
    }

    const saved = p.read(), restarted = launch(), restored = restarted.game();
    assert.equal(restarted.read().dirt, 1);
    assert.deepEqual(restarted.read().bag, [0, 0, 0, 0]);
    assert.deepEqual(restarted.read().grid, saved.grid);
    for (const [material, [x, y]] of Object.entries(destinations)) assert.equal(at(restored, x, y), material);
    for (const x of [-112, -128]) assert.equal(at(restored, x, 192), null);
    assert.ok(restored.nodes.find(n => n.x === -96).respawn > 0);
  });
}

test('held dirt builds and removes a passable wall without mining the foreground',()=>{
  const launch=savedSession({...snapshot(createGame()),x:-96});
  const p=launch();
  p.press('Digit2');
  p.block(-112,192);p.block(-128,192);
  p.select('dirt');p.toggleLayer();
  p.block(-80,176,true);
  const wall=g=>materialAt(g.grid,-80,176,'back',g.map.baseAt);
  assert.equal(wall(p.game()),'dirt');
  assert.equal(at(p.game(),-80,176),null);
  p.toggleLayer();p.block(-80,176,true);
  assert.equal(p.read().dirt,0);
  const q=launch();
  assert.equal(q.read().dirt,0);
  assert.equal(wall(q.game()),'dirt');
  assert.equal(at(q.game(),-80,176),'dirt');
  q.press('Digit2');q.toggleLayer();q.block(-80,176);
  assert.equal(wall(q.game()),null);
  assert.equal(at(q.game(),-80,176),'dirt');
  assert.equal(q.read().dirt,1);
  q.select('dirt');q.block(-80,176,true);q.press('Digit2');q.toggleLayer();q.block(-80,176);
  assert.equal(at(q.game(),-80,176),null);
  assert.equal(wall(q.game()),'dirt');
  q.press('KeyD',6);
  assert.ok(q.game().h.x>-64);
});
