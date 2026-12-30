import { creatureFingerprint } from '../macos/creature-check.js';
import { build } from 'esbuild';
import { runMac } from './mac-lock.mjs';
import { diagnosticsEndpoint } from './diagnostics-config.mjs';
import { copyFileSync, mkdirSync, rmSync, writeFileSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { arenaTracks } from '../game/boss-score.js';
import { sample } from '../game/audio.js';
import { surface, mix } from '../game/art.js';
import { drawHero } from '../game/hero.js';
import { createGame } from '../game/world.js';
import { encodePNG } from '../pixelfx/tools/lib/png.mjs';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
await runMac(process.argv[2], buildMac);

async function buildMac(run) {
  const endpoint = diagnosticsEndpoint();
  const app = 'outputs/Foxlight.app', tmp = 'work/mac';
  const bin = app + '/Contents/MacOS/Foxlight', res = app + '/Contents/Resources';
  const targets = ['arm64', 'x86_64'];
  mkdirSync(tmp, { recursive: true });
  {
    const sources = readdirSync('macos').filter(f => f.endsWith('.swift')).map(f => 'macos/' + f);
    for (const arch of targets)
      run('swiftc', '-O', '-module-cache-path', tmp + '/cache', '-target', arch + '-apple-macosx13.0',
          ...sources, '-o', tmp + '/Foxlight-' + arch);
  }
  rmSync(app, { recursive: true, force: true });
  mkdirSync(app + '/Contents/MacOS', { recursive: true });
  mkdirSync(res, { recursive: true });
  run('lipo', '-create', ...targets.map(arch => tmp + '/Foxlight-' + arch), '-output', bin);
  copyFileSync('macos/Info.plist', app + '/Contents/Info.plist');
  if (endpoint) writeFileSync(res + '/diagnostics-url.txt', endpoint);
  for (const name of ['LICENSE','NOTICE.md']) copyFileSync('pixelfx/' + name, res + '/PixelFX-' + name);
  copyFileSync('game/assets/SOURCES.md', res + '/Superpowers-SOURCES.md');
  const creatureAtlas = JSON.parse(readFileSync('assets/foxlight/creatures/atlas.json', 'utf8'));
  if (creatureAtlas.creatures.length !== 48) throw new Error('Expected 48 creature sheets');
  mkdirSync(res + '/creatures', { recursive: true });
  const creatureIds = new Set();
  for (const { id, file } of creatureAtlas.creatures) {
    if (!/^[a-z][a-z0-9-]*$/.test(id) || file !== `sheets/${id}.png` || creatureIds.has(id))
      throw new Error('Invalid creature sheet entry');
    creatureIds.add(id);
    copyFileSync('assets/foxlight/creatures/' + file, res + '/creatures/' + id + '.png');
  }
  await build({ entryPoints: ['macos/entry.js'], bundle: true, format: 'iife', platform: 'neutral',
    define: { CREATURE_FINGERPRINT: String(creatureFingerprint()) },
    target: 'safari16', charset: 'utf8', legalComments: 'inline', outfile: res + '/valley.js' });

  // Prepare native, uncompressed mono PCM from the game's own score.
  for (const id of 'music click jump swing hit hurt mine chop step land plant win loot eat howl spore rattle snap parry'.split(' ').concat(arenaTracks)) {
    const samples = sample(id), size = samples.length * 2, wav = Buffer.alloc(44 + size);
    wav.write('RIFF'); wav.writeUInt32LE(36 + size, 4); wav.write('WAVEfmt ', 8);
    wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(44100, 24); wav.writeUInt32LE(88200, 28);
    wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36);
    wav.writeUInt32LE(size, 40);
    samples.forEach((v, i) => wav.writeInt16LE(Math.round(32767 * Math.tanh(v)), 44 + i * 2));
    writeFileSync(res + '/' + id + '.wav', wav);
  }

  // Dock portrait drawn from the actual player sprite.
  const icon = surface(36, 36);
  for (let y = 0; y < 36; y++) icon.r(0, y, 36, 1, mix('1b153c','8d3556',y / 35));
  icon.glow(18, 19, 18, 'fe772d', 0.9);
  drawHero(icon, { ...createGame().h, tool: 3 }, 17, 47, 0);
  icon.star(31, 8, 2, 'ffdb82');
  icon.star(4, 20, 1, 'fff6ae');
  const iconIds = ['icp4','ic11','icp5','ic12','ic07','ic13','ic08','ic14','ic09','ic10'];
  const layers = [];
  function chunk(id, bytes) {
    const header = Buffer.alloc(8);
    header.write(id);
    header.writeUInt32BE(bytes.length + 8, 4);
    return Buffer.concat([header,bytes]);
  }
  for (const points of [16,32,128,256,512]) for (const ratio of [1,2]) {
    const n = points * ratio, bitmap = surface(n,n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = ((x + .5) / n - .5) / .41, v = ((y + .5) / n - .5) / .41;
      if (Math.abs(u) ** 5 + Math.abs(v) ** 5 < 1)
        bitmap.data[y*n+x] = icon.data[Math.floor(18+u*18)+36*Math.floor(18+v*18)];
    }
    layers.push(chunk(iconIds[layers.length], encodePNG(n,n,bitmap.bytes)));
  }
  writeFileSync(res + '/Foxlight.icns', chunk('icns', Buffer.concat(layers)));
  run('codesign','--force','--sign','-',app);
  run('codesign','--verify','--strict','--all-architectures',app);
  run('ditto','-c','-k','--keepParent','--norsrc',app,'outputs/Foxlight-macOS.zip');
}
