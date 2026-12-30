import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const route = fileURLToPath(new URL('./story-timing.mjs', import.meta.url));
// The longer mini-boss encounters shift the landing on small/53. The
// standard digging interval now exercises the death and return below.
for (const [seed, size, digSteps=128] of [
  [4, 'small'], [11, 'small'], [23, 'small'], [27, 'small'], [36, 'small'],
  [40, 'small'], [48, 'small', 126], [53, 'small'], [147, 'small'], [42, 'medium'], [999999, 'large'],
]) {
  test(`Story route survives interrupted mining and jumps · ${size}/${seed}`, () => {
    const run = spawnSync(process.execPath, [route, String(seed), size, String(digSteps)], { encoding: 'utf8' });
    if (run.error) throw run.error;
    assert.equal(run.status, 0, run.stdout.slice(-500) + run.stderr.slice(-800));
    const events = run.stdout.trim().split('\n').map(line => JSON.parse(line));
    const finish = events.find(row => row.event === 'Затмение снято, сохранение загружено');
    assert.equal(finish?.mode, 'story');
    assert.ok(finish.hp > 0);
    assert.equal(finish.mark.unknown, 0);
    assert.equal(finish.mark.adventure + finish.mark.peace, finish.steps);
    assert.deepEqual(events.at(-1).journey.marks.finale, finish.mark);
    if (seed === 53 && size === 'small') {
      const death = events.find(row => row.event === 'Смерть');
      const home = events.find(row => row.event === 'Штатный респаун после спуска');
      const passage = events.find(row => row.event === 'Проход под башней открыт');
      const tower = events.find(row => row.event === 'Основание башни');
      assert.equal(home.steps - death.steps, 150);
      assert.ok(home.steps < passage.steps && passage.steps < finish.steps);
      assert.ok(home.x < passage.x && passage.x < tower.column && tower.column < finish.x);
      assert.deepEqual(events.at(-1).deaths, [home.death]);
    }
  });
}
