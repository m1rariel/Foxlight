import { c, Screen } from './art.js';

// Compact bitmap letters, including Cyrillic, keep the HUD crisp at all zoom levels.
const glyphs = {
  А: [14, 17, 17, 31, 17, 17, 17],
  Б: [31, 16, 16, 30, 17, 17, 30],
  В: [30, 17, 17, 30, 17, 17, 30],
  Г: [31, 16, 16, 16, 16, 16, 16],
  Д: [14, 10, 10, 10, 10, 31, 17],
  Е: [31, 16, 16, 30, 16, 16, 31],
  Ё: [10, 0, 31, 16, 30, 16, 31],
  Ж: [21, 21, 21, 14, 21, 21, 21],
  З: [30, 1, 1, 14, 1, 1, 30],
  И: [17, 17, 19, 21, 25, 17, 17],
  Й: [10, 4, 17, 19, 21, 25, 17],
  К: [17, 18, 20, 24, 20, 18, 17],
  Л: [7, 9, 9, 9, 9, 9, 17],
  М: [17, 27, 21, 21, 17, 17, 17],
  Н: [17, 17, 17, 31, 17, 17, 17],
  О: [14, 17, 17, 17, 17, 17, 14],
  П: [31, 17, 17, 17, 17, 17, 17],
  Р: [30, 17, 17, 30, 16, 16, 16],
  С: [14, 17, 16, 16, 16, 17, 14],
  Т: [31, 4, 4, 4, 4, 4, 4],
  У: [17, 17, 17, 15, 1, 17, 14],
  Ф: [4, 14, 21, 21, 21, 14, 4],
  Х: [17, 17, 10, 4, 10, 17, 17],
  Ц: [18, 18, 18, 18, 18, 31, 1],
  Ч: [17, 17, 17, 15, 1, 1, 1],
  Ш: [21, 21, 21, 21, 21, 21, 31],
  Щ: [21, 21, 21, 21, 21, 31, 1],
  Ъ: [24, 8, 8, 14, 9, 9, 14],
  Ы: [17, 17, 17, 29, 21, 21, 29],
  Ь: [16, 16, 16, 30, 17, 17, 30],
  Э: [14, 17, 1, 15, 1, 17, 14],
  Ю: [18, 21, 21, 29, 21, 21, 18],
  Я: [15, 17, 17, 15, 5, 9, 17],
  0: [14, 17, 17, 21, 17, 17, 14],
  1: [2, 6, 2, 2, 2, 2, 7],
  2: [14, 17, 1, 2, 4, 8, 31],
  3: [30, 1, 1, 14, 1, 1, 30],
  4: [2, 6, 10, 18, 31, 2, 2],
  5: [31, 16, 16, 30, 1, 1, 30],
  6: [14, 16, 16, 30, 17, 17, 14],
  7: [31, 1, 2, 2, 4, 4, 4],
  8: [14, 17, 17, 14, 17, 17, 14],
  9: [14, 17, 17, 15, 1, 1, 14],
  ' ': [0],
  '%': [25, 26, 2, 4, 8, 11, 19],
  '+': [0, 4, 4, 31, 4, 4, 0],
  '-': [0, 0, 0, 7],
  '—': [0, 0, 0, 31],
  '–': [0, 0, 0, 15],
  '−': [0, 0, 0, 31],
  '(': [1, 2, 4, 4, 4, 2, 1],
  ')': [4, 2, 1, 1, 1, 2, 4],
  '[': [7, 4, 4, 4, 4, 4, 7],
  ']': [7, 1, 1, 1, 1, 1, 7],
  '«': [0, 5, 10, 20, 10, 5, 0],
  '»': [0, 20, 10, 5, 10, 20, 0],
  '…': [0, 0, 0, 0, 0, 0, 21],
  '/': [1, 1, 2, 4, 8, 16, 16],
  ':': [0, 1, 1, 0, 1, 1],
  '.': [0, 0, 0, 0, 0, 1, 1],
  ',': [0, 0, 0, 0, 0, 1, 2],
  '!': [1, 1, 1, 1, 1, 0, 1],
  '?': [14, 17, 1, 2, 4, 0, 4],
  '×': [0, 0, 5, 2, 5, 0, 0],
  '>': [8, 4, 2, 1, 2, 4, 8],
  '<': [1, 2, 4, 8, 4, 2, 1],
  '·': [0, 0, 0, 1],
  '=': [0, 0, 15, 0, 15],
  G: [14,17,16,23,17,17,14],
  Q: [14,17,17,17,21,18,13],
  I: [7, 2, 2, 2, 2, 2, 7],
  J: [7, 2, 2, 2, 2, 18, 12],
  D: [30, 17, 17, 17, 17, 17, 30],
  F: [31, 16, 16, 30, 16, 16, 16],
  L: [16, 16, 16, 16, 16, 16, 31],
  N: [17, 25, 25, 21, 19, 19, 17],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 21, 10],
  Z: [31, 1, 2, 4, 8, 16, 31],
};
for (let [s, g] of Object.entries({
  A: 'А',
  B: 'В',
  C: 'С',
  E: 'Е',
  H: 'Н',
  K: 'К',
  M: 'М',
  O: 'О',
  P: 'Р',
  T: 'Т',
  X: 'Х',
  Y: 'У',
}))
  glyphs[s] = glyphs[g];
