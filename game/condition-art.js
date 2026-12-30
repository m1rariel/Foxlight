import { mix } from './art.js';
import { text, width } from './type.js';

// Original 9 × 8 silhouettes: flask, drop, flame, snail, crossed eye,
// split shield and snowflake. Shape carries the meaning as well as colour.
const marks = [
  ['poison', 'Отравление', '9cdb75', ['..111....','...1.....','..121....','.12221...','.12221...','1222221..','1222221..','.11111...']],
  ['bleed', 'Кровотечение', 'ff7284', ['....1....','...121...','...121...','..12221..','.1222221.','.1222221.','..12221..','...111...']],
  ['burn', 'Горение', 'ffb454', ['....1....','...121...','.1.121...','.121221..','12222221.','12233221.','.123321..','..1111...']],
  ['slow', 'Замедление', 'dac27f', ['......1.1','..111.121','.12221.1.','12212211.','122122221','.12221221','..111111.','.11111111']],
  ['blind', 'Ослепление', 'c5a4e9', ['1........','.1.111...','..12221..','.1212121.','122212221','.1222121.','..111.1..','.......1.']],
  ['vulnerable', 'Уязвимость', 'ffa88c', ['1111.1111','1221.1221','122.12221','1221.1221','.121.121.','.121.121.','..1.121..','...11....']],
  ['fatigue', 'Медленные атаки', 'db9cff', ['......111','.....121.','....121..','.1.121...','..111....','..1111...','.1....1..','1........']],
  ['frost', 'Обморожение', 'a1e7f5', ['.1..1..1.','..1.1.1..','...111...','111232111','...111...','..1.1.1..','.1..1..1.','....1....']],
];
const active = value => Number.isFinite(value?.remaining) && value.remaining > 0;

export function drawConditions(b, h, x, y, app = {}, deferHint = false) {
  let index = 0, hover;
  for (const [key, name, color, rows] of marks) {
    const value = h?.conditions?.[key];
    if (!active(value)) continue;
    const left = x + index++ * 19;
    b.r(left, y, 18, 16, '201c31');
    for (let v = 0; v < rows.length; v++) for (let u = 0; u < rows[v].length; u++) {
      const ink = rows[v][u];
      if (ink !== '.') b.p(left + 4 + u, y + v, ink === '1' ? color : ink === '3' ? 'fff4ce' : mix(color, '201c31', 0.35));
    }
    text(b, Math.min(999, Math.max(1, Math.ceil(value.remaining - 1e-8))), left + 9, y + 9, color, 0.5, 1, 0);
    if (app.px >= left && app.px < left + 18 && app.py >= y && app.py < y + 8)
      hover = { name, color, value, key };
  }
  if (!hover) return;
  const drawHint = () => {
    const { name, color, value, key } = hover;
    const line = `${name}${key === 'frost' ? ` ${Math.max(1, Math.min(3, Math.floor(value.level || 1)))}/3` : ''} · ${value.remaining.toFixed(2)} С`;
    const w = width(line) + 10, left = Math.max(0, Math.min(x, b.w - w));
    const top = y + 19;
    b.r(left, top, w, 15, '201c31');
    b.r(left, top, w, 1, color);
    text(b, line, left + 5, top + 4, 'fff2c5', 0, 1, 0);
  };
  if (deferHint) return drawHint;
  drawHint();
}

export function drawAfflictions(b, h, x, y, t = 0) {
  const frost = h?.conditions?.frost;
  if (active(frost)) {
    const level = Math.max(1, Math.min(3, Math.floor(frost.level || 1)));
    for (let i = 0; i < level * 2; i++) {
      const side = i % 2 ? 1 : -1, row = Math.floor(i / 2);
      const cx = Math.round(x + side * (8 + row * 2)), cy = Math.round(y - 3 - row * 8);
      b.line(cx, cy - 4, cx - 2, cy, '82badb');
      b.line(cx - 2, cy, cx, cy + 3, '5282b8');
      b.line(cx, cy - 4, cx + 2, cy, 'd6f9ff');
      b.line(cx + 2, cy, cx, cy + 3, '82badb');
      b.line(cx, cy - 3, cx, cy + 1, 'a1e7f5');
      if ((Math.floor(t * 4) + i) % 4 === 0) b.p(cx, cy - 3, 'ffffff');
    }
  }
  if (!active(h?.conditions?.blind)) return;
  // Sparse moving dark wisps stay near the hero. The centre and the distant
  // world remain readable; blend with the world rather than painting a black disc.
  const cx = Math.round(x), cy = Math.round(y - 18), phase = Math.floor(t * 8);
  for (let dy = -26; dy <= 26; dy++) for (let dx = -31; dx <= 31; dx++) {
    const r = dx * dx / (31 * 31) + dy * dy / (26 * 26);
    if (r < 0.13 || r > 1 || (dx + 2 * dy + phase) % 5 > 1 || (dx + 2 * dy + phase) % 5 < -1) continue;
    const px = cx + dx, py = cy + dy + b.offsetY;
    if (px < 0 || py < 0 || px >= b.w || py >= b.h) continue;
    const at = py * b.w + px;
    b.data[at] = mix(b.data[at], '20192e', r < 0.65 ? 0.6 : 0.3);
  }
}
