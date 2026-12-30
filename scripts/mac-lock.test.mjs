import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const { scripts } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
const runner = `
  import { runMac } from '${new URL('./mac-lock.mjs', import.meta.url).href}';
  await runMac(process.argv[1], async run => {
    await new Promise(resolve => setTimeout(resolve, 30));
    run('/bin/sh', 'stage', 'build');
  });
`;

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'foxlight-mac-'));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  const bin = join(cwd, 'outputs/Foxlight.app/Contents/MacOS');
  mkdirSync(bin, { recursive: true });
  const stage = `#!/bin/sh
/usr/bin/lockf -ks -t 0 work/mac.lock /usr/bin/true
[ "$?" = 75 ] || exit 10
echo "$JOB $1 start" >> log
sleep 0.1
[ "$FAIL" != "$1" ] || exit 11
echo "$JOB $1 end" >> log
`;
  writeFileSync(join(cwd, 'stage'), stage);
  writeFileSync(join(bin, 'Foxlight'), stage, { mode: 0o755 });
  return {
    run: (job, mode, fail = '') => exec(process.execPath, ['--input-type=module', '-e', runner, ...mode], {
      cwd, env: { ...process.env, JOB: job, FAIL: fail }, timeout: 10000
    }),
    log: () => readFileSync(join(cwd, 'log'), 'utf8').trim().split('\n'),
    unlocked: () => spawnSync('/usr/bin/lockf', ['-ks', '-t', '0', 'work/mac.lock', '/usr/bin/true'], { cwd }).status
  };
}

test('#583 · standalone builds and checks cannot interrupt build-and-test', async t => {
  assert.equal(scripts.test, 'npm run test:game && node scripts/mac.mjs build-and-test');
  assert.equal(scripts['build:mac'], 'node scripts/mac.mjs');
  assert.equal(scripts['test:mac'], 'node scripts/mac.mjs test');
  const { run, log, unlocked } = fixture(t);
  await Promise.all([run('suite', ['build-and-test']), run('build', []), run('check', ['test'])]);
  const events = log();
  const i = events.indexOf('suite build start');
  assert.deepEqual(events.splice(i, 4), [
    'suite build start', 'suite build end', 'suite --self-test start', 'suite --self-test end'
  ]);
  if (events[0] === 'check --self-test start') events.push(...events.splice(0, 2));
  assert.deepEqual(events, ['build build start', 'build build end', 'check --self-test start', 'check --self-test end']);
  assert.equal(unlocked(), 0);
});

test('#583 · either stage failing releases the lock and a failed build skips the check', async t => {
  const { run, log, unlocked } = fixture(t);
  for (const fail of ['build', '--self-test']) {
    await assert.rejects(run('suite', ['build-and-test'], fail), error => error.code === 1 && !error.killed);
    assert.equal(unlocked(), 0);
  }
  assert.deepEqual(log(), ['suite build start', 'suite build start', 'suite build end', 'suite --self-test start']);
  await run('retry', ['test']);
  assert.equal(log().at(-1), 'retry --self-test end');
});
