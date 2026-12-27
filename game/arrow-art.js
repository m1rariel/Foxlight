import { round } from './art.js';

// The point at the right edge is the collision coordinate. The notched
// feathers at the left edge sit on the string while the bow is drawn.
const arrow = [
  '#####.............##.....',
  '#Hrrr#............#Hl#...',
  '.#Hrrr#############Hlls#.',
  'HwooowHowwwwwwwwoHslssslH',
  '.#hrkk#ddddddddddd#smmn#.',
  '#hrkk#............#mn#...',
  '#####.............##.....',
];
const wood = {
  '#':'271b32', H:'fff8dc', h:'f9ce91', o:'e79a45', w:'ffd183', d:'884233',
};
const steel = { ...wood, r:'ef6755', k:'973354', l:'d4f6ff', s:'a2c6df', m:'6488a8', n:'414b6a' };
const poison = { ...wood, r:'bbf754', k:'3e9b52', l:'deff96', s:'9df047', m:'52bb47', n:'225954' };
const gold = { ...wood, r:'ffdc57', k:'ec7c36', l:'ffffa2', s:'ffdd57', m:'ff9937', n:'b74e35' };
const length = arrow[0].length - 1;
const radius = (arrow.length - 1) / 2;

export function drawArrow(b, x, y, dx, dy, kind, charged) {
  const poisoned = kind === 'poisonArrow';
  const palette = poisoned ? poison : charged ? gold : steel;
  if (charged) b.glow(x, y, 16, 'ffce63', .7);
  if (poisoned) b.glow(x, y, 14, '77ef66', .5);

  // Sample backwards from screen pixels so even shallow angles have solid shafts.
  // Both projectile systems provide a normalised flight vector.
  const tx = round(-dx * length), ty = round(-dy * length);
  const left = Math.min(tx, 0) - radius, right = Math.max(tx, 0) + radius;
  const top = Math.min(ty, 0) - radius, bottom = Math.max(ty, 0) + radius;
  for (let v = top; v <= bottom; v++) {
    for (let u = left; u <= right; u++) {
      const row = radius + round(v * dx - u * dy);
      const col = length + round(u * dx + v * dy);
      const color = palette[arrow[row]?.[col]];
      if (color) b.p(x + u, y + v, color);
    }
  }
}

export function drawBow(b, x, y, tension) {
  const nock = x - 5 - round(10 * tension);
  const tip = x - 5 - round(4 * tension);
  const reach = 13 - round(2 * tension);
  const bend = x + 1 - round(2 * tension);
  for (const side of [-1, 1]) {
    const end = y + side * reach;
    b.line(tip, end, nock, y, 'f4deb3');
    const shoulder = y + side * 7;
    // The grip stays in the paw as both limbs flex towards the string.
    for (const [width, color] of [[4, '291b32'], [3, '884334'], [1, 'ffbf62']]) {
      b.line(tip, end, bend, shoulder, color, width);
      b.line(bend, shoulder, x + 2, y, color, width);
    }
    b.r(tip - 1, end - 1, 3, 3, '66819c');
    b.r(tip - 1, end - 1, 2, 2, 'd2effb');
    b.p(tip - 1, end - 1, 'fff8dc');
    b.r(x, y + side * 4, 3, 1, 'ffdd79');
  }
  if (tension > 0) b.stamp(nock, y - radius, arrow, tension >= 1 ? gold : steel);
}
