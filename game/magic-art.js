import { smooth } from 'pixelfx';
import { abs, sin, max, mix, random } from './art.js';
import { BEACON, WEST, EAST, ground } from './valley.js';
import { awakeningDuration } from './world.js';
import { effect } from './effects.js';

const release = 0.63;
const waveSpeed = 420;

const seed = random(0xb3ac09);
const motes = [];
for (let x = WEST; x < EAST; x += seed(7, 18)) {
  motes.push({
    x,
    y: ground(x),
    delay: seed(-0.49, 0.54),
    life: seed(0.65, 1.45),
    rise: seed(17, 61),
    drift: seed(5, 28),
    phase: seed(0, 6.28),
  });
}

export const awakeningAge = (g) => g.win > 0 ? awakeningDuration - g.win : Infinity;
export const awakeningNight = (age) => 0.84 * smooth(0, release, age) * (1 - smooth(2.15, 4.65, age));
export const waveArrival = (x) => release + abs(x - BEACON) / waveSpeed;

function crest(b, front, cam, dir, age, strength) {
  const x = front - cam, y = ground(front), lean = 27 + 23 * strength;
  b.glow(x, y - 16, 59, 'c2a8ff', 0.43 * strength);
  b.glow(x + dir * 9, y + 3, 29, 'ffdb9c', 0.43 * strength);

  // The foot of the wave follows the valley floor while the crest trails over it.
  for (let i = 0; i < 3; i++) {
    const tail = i * 11, height = (45 + i * 6) * (0.65 + 0.35 * strength);
    let px = x - dir * tail, py = ground(px + cam) - 1;
    for (let j = 1; j <= 12; j++) {
      const u = j / 12;
      const nx = x - dir * (tail + lean * u * u),
        ny = y - 1 - u * height + sin(age * 20 + j * 0.44 + dir + i) * 2 * u;
      const k = strength * (1 - u ** 3) / (1 + i * 0.4);
      if (k > 0.13) {
        const color = mix('8464aa', j < 5 ? 'fff4bd' : 'ffc5ec', k);
        if (i === 0 && j < 9) b.line(px + dir, py, nx + dir, ny, mix('7351a3', color, 0.59));
        b.line(px, py, nx, ny, color);
      }
      px = nx;
      py = ny;
    }
  }
}

export function drawAwakening(b, cam, age) {
  if (age >= awakeningDuration) return;
  const x = BEACON - cam;
  effect(b, 'awakening', x, ground(BEACON) - 51, age - 0.45);
  if (age > release) {
    const radius = (age - release) * waveSpeed;
    const strength = smooth(0, 34, radius) * (1 - smooth(890, 1580, radius) * 0.62);
    for (const dir of [-1, 1]) {
      const front = BEACON + dir * radius;
      if (front < WEST - 40 || front > EAST + 40 || front < cam - 64 || front > cam + b.w + 64) continue;
      crest(b, front, cam, dir, age, strength);
    }
  }

  const fade = 1 - smooth(4.35, awakeningDuration, age);
  for (const m of motes) {
    if (m.x < cam - 40 || m.x > cam + b.w + 40) continue;
    const t = age - max(0.08, waveArrival(m.x) + m.delay);
    if (t <= 0 || t >= m.life) continue;
    const u = t / m.life, power = fade * smooth(0, 0.11, u) * (1 - smooth(0.46, 1, u));
    const x = m.x - cam + (m.x < BEACON ? -1 : 1) * m.drift * u + 3 * sin(m.phase + u * 5) * u;
    const y = m.y - 2 - m.rise * u;
    const warm = m.phase < 3, color = mix(warm ? '905b73' : '6a68af', warm ? 'fff0b7' : 'f1ccff', power);
    if (power < 0.08) continue;
    if (m.rise > 50 && power > 0.65) {
      b.glow(x, y, 10, color, 0.65 * power);
      b.star(x, y, 2, color);
    } else {
      if (u < 0.44) b.line(x, y, x + sin(m.phase) * 2, y + m.rise * 0.13, mix('80628e', color, 0.64));
      b.p(x, y, color);
    }
  }
}
