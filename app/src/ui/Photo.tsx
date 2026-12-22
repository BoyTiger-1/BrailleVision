import { useEffect, useRef, useState } from 'preact/hooks';
import type { SavedPage } from '../store';
import type { Word } from '../engine/reader';
import { UNSURE } from '../engine/reader';
import { corners, point, viewTransform } from './view';

const path = (x: CanvasRenderingContext2D, pts: [number, number][]) => { x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p))); x.closePath(); };
export function useBitmap(b: Blob) { const [im, set] = useState<ImageBitmap | null>(null); useEffect(() => { let live = true; createImageBitmap(b).then((x) => { if (live) set(x); }); return () => { live = false; }; }, [b]); return im; }

/** The photo, turned the way it was read, with the word being looked at and the doubtful cells marked in yellow. */
export function Photo({ page, words, active, onPick }: { page: SavedPage; words: Word[]; active: number | null; onPick: (i: number) => void }) {
  const cv = useRef<HTMLCanvasElement>(null), im = useBitmap(page.photo), { m, W, H } = viewTransform(page.read.view, page.w, page.h);
  useEffect(() => {
    const c = cv.current; if (!c || !im) return;
    const draw = () => {
      const w = c.clientWidth, d = Math.min(2, devicePixelRatio || 1), k = w * d / W; c.width = Math.round(w * d); c.height = Math.round(H * k);
      const x = c.getContext('2d')!; x.setTransform(k * m[0], k * m[1], k * m[2], k * m[3], k * m[4], k * m[5]); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0);
      const lines = page.read.lines; x.globalCompositeOperation = 'multiply'; x.fillStyle = '#ffd60a';
      for (const l of lines) for (const q of l.cells) if (q.conf < UNSURE) { path(x, corners(q)); x.fill(); }
      const a = active !== null ? words[active] : null;
      if (a) { for (const [l, i] of a.cells) { const q = lines[l]?.cells[i]; if (q) { path(x, corners(q, 1.3, 1.85)); x.fill(); } } }
      x.globalCompositeOperation = 'source-over';
      if (a) { x.strokeStyle = '#000'; x.lineWidth = 2 * d / k; const all = a.cells.map(([l, i]) => lines[l]?.cells[i]).filter(Boolean); const rows = new Map<number, typeof all>(); a.cells.forEach(([l], i) => rows.set(l, [...(rows.get(l) ?? []), all[i]])); for (const r of rows.values()) if (r[0]) { const f = corners(r[0], 1.4, 2), e = corners(r[r.length - 1], 1.4, 2); path(x, [f[0], e[1], e[2], f[3]]); x.stroke(); } }
    };
    draw(); const ro = new ResizeObserver(draw); ro.observe(c); return () => ro.disconnect();
  }, [im, page, active, words]);
  const pick = (e: MouseEvent) => {
    const r = cv.current!.getBoundingClientRect(), X = (e.clientX - r.left) * W / r.width, Y = (e.clientY - r.top) * H / r.height; let best = -1, bd = Infinity;
    words.forEach((w, i) => { for (const [l, k] of w.cells) { const c = page.read.lines[l]?.cells[k]; if (!c) continue; const [px, py] = point(m, c.x, c.y), d = Math.hypot(px - X, py - Y), size = Math.hypot(...c.u) * 3; if (d < size && d < bd) { bd = d; best = i; } } });
    if (best >= 0) onPick(best);
  };
  return <canvas ref={cv} class="photo" style={{ aspectRatio: `${W}/${H}` }} role="img" aria-label="The photo, with doubtful cells marked in yellow" onClick={pick} />;
}