// Give distinguishing strokes more space when adjacent rows or columns
// can land on the same display pixel.
const smallGlyphs = {
  Q: [14, 17, 17, 17, 21, 10, 5],
  N: [17, 25, 29, 21, 23, 19, 17],
  B: [28, 18, 18, 30, 17, 17, 30],
  D: [28, 10, 9, 9, 9, 10, 28],
  G: [14, 17, 16, 16, 23, 17, 15],
  I: [2, 2, 2, 2, 2, 2, 2],
  S: [14, 17, 24, 14, 3, 17, 14],
  T: [31, 4, 4, 4, 4, 4, 14],
  V: [17, 17, 17, 10, 10, 4, 4],
  Z: [31, 3, 6, 4, 12, 24, 31],
  И: [17, 19, 19, 21, 21, 25, 25],
  М: [27, 27, 21, 17, 17, 17, 17],
  Л: [7, 5, 9, 9, 9, 9, 17],
  Щ: [21, 21, 21, 21, 31, 1, 1],
  Ъ: [28, 4, 4, 6, 5, 5, 6],
  Э: [14, 17, 1, 31, 1, 17, 14],
  К: [17, 18, 24, 28, 24, 18, 17],
};
smallGlyphs.K = smallGlyphs.К;
smallGlyphs.M = smallGlyphs.М;
const letters = {};
for (const [char, rows] of Object.entries(glyphs)) {
  const w = char === ' ' ? 3 : Math.max(...rows).toString(2).length;
  function bitmap(rows) {
    const points = [];
    for (let dy = 0; dy < rows.length; dy++)
      for (let dx = 0; dx < w; dx++) if (rows[dy] & (1 << (w - 1 - dx))) points.push(dx, dy);
    return points;
  }
  const points = bitmap(rows);
  // Taller pixel faces keep the same advance so fixed-width inventories and
  // right-aligned amounts never change their column boundaries.
  const faces=source=>[8,9].map(height=>bitmap(Array.from({length:height},(_,i)=>
    source[Math.floor((i+.5)*7/height)])));
  const small=smallGlyphs[char]??rows;
  letters[char]={w,points,small:bitmap(small),tall:faces(rows),smallTall:faces(small)};
}
// A menu measures and paints the same captions many times. Keep glyphs
// independent of zoom, position and colour, and bound changing counters.
const captions = new Map();
function layout(value) {
  const str = String(value);
  const known = captions.get(str);
  if (known) return known;
  const line = [];
  let w = -1;
  for (const ch of str.toUpperCase()) {
    const letter = letters[ch] || letters['?'];
    line.push(letter);
    w += letter.w + 1;
  }
  const result = { line, w };
  if (str.length <= 96) {
    if (captions.size >= 256) captions.delete(captions.keys().next().value);
    captions.set(str, result);
  }
  return result;
}
export const width = (str, k = 1) => k * layout(str).w;
export function text(b, str, x, y, col = 'fff2c5', align = 0, k = 1, shadow = 1) {
  const { line, w } = layout(str);
  const x0 = Math.round(x - align * (k * w));
  const height=k===1 && (b.fontHeight===8 || b.fontHeight===9)?b.fontHeight:7;
  const glyph=ch=>height===7 ? (k===1 && b.textX ? ch.small : ch.points)
    : (b.textX ? ch.smallTall : ch.tall)[height-8];
  y = Math.round(y)-(height===9?1:0);
  const print = (ox, oy, color) => {
    // Convert once per pass on the stock screen. Custom painters receive the original colour.
    if (k === 1 && b.p === Screen.prototype.p) color = c(color);
    let px = x0 + ox;
    if (k === 1 && b.p === Screen.prototype.p && b.offsetY === 0 &&
        px >= 0 && px + w <= b.w && y + oy >= 0 && y + oy + height <= b.h) {
      const {data, textX, textY, w: stride} = b;
      const top = y + oy;
      for (const ch of line) {
        const points = glyph(ch);
        for (let i = 0; i < points.length; i += 2) {
          const x = px + points[i], row = top + points[i+1];
          data[textX ? textX[x] + textY[row] * stride : x + row * stride] = color;
        }
        px += ch.w + 1;
      }
      return;
    }
    for (const ch of line) {
      const points = glyph(ch);
      for (let i = 0; i < points.length; i += 2) {
        const u = points[i], v = points[i+1];
        if (k === 1 && b.textX) b.p(b.textX[px + u] ?? -1, b.textY[y + v + oy] ?? -1, color);
        else if (k === 1) b.p(px + u, y + v + oy, color);
        else b.r(px + u * k, y + v * k + oy, k, k, color);
      }
      px += (ch.w + 1) * k;
    }
  };
  if (shadow) print(0, k, '20172d');
  if (shadow === 2) {
    print(-1, 0, '20172d');
    print(1, 0, '20172d');
    print(0, -1, '20172d');
  }
  print(0, 0, col);
}
