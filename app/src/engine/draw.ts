import type { Gray } from './types';

/** A deterministic random number generator, so generated pages are the same every time. */
export function rng(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export interface PageStyle { pitch?: number; ink?: boolean; light?: number; seed?: number; margin?: number; back?: string[]; noise?: number; strength?: number }

/** Draw lines of Unicode braille as a photo-like page: raised dots lit from `light` (radians, y down), or ink. Used by tests. */
export function drawPage(lines: string[], o: PageStyle = {}): Gray {
  const P = o.pitch ?? 13, cw = P * 2.5, lh = P * 4.1, m = o.margin ?? P * 4, r = P * 0.28, rand = rng(o.seed ?? 1);
  const cols = Math.max(...[...lines, ...(o.back ?? [])].map((l) => [...l].length)), n = Math.max(lines.length, o.back?.length ?? 0);
  const w = Math.ceil(cols * cw + 2 * m), h = Math.ceil(n * lh + 2 * m), H = new Float32Array(w * h);
  const stamp = (ls: string[], sign: number, mirror: boolean, dy: number) => ls.forEach((l, y) => [...l].forEach((ch, x) => {
    const d = ch.codePointAt(0)! - 0x2800;
    for (let k = 0; k < 6; k++) if (d >> k & 1) {
      let cx = m + x * cw + P * (k > 2 ? 1 : 0) + P / 2; const cy = m + y * lh + P * (k % 3) + P / 2 + dy;
      if (mirror) cx = w - cx;
      for (let yy = Math.floor(cy - 3 * r); yy <= cy + 3 * r; yy++) for (let xx = Math.floor(cx - 3 * r); xx <= cx + 3 * r; xx++) {
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const q = Math.hypot(xx - cx, yy - cy) / r; H[yy * w + xx] += sign * (o.ink ? (q < 1 ? 1 : q < 1.25 ? (1.25 - q) * 4 : 0) : Math.exp(-q * q * 0.9));
      }
    }
  }));
  stamp(lines, 1, false, 0);
  if (o.back) stamp(o.back, -0.8, true, P * 0.9);
  const a = o.light ?? -2.2, ax = Math.cos(a), ay = Math.sin(a), k = (o.strength ?? 260) * r / 3, data = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    const v = o.ink ? 235 - 200 * Math.min(1, H[i]) : 205 - ((H[i + (x < w - 1 ? 1 : 0)] - H[i - (x ? 1 : 0)]) * ax + (H[i + (y < h - 1 ? w : 0)] - H[i - (y ? w : 0)]) * ay) / 2 * k;
    data[i] = Math.max(0, Math.min(255, v + (rand() - 0.5) * (o.noise ?? 6)));
  }
  return { data, w, h };
}

/** Break braille into lines of at most `width` cells at the spaces. */
export function wrapBraille(s: string, width: number): string[] {
  const out: string[] = []; let cur = '';
  for (let w of s.split('\u2800')) {
    while ([...w].length > width) { if (cur) { out.push(cur); cur = ''; } out.push(w.slice(0, width)); w = w.slice(width); }
    if (!cur) cur = w; else if (cur.length + 1 + w.length <= width) cur += '\u2800' + w; else { out.push(cur); cur = w; }
  }
  if (cur) out.push(cur);
  return out;
}
