import { execFileSync } from 'node:child_process';
import { closeSync, mkdirSync, openSync } from 'node:fs';

export async function runMac(mode = 'build', buildMac) {
  if (!['build', 'test', 'build-and-test'].includes(mode)) throw new Error('Unknown macOS command: ' + mode);
  mkdirSync('work', { recursive: true });
  // macOS lockf locks the open file description shared with the parent.
  // Keep the inode in place so every waiter uses the same lock, even after a crash.
  const fd = openSync('work/mac.lock', 'a');
  try {
    const run = (cmd, ...args) => execFileSync(cmd, args, { stdio: ['inherit', 'inherit', 'inherit', fd] });
    run('/usr/bin/lockf', '3');
    if (mode !== 'test') await buildMac(run);
    if (mode !== 'build') run('outputs/Foxlight.app/Contents/MacOS/Foxlight', '--self-test');
  } finally {
    closeSync(fd);
  }
}
