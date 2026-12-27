import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { newBeaconRoute, stepBeaconRoute } from './beacon-route.mjs';
import { renderer } from '../game/render.js';
import { sample } from '../game/audio.js';
import { STEP } from '../game/world.js';

const tmp = mkdtempSync(join(tmpdir(), 'foxlight-'));
const fps = 60,
  rate = 44100,
  music = sample('music');
const audio = new Float32Array(rate * 40);
const movie = 'outputs/Foxlight-Gameplay.mp4';
mkdirSync('outputs', { recursive: true });
try {
  const d = newBeaconRoute();
  while (!d.done) {
    stepBeaconRoute(d);
    for (const id of d.world.sounds) {
      const samples = sample(id),
        offset = Math.floor(rate * d.frames * STEP);
      for (let j = 0; j < samples.length; j++) audio[offset + j] += samples[j];
    }
    d.world.sounds.length = 0;
  }
  const duration = d.frames * STEP,
    frames = Math.ceil(duration * fps);
  const track = audio.subarray(0, Math.round((frames / fps) * rate));
  for (let i = 0; i < track.length; i++) {
    const fade = Math.min(1, ((track.length - i) / rate) * 0.95);
    track[i] = Math.tanh((track[i] + music[i % music.length] * 1.3) * 1.34) * fade;
  }
  const path = join(tmp, 'score.f32');
  writeFileSync(path, new Uint8Array(track.buffer, 0, track.byteLength));
  const run = newBeaconRoute(),
    r = renderer(),
    app = { mode: 'play', px: -1, py: -1 };
  const out = spawn(
    process.env.FFMPEG || 'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      '-s',
      '512x288',
      '-r',
      String(fps),
      '-i',
      'pipe:0',
      '-f',
      'f32le',
      '-ar',
      String(rate),
      '-ac',
      '1',
      '-i',
      path,
      '-vf',
      'scale=1536:864:flags=neighbor:out_color_matrix=bt709',
      '-pix_fmt',
      'yuv420p',
      '-colorspace',
      'bt709',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-c:v',
      process.env.FOX_CODEC || 'libx264',
      '-b:v',
      '10M',
      '-g',
      '120',
      '-c:a',
      'aac',
      '-b:a',
      '144k',
      '-movflags',
      '+faststart',
      movie,
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );
  const exit = once(out, 'close');
  out.stdin.on('error', () => {});
  for (let i = 0; i < frames; i++) {
    while (run.frames < Math.round(i / fps / STEP) && !run.done) stepBeaconRoute(run);
    run.world.sounds.length = 0;
    const frame = r(run.world, app);
    if (!out.stdin.write(Buffer.from(frame.bytes))) await once(out.stdin, 'drain');
  }
  out.stdin.end();
  const [code] = await exit;
  if (code) throw new Error('Encoder failed with exit code ' + code);
  console.log(movie, frames, 'frames at', fps, 'fps /', duration.toFixed(2), 'seconds');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
