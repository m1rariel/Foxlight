import { createFrame, clearFrame, createFx, composite } from 'pixelfx';
import * as slash from 'pixelfx/fx/melee/sword-slash';
import * as spark from 'pixelfx/fx/impacts/hit-spark';
import * as poof from 'pixelfx/fx/spawn/poof';
import * as loot from 'pixelfx/fx/pickups/collect-burst';
import * as bonfire from 'pixelfx/fx/fire/campfire';
import * as fireball from 'pixelfx/fx/fire/fireball';
import * as manaBurst from 'pixelfx/fx/arcane/mana-burst';
import { surface, abs, floor, round, mod, min, max, mix } from './art.js';
import { sparkSpeed } from './world.js';

const settings = {
  slash: [
    slash,
    1,
    {
      palette: ['#204888', '#266bb0', '#1bafc3', '#2ad9e3', '#72f8ee', '#cefdfb', '#ffffff'],
      radius: 44,
      light: 0.72,
    },
  ],
  hit: [spark, 0.91, { height: 17, light: 0.54 }],
  chip: [spark, 0.65, { height: 16, light: 0.72 }],
  poof: [poof, 0.75, { palette: ['#482647', '#754e9e', '#b685d5', '#e3c9f8', '#fff3de', '#ffffff'] }],
  loot: [loot, 0.9, { palette: ['#71301a', '#ed712d', '#ffd343', '#fff379', '#fff5dc', '#ffffff'] }],
  burningWood: [bonfire, .75, { flameOnly:true, light:.55, height:19 }],
  camp: [bonfire, 0.8, { light: 0.8, height: 23 }],
  torch: [
    bonfire,
    1,
    { flameOnly: true, light: 1.3, height: 34, palette: ['#38145f', '#9a326b', '#fa6849', '#ffa735', '#fee876', '#fffecd'] },
  ],
  awakening: [
    manaBurst,
    0.81,
    { light: 0.78, palette: ['#34326b', '#645497', '#856ac1', '#b989de', '#f3a5dc', '#ffccbe', '#fff0cb', '#ffffff'] },
  ],
  projectile: [fireball, 0.66, { radius: 4.7, speed: 101, light: 0.65 }],
};
// Generate only the animation frames seen by the player. Reuse across instances.
function animator([modFx, scale, options]) {
  const {
    size: [w, h],
    origin: [ox, oy],
    fps,
    duration,
    loop,
  } = modFx.meta;
  const fx = createFx(modFx, { x: ox, y: oy, ...options });
  const frame = createFrame(w, h),
    out = surface(w, h),
    frames = [];
  function generate() {
    if (frames.length) fx.update(1 / fps);
    clearFrame(frame);
    fx.draw(frame);
    composite(frame, out.bytes);
    let x1 = w,
      x2 = -1,
      y1 = h,
      y2 = -1;
    for (let i = 0; i < out.data.length; i++) {
      if (out.data[i] >>> 24 < 4) continue;
      let u = i % w,
        v = floor(i / w);
      x1 = min(x1, u);
      x2 = max(x2, u);
      y1 = min(y1, v);
      y2 = max(y2, v);
    }
    if (x2 < x1) {
      frames.push(null);
      return;
    }
    const sprite = surface(max(1, round((x2 - x1 + 1) * scale)), max(1, round((y2 - y1 + 1) * scale)));
    for (let y = 0; y < sprite.h; y++)
      for (let x = 0; x < sprite.w; x++)
        sprite.data[y * sprite.w + x] = out.data[(y1 + floor(y / scale)) * w + x1 + floor(x / scale)];
    frames.push({ sprite, cx: round((ox - x1) * scale), cy: round((oy - y1) * scale) });
  }
  return (t) => {
    if (t < 0 || (!loop && t >= duration)) return null;
    const index = floor((loop ? mod(t, duration) : t) * fps + 1e-6);
    while (frames.length <= index) generate();
    return frames[index];
  };
}
const cache = {};
const frameAt = (id, t) => (cache[id] ??= animator(settings[id]))(t);
export function effect(b, id, x, y, t, dir = 1, flash = false) {
  if (x < -100 || x > b.w + 100) return;
  const f = frameAt(id, t);
  if (f) b.blit(f.sprite, x - (dir < 0 ? f.sprite.w - f.cx - 1 : f.cx), y - f.cy, dir < 0, flash);
}

export function drawProjectile(b, { x, y, dx, dy, age }, cam) {
  x = round(x - cam);
  y = round(y);
  if (x < -80 || x >= b.w + 80 || y < -b.offsetY - 80 || y >= b.h - b.offsetY + 80) return;

  const { sprite, cx, cy } = frameAt('projectile', age);
  b.glow(x, y, 34, 'ff932d', 0.62);
  b.glow(x - dx * 14, y - dy * 14, 21, 'ff683a', min(0.27, age * 5));

  // Sample the cached pixel art along the exact flight vector. The tail grows from the muzzle.
  const tail = max(10, age * sparkSpeed);
  const rx = max(cx, sprite.w - cx), ry = max(cy, sprite.h - cy);
  const width = Math.ceil(rx * abs(dx) + ry * abs(dy));
  const height = Math.ceil(rx * abs(dy) + ry * abs(dx));
  y += b.offsetY;
  const left = max(-x, -width), right = min(b.w - x, width + 1);
  for (let v = max(-y, -height); v < min(b.h - y, height + 1); v++) {
    const row = (y + v) * b.w + x;
    for (let u = left; u < right; u++) {
      const along = u * dx + v * dy;
      const sx = round(cx + along), sy = round(cy + v * dx - u * dy);
      if (sx < 0 || sx >= sprite.w || sy < 0 || sy >= sprite.h) continue;
      const pixel = sprite.data[sy * sprite.w + sx];
      const alpha = (pixel >>> 24) * min(1, max(0, (along + tail + 5) / 5));
      if (alpha > 0) b.data[row + u] = alpha === 255 ? pixel : mix(b.data[row + u], pixel, alpha / 255);
    }
  }
}
