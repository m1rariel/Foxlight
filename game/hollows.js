const im = Math.imul;
const hash = (s, x, y) => {
  let n = im(s, 0x9e3779b1) ^ im(x, 0x27d4eb2d) ^ im(y, 0x165667b1);
  n = im(n ^ (n >>> 15), 0x85ebca6b);
  n = im(n ^ (n >>> 13), 0xc2b2ae35);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
function vnoise(s, x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(s, ix, iy), b = hash(s, ix + 1, iy);
  const c = hash(s, ix, iy + 1), d = hash(s, ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(s, x, y) {
  const a = vnoise(s, x, y);
  const b = vnoise(s + 1013, x * 2.03 + 17.3, y * 2.03 - 9.1);
  return (a + 0.5 * b) / 1.5;
}
// Two warped families of tunnels intersect in larger chambers. Expand the
// contours vertically so that narrow passages have room for a two-cell body.
export function hollow(seed, x, y, last) {
  const S = seed | 0;
  const raw = Y => {
    const wx = fbm(S + 31, x / 96, Y / 96) - 0.5;
    const wy = fbm(S + 79, x / 96 + 13.7, Y / 96 - 5.2) - 0.5;
    const ta = (Y + 0.63 * x) / 43 + 3.1 * wx + 2.2 * wy;
    const tb = (Y - 0.58 * x) / 37 + 2.6 * wy - 2.3 * wx;
    const wa = 0.063 + 0.033 * vnoise(S + 113, x / 55, Y / 55);
    const wb = 0.058 + 0.033 * vnoise(S + 127, x / 55 + 8.3, Y / 55 + 4.1);
    return Math.abs(ta - Math.round(ta)) < wa ||
           Math.abs(tb - Math.round(tb)) < wb;
  };
  return raw(y) || (y > 0 && raw(y - 1)) || (y < last && raw(y + 1)) ||
    (y === 2 && raw(0)) || (y === last - 2 && raw(last));
}
