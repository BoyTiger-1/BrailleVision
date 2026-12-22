import type { Gray } from './types';

export function toGray(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number): Gray {
  const data = new Float32Array(w * h);
  for (let i = 0, j = 0; i < data.length; i++, j += 4) data[i] = 0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2];
  return { data, w, h };
}

/** Weights that map an axis of n samples to m samples: area average when shrinking, bilinear when growing. */
function axis(n: number, m: number) {
  const s = n / m;
  const out: { i: number; k: Float32Array }[] = [];
  for (let j = 0; j < m; j++) {
    if (s > 1) {
      const a = j * s, b = Math.min(n, a + s), i = Math.floor(a), e = Math.min(n, Math.ceil(b - 1e-6));
      const k = new Float32Array(e - i);
      for (let t = i; t < e; t++) k[t - i] = (Math.min(t + 1, b) - Math.max(t, a)) / (b - a);
      out.push({ i, k });
    } else {
      const c = Math.max(0, Math.min(n - 1, (j + 0.5) * s - 0.5)), i = Math.min(Math.floor(c), Math.max(0, n - 2)), f = c - i;
      out.push({ i, k: n > 1 ? Float32Array.of(1 - f, f) : Float32Array.of(1) });
    }
  }
  return out;
}

export function resize(g: Gray, w: number, h: number): Gray {
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  if (w === g.w && h === g.h) return g;
  const ax = axis(g.w, w), ay = axis(g.h, h);
  const tmp = new Float32Array(w * g.h), out = new Float32Array(w * h);
  for (let y = 0; y < g.h; y++) {
    const row = y * g.w;
    for (let x = 0; x < w; x++) {
      const { i, k } = ax[x]; let s = 0;
      for (let t = 0; t < k.length; t++) s += k[t] * g.data[row + i + t];
      tmp[y * w + x] = s;
    }
  }
  for (let y = 0; y < h; y++) {
    const { i, k } = ay[y];
    for (let t = 0; t < k.length; t++) {
      const f = k[t], src = (i + t) * w, dst = y * w;
      for (let x = 0; x < w; x++) out[dst + x] += f * tmp[src + x];
    }
  }
  return { data: out, w, h };
}

export function crop(g: Gray, x0: number, y0: number, w: number, h: number): Gray {
  x0 = Math.max(0, Math.min(g.w - 1, Math.round(x0))); y0 = Math.max(0, Math.min(g.h - 1, Math.round(y0)));
  w = Math.min(g.w - x0, Math.round(w)); h = Math.min(g.h - y0, Math.round(h));
  const data = new Float32Array(w * h);
  for (let y = 0; y < h; y++) data.set(g.data.subarray((y0 + y) * g.w + x0, (y0 + y) * g.w + x0 + w), y * w);
  return { data, w, h };
}

/** Rotate clockwise by quarter turns, then mirror left to right. */
export function orient(g: Gray, turns: number, mirror: boolean): Gray {
  if (!turns && !mirror) return g;
  const W = turns % 2 ? g.h : g.w, H = turns % 2 ? g.w : g.h, data = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const X = mirror ? W - 1 - x : x;
    const [sx, sy] = turns === 0 ? [X, y] : turns === 1 ? [y, g.h - 1 - X] : turns === 2 ? [g.w - 1 - X, g.h - 1 - y] : [g.w - 1 - y, X];
    data[y * W + x] = g.data[sy * g.w + sx];
  }
  return { data, w: W, h: H };
}

/** Undo `orient` for a point (or, with vec, a direction). w and h are the size of the unturned picture. */
export function unorient(x: number, y: number, turns: number, mirror: boolean, w: number, h: number, vec = false): [number, number] {
  const W = vec ? 0 : turns % 2 ? h : w, w0 = vec ? 0 : w, h0 = vec ? 0 : h;
  const X = mirror ? W - x : x;
  return turns === 0 ? [X, y] : turns === 1 ? [y, h0 - X] : turns === 2 ? [w0 - X, h0 - y] : [w0 - y, X];
}

function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const n = 2 * r + 1, tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const o = y * w; let s = 0;
    for (let k = -r; k <= r; k++) s += src[o + Math.max(0, Math.min(w - 1, k))];
    for (let x = 0; x < w; x++) {
      tmp[o + x] = s / n;
      s += src[o + Math.min(w - 1, x + r + 1)] - src[o + Math.max(0, x - r)];
    }
  }
  const s = new Float64Array(w);
  for (let k = -r; k <= r; k++) { const o = Math.max(0, Math.min(h - 1, k)) * w; for (let x = 0; x < w; x++) s[x] += tmp[o + x]; }
  for (let y = 0; y < h; y++) {
    const o = y * w, a = Math.min(h - 1, y + r + 1) * w, b = Math.max(0, y - r) * w;
    for (let x = 0; x < w; x++) { out[o + x] = s[x] / n; s[x] += tmp[a + x] - tmp[b + x]; }
  }
  return out;
}

/** (I - local mean) / local std, so shadows and paper colour drop out. Must match local_norm() in research/train_cellnet.py. */
export function localNorm(g: Gray, r = 25, c = 2): Float32Array {
  const m = boxBlur(g.data, g.w, g.h, r);
  const sq = new Float32Array(g.data.length);
  for (let i = 0; i < sq.length; i++) sq[i] = g.data[i] * g.data[i];
  const m2 = boxBlur(sq, g.w, g.h, r);
  for (let i = 0; i < sq.length; i++) {
    const v = (g.data[i] - m[i]) / Math.sqrt(Math.max(0, m2[i] - m[i] * m[i]) + c * c);
    sq[i] = v < -4 ? -4 : v > 4 ? 4 : v;
  }
  return sq;
}
