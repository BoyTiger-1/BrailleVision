import { useEffect, useRef, useState } from 'preact/hooks';
import type { SavedPage } from '../store';
import type { Word } from '../engine/reader';
import { UNSURE } from '../engine/reader';
import { corners, point, viewTransform } from './view';

const path = (x: CanvasRenderingContext2D, pts: [number, number][]) => { x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p))); x.closePath(); };
export function useBitmap(b: Blob) { const [im, set] = useState<ImageBitmap | null>(null); useEffect(() => { let live = true; createImageBitmap(b).then((x) => { if (live) set(x); }); return () => { live = false; }; }, [b]); return im; }

/** The photo, turned the way it was read, with the word being looked at and the doubtful cells marked in yellow. */
const FACE = "'Atkinson Hyperlegible Next Variable', sans-serif";
/** The English for each word, set in the gap under its cells. `far` words are shown, so they can come in one by one. */
function write(x: CanvasRenderingContext2D, page: SavedPage, words: (Word & { check?: boolean })[], m: number[], k: number, far: number, active: number | null, only?: Set<number>) {
  const lines = page.read.lines; x.setTransform(1, 0, 0, 1, 0, 0); x.textBaseline = 'middle';
  for (let i = 0; i < Math.min(far, words.length); i++) {
    const w = words[i], at = w.cells[0]; if (!at || (only && !only.has(i))) continue; const row = lines[at[0]]?.cells, a = row?.[at[1]]; if (!row || !a) continue;
    const P = (px: number, py: number) => point(m, px, py).map((v) => v * k) as [number, number], len = (v: [number, number]) => Math.hypot(...v) * k, u = len(a.u), v = len(a.v);
    // room up to the next word on the row, or a little past the end of this one
    const last = w.cells.filter(([l]) => l === at[0]).pop()![1], next = row[last + 1], edge = next ?? row[last], sign = page.read.view.mirror ? -1 : 1;
    const [ox, oy] = P(a.x - a.u[0] * 0.75 * sign + a.v[0] * 1.55, a.y - a.u[1] * 0.75 * sign + a.v[1] * 1.55), [ex, ey] = P(edge.x, edge.y), [sx, sy] = P(a.x, a.y);
    const room = Math.max(u * 1.6, Math.hypot(ex - sx, ey - sy) + (next ? -u * 0.35 : u * 6)), dir = Math.atan2(ey - sy, ex - sx) || 0;
    let size = v * 1.5; x.font = `600 ${size}px ${FACE}`; const wide = x.measureText(w.text).width + size * 0.4; if (wide > room) { size *= Math.max(0.45, room / wide); x.font = `600 ${size}px ${FACE}`; }
    const tw = x.measureText(w.text).width, hot = i === active || w.check;
    x.save(); x.translate(ox, oy); x.rotate(edge === a ? Math.atan2(a.u[1] * m[3] + a.u[0] * m[1], Math.abs(a.u[0] * m[0] + a.u[1] * m[2])) : dir); x.fillStyle = hot ? '#ffd60a' : '#070707'; x.fillRect(0, 0, tw + size * 0.4, size * 1.12); x.fillStyle = hot ? '#070707' : '#fff'; x.fillText(w.text, size * 0.2, size * 0.6); x.restore();
  }
}
export function Photo({ page, words, active, labels, only, dimmed, onPick }: { page: SavedPage; words: (Word & { check?: boolean })[]; active: number | null; labels: boolean; /** label just these words */ only?: Set<number>; /** darken every word that has no label */ dimmed?: boolean; onPick: (i: number) => void }) {
  const cv = useRef<HTMLCanvasElement>(null), im = useBitmap(page.photo), { m, W, H } = viewTransform(page.read.view, page.w, page.h);
  const come = useRef<{ at: number; page: unknown }>({ at: 0, page: null });
  useEffect(() => {
    const c = cv.current; if (!c || !im) return; let raf = 0;
    if (labels && words.length && come.current.page !== page.read.view) come.current = { at: performance.now(), page: page.read.view };
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const draw = () => {
      raf = 0;
      const w = c.clientWidth, d = Math.min(2, devicePixelRatio || 1), k = w * d / W; c.width = Math.round(w * d); c.height = Math.round(H * k);
      const x = c.getContext('2d')!; x.setTransform(k * m[0], k * m[1], k * m[2], k * m[3], k * m[4], k * m[5]); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0);
      const lines = page.read.lines; x.globalCompositeOperation = 'multiply';
      if (dimmed) { x.fillStyle = '#8f8f8f'; x.fillRect(0, 0, page.w, page.h); x.globalCompositeOperation = 'source-over'; words.forEach((w, i) => { if (!only?.has(i)) return; const cs = w.cells.map(([l, c]) => lines[l]?.cells[c]).filter(Boolean); x.save(); x.beginPath(); for (const q of cs) corners(q, 1.35, 1.9).forEach((p, j) => (j ? x.lineTo(...p) : x.moveTo(...p))); x.clip(); x.drawImage(im, 0, 0); x.restore(); }); x.globalCompositeOperation = 'multiply'; }
      x.fillStyle = '#ffd60a';
      if (!dimmed) for (const l of lines) for (const q of l.cells) if (q.conf < UNSURE) { path(x, corners(q)); x.fill(); }
      const a = active !== null ? words[active] : null;
      if (a) { for (const [l, i] of a.cells) { const q = lines[l]?.cells[i]; if (q) { path(x, corners(q, 1.3, 1.85)); x.fill(); } } }
      x.globalCompositeOperation = 'source-over';
      if (a) { x.strokeStyle = '#000'; x.lineWidth = 2 * d / k; const all = a.cells.map(([l, i]) => lines[l]?.cells[i]).filter(Boolean); const rows = new Map<number, typeof all>(); a.cells.forEach(([l], i) => rows.set(l, [...(rows.get(l) ?? []), all[i]])); for (const r of rows.values()) if (r[0]) { const f = corners(r[0], 1.4, 2), e = corners(r[r.length - 1], 1.4, 2); path(x, [f[0], e[1], e[2], f[3]]); x.stroke(); } }
      if (labels) { const far = still ? Infinity : (performance.now() - come.current.at) / 1100 * words.length; write(x, page, words, m, k, far, active, only); if (far < words.length) raf = requestAnimationFrame(draw); }
    };
    draw(); const ro = new ResizeObserver(draw); ro.observe(c); return () => { ro.disconnect(); cancelAnimationFrame(raf); };
  }, [im, page, active, words, labels, only, dimmed]);
  const pick = (e: MouseEvent) => {
    const r = cv.current!.getBoundingClientRect(), X = (e.clientX - r.left) * W / r.width, Y = (e.clientY - r.top) * H / r.height; let best = -1, bd = Infinity;
    words.forEach((w, i) => { for (const [l, k] of w.cells) { const c = page.read.lines[l]?.cells[k]; if (!c) continue; const [px, py] = point(m, c.x, c.y), d = Math.hypot(px - X, py - Y), size = Math.hypot(...c.u) * 3; if (d < size && d < bd) { bd = d; best = i; } } });
    if (best >= 0) onPick(best);
  };
  return <canvas ref={cv} class="photo" style={{ aspectRatio: `${W}/${H}` }} role="img" aria-label="The photo, with doubtful cells marked in yellow" onClick={pick} />;
}
