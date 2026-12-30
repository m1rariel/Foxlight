// Pixel surface shared by the native host and the replay renderer.
// Packed RGBA is also the byte order of the PixelFX colour buffer.
export const W = 512,
  H = 288,
  TAU = 2 * Math.PI;
export const { floor, round, abs, min, max, sin, cos, sqrt, sign } = Math;
export const limit = (v, a = 0, b = 1) => max(a, min(v, b));
export const mod = (a, b) => a - b * floor(a / b);
export const lerp = (a, b, t) => a + (b - a) * t;
export const rgb = (r, g, b) => (0xff000000 | r | (g << 8) | (b << 16)) >>> 0;
const table = Object.create(null);
export function c(code) {
  if (typeof code === 'number') return code;
  if (table[code]) return table[code];
  const n = parseInt(code, 16);
  return (table[code] = rgb(n >> 16, (n >> 8) & 255, n & 255));
}
export const pal = (s) => s.split(' ').map(c);
export function mix(a, b, t) {
  a = c(a);
  b = c(b);
  return rgb(
    round(lerp(a & 255, b & 255, t)),
    round(lerp((a >>> 8) & 255, (b >>> 8) & 255, t)),
    round(lerp((a >>> 16) & 255, (b >>> 16) & 255, t)),
  );
}
// A panel over the world blends each pixel. A flat menu needs just one mix.
export function panelBackdrop(b, tint, amount, base) {
  if (base === undefined) b.shade(0, 0, b.w, b.h, tint, amount);
  else b.data.fill(mix(base, tint, amount));
}
export function random(seed) {
  let a = seed | 0;
  return (lo = 0, hi = 1) => {
    a = (Math.imul(a, 1664525) + 1013904223) | 0;
    return lo + ((hi - lo) * (a >>> 0)) / 4294967296;
  };
}
export function surface(w, h, paint) {
  const b = new Screen(w, h);
  if (paint) paint(b);
  return b;
}
export class Screen {
  constructor(w = W, h = H) {
    this.w = w;
    this.h = h;
    this.offsetY = 0;
    this.data = new Uint32Array(w * h);
    this.bytes = new Uint8ClampedArray(this.data.buffer);
  }
  p(x, y, col) {
    x = round(x);
    y = round(y) + this.offsetY;
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.data[x + y * this.w] = c(col);
  }
  r(x, y, w, h, col) {
    x = round(x);
    y = round(y) + this.offsetY;
    // Scenery details and scarf ribbons use single pixels and thin columns.
    if (w === 1 && Number.isInteger(y)) {
      if (x < 0 || x >= this.w || y >= this.h) return;
      if (h === 1) {
        if (y >= 0) this.data[x + y * this.w] = c(col);
        return;
      }
      const end = min(this.h, y + round(h));
      for (let row = max(0, y), k = c(col); row < end; row++)
        this.data[x + row * this.w] = k;
      return;
    }
    const l = max(0, x),
      u = min(this.w, x + round(w)),
      e = min(this.h, y + round(h));
    if (u <= l || y >= e) return;
    for (let i = max(0, y) * this.w, end = e * this.w, k = c(col); i < end; i += this.w)
      this.data.fill(k, i + l, i + u);
  }
  line(x, y, u, v, col, size = 1) {
    const n = max(1, abs(round(u) - round(x)), abs(round(v) - round(y)));
    for (let i = 0; i <= n; i++) {
      const a = lerp(x, u, i / n),
        b = lerp(y, v, i / n);
      if (size === 1) this.p(a, b, col);
      else this.r(a - floor(size / 2), b - floor(size / 2), size, size, col);
    }
  }
  oval(x, y, rx, ry, col) {
    rx = round(rx);
    ry = round(ry);
    x = round(x);
    y = round(y);
    const cy = y + this.offsetY;
    if (rx < 0 || ry < 0 || x + rx < 0 || x - rx >= this.w || cy + ry < -1 || cy - ry >= this.h) return;
    // Integer camera offsets allow a single clipped span per row. Preserve
    // rectangle rounding for fractional offsets used by animated sprites.
    const direct = Number.isInteger(cy), color = c(col), square = (ry + 0.35) ** 2;
    const first = direct ? max(-ry, -cy) : -ry;
    const last = direct ? min(ry, this.h - 1 - cy) : ry;
    for (let dy = first; dy <= last; dy++) {
      const u = floor((rx + 0.45) * sqrt(1 - (dy * dy) / square));
      if (!direct) this.r(x - u, y + dy, u * 2 + 1, 1, color);
      else if (x + u >= 0 && x - u < this.w) {
        const row = (cy + dy) * this.w;
        this.data.fill(color, row + max(0, x - u), row + min(this.w, x + u + 1));
      }
    }
  }
  poly(col, ...pts) {
    const n = pts.length;
    let y1 = this.h - this.offsetY,
      y2 = -this.offsetY;
    for (let i = 1; i < n; i += 2) {
      y1 = min(y1, pts[i]);
      y2 = max(y2, pts[i]);
    }
    const cuts = [];
    for (let y = max(-this.offsetY, Math.ceil(y1)); y < min(y2, this.h - this.offsetY); y++) {
      let count = 0;
      for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
        const a = pts[j + 1],
          b = pts[i + 1];
        if ((a <= y && y < b) || (b <= y && y < a))
          cuts[count++] = round(lerp(pts[j], pts[i], (y - a) / (b - a)));
      }
      // Most scanlines cover one span, in either winding direction.
      if (count === 2) {
        this.r(min(cuts[0], cuts[1]), y, abs(cuts[1] - cuts[0]) + 1, 1, col);
        continue;
      }
      if (!count) continue;
      cuts.length = count;
      cuts.sort((a, b) => a - b);
      for (let k = 0; k < cuts.length; k += 2) this.r(cuts[k], y, cuts[k + 1] - cuts[k] + 1, 1, col);
    }
  }
  star(x, y, r, col) {
    this.line(x - r + 1, y, x + r - 1, y, col);
    this.line(x, y - r, x, y + r, col);
    if (r > 2) this.r(x - 1, y - 1, 3, 3, col);
  }
  // Only immutable scenery is uploaded once to the desktop compositor.
  freezeLayer() {
    this.plane = globalThis.nativeUpload?.(this.data, this.w, this.h);
    if (this.plane >= 0 || this.w < 128) return;
    this.cacheRows();
  }
  // Also usable by a mutable animation tile after each change of pose.
  cacheRows() {
    const spans = this.rowSpans ??= new Int32Array(this.h * 3);
    spans.fill(0);
    for (let y = 0; y < this.h; y++) {
      const row = y * this.w;
      let left = 0, right = this.w;
      while (left < right && !(this.data[row + left] >>> 24)) left++;
      if (left === right) continue;
      while (!(this.data[row + right - 1] >>> 24)) right--;
      spans[3 * y] = left;
      spans[3 * y + 1] = right;
      let i = left;
      while (i < right && (this.data[row + i] >>> 24) === 255) i++;
      if (i === right) spans[3 * y + 2] = 1;
    }
  }
  glow(x, y, r, col, strength = 1) {
    // JavaScriptCore converts the native radius to Int. Fractional loop
    // indices would write to no pixels during an animated attack warning.
    r = Math.trunc(r);
    x = round(x);
    y = round(y) + this.offsetY;
    if (r < 1 || x+r<0 || y+r<0 || x-r>=this.w || y-r>=this.h) return;
    col = c(col);
    if (r >= 3 && strength >= 0 && globalThis.nativeLight)
      return globalThis.nativeLight(this.data, this.w, this.h, x, y, r, col, strength);
    const R = (col & 255) * strength,
      G = ((col >> 8) & 255) * strength,
      B = ((col >> 16) & 255) * strength;
    for (let iy = max(0, y - r); iy <= min(this.h - 1, y + r); iy++) {
      let i = iy * this.w;
      for (let ix = max(0, x - r); ix <= min(this.w - 1, x + r); ix++) {
        let a = 1 - ((ix - x) ** 2 + (iy - y) ** 2) / (r * r);
        if (a <= 0) continue;
        a = a * a * a;
        const b = this.data[i + ix];
        this.data[i + ix] = rgb(
          min(255, (b & 255) + a * R) | 0,
          min(255, ((b >>> 8) & 255) + a * G) | 0,
          min(255, ((b >>> 16) & 255) + a * B) | 0,
        );
      }
    }
  }
  shade(x, y, w, h, col, amt) {
    y += this.offsetY;
    if (globalThis.nativeShade) {
      x=round(x); y=round(y); w=round(w); h=round(h);
      if (x>=this.w || y>=this.h || x+w<=0 || y+h<=0 || w<=0 || h<=0) return;
      return globalThis.nativeShade(this.data, this.w, this.h, x, y, w, h, c(col), amt);
    }
    const k = c(col),
      x2 = min(this.w, round(x + w)),
      y2 = min(this.h, round(y + h));
    for (let yy = max(0, round(y)); yy < y2; yy++)
      for (let i = yy * this.w + max(0, round(x)), end = yy * this.w + x2; i < end; i++)
        this.data[i] = mix(this.data[i], k, amt);
  }
  blit(src, x = 0, y = 0, flip = false, flash = false) {
    x = round(x);
    y = round(y) + this.offsetY;
    if (x>=this.w || y>=this.h || x+src.w<=0 || y+src.h<=0) return;
    if (src.plane >= 0 && !flash)
      return globalThis.nativeBlit(this.data, this.w, this.h, src.plane, x, y, flip);
    const left = max(-x, 0),
      right = min(src.w, this.w - x),
      bottom = min(src.h, this.h - y);
    if (left >= right) return;
    const spans = src.rowSpans;
    for (let j = max(0, -y); j < bottom; j++) {
      let d = (y + j) * this.w + x,
        ss = j * src.w;
      let lo = left, hi = right;
      if (spans) {
        const start = spans[3 * j], end = spans[3 * j + 1];
        lo = max(lo, flip ? src.w - end : start);
        hi = min(hi, flip ? src.w - start : end);
        if (lo >= hi) continue;
        if (spans[3 * j + 2] && !flip && !flash) {
          this.data.set(src.data.subarray(ss + lo, ss + hi), d + lo);
          continue;
        }
      }
      for (let i = lo; i < hi; i++) {
        const s = src.data[ss + (flip ? src.w - 1 - i : i)],
          a = s >>> 24;
        if (!a) continue;
        this.data[d + i] =
          flash && a > 170 ? 0xffeffcff : a === 255 ? s : mix(this.data[d + i], s, a / 255);
      }
    }
  }
  stamp(x, y, map, colors, mirror = false, size = 1) {
    let top = y;
    for (const row of map) {
      for (let i = 0; i < row.length; i++) {
        const s = colors[row[i]];
        if (s) this.r(x + (mirror ? row.length - 1 - i : i) * size, top, size, size, s);
      }
      top += size;
    }
  }
}
