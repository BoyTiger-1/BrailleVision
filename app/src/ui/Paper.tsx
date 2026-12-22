import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Word } from '../engine/reader';
import type { Line } from '../engine/types';
import { CELL_W, PAD, place, ROW_H, Sheet, TOP, type Placed, type Pose } from './sheet';

const mix = (a: number, b: number, t: number) => a + (b - a) * t, ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
export interface Label extends Placed { hot?: boolean; dim?: boolean }

/** Lines as the page lays them out, and where each word starts, for drawing a reading on the sheet. */
export function onSheet(lines: Line[], words: (Word & { check?: boolean })[], wrap = 0): { rows: string[]; labels: Label[] } {
  const cols = lines.map((l) => { let x = 0; return l.cells.map((c, i) => { x += (i ? 1 : 0) + (i ? Math.min(c.gap, 12) : Math.min(c.gap, 4)); return x; }); });
  const rows = lines.map((l, i) => { const r: string[] = []; l.cells.forEach((c, k) => { while (r.length < cols[i][k]) r.push('\u2800'); r.push(String.fromCharCode(0x2800 + c.dots)); }); return r.join(''); });
  const labels = words.map((w) => { const [l, c] = w.cells[0] ?? [0, 0], n = w.cells.filter((x) => x[0] === l).length; return { text: w.text, row: l, col: cols[l]?.[c] ?? 0, len: n, hot: w.check }; });
  if (!wrap) return { rows, labels };
  const outR: string[] = [], outL: Label[] = []; let r = 0, c = 0; // re-flow for a narrower sheet
  words.forEach((w, i) => { const cells = w.cells.map(([l, k]) => String.fromCharCode(0x2800 + lines[l].cells[k].dots)).join(''); if (c && c + cells.length > wrap) { r++; c = 0; } outR[r] = (outR[r] ?? '').padEnd(c, '\u2800') + cells; outL.push({ ...labels[i], row: r, col: c, len: cells.length }); c += cells.length + 1; });
  return { rows: outR.map((x) => x ?? ''), labels: outL };
}

/** How tall a stage must be for these rows to fill a given width. */
export const tallEnough = (rows: string[], width: number, max = 40) => Math.min(max, (width - 28) / (Math.max(1, ...rows.map((r) => r.length)) * CELL_W)) * ROW_H * rows.length + 44;

interface Props {
  rows: string[]; labels?: Label[]; /** what a screen reader says instead */ say: string;
  /** Show the sheet from behind, with the writing mirrored. */ flip?: boolean;
  /** Largest size of a dot gap in pixels. */ max?: number; top?: number; className?: string; /** rows to leave room for */ room?: number;
  /** Move the lamp to this cell. */ glow?: [row: number, col: number] | null;
  /** The visitor holds the lamp: x and y from 0 to 1, and how high it is. */ lamp?: { x: number; y: number; high: number };
  onDraw?: (c: HTMLCanvasElement) => void; /** fixed height in pixels */ tall?: number; children?: ComponentChildren;
}
/** Embossed paper under a lamp: the material of the whole app. The dots are drawn from real braille cells. */
export function Paper({ rows, labels = [], say, flip = false, max = 40, top = 34, className = '', room = 0, glow, lamp, onDraw, tall, children }: Props) {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), tags = useRef<HTMLDivElement>(null), [flat, setFlat] = useState(false), live = useRef({ rows, labels, flip, max, top, glow, lamp, room, onDraw }), again = useRef<(text?: boolean) => void>(() => {});
  live.current = { rows, labels, flip, max, top, glow, lamp, room, onDraw };
  useEffect(() => {
    const c = cv.current!, still = matchMedia('(prefers-reduced-motion: reduce)').matches; let sheet: Sheet; try { sheet = new Sheet(c); } catch { setFlat(true); return; }
    let W = 0, H = 0, pitch = 20, raf = 0, seen = true, turn = live.current.flip ? 1 : 0, t0 = 0, from = turn; const at = { x: 0, y: 0 }, to = { x: 0, y: 0 }; let held = false, first = true;
    const fit = () => {
      const p = live.current, r = c.getBoundingClientRect(); if (!r.width || !r.height) return; if (r.width !== W || r.height !== H) { W = r.width; H = r.height; sheet.resize(W, H); }
      const n = Math.max(1, ...p.rows.map((x) => x.length)), lines = Math.max(p.rows.length, p.room), side = W < 600 ? 14 : 28;
      pitch = Math.max(5, Math.min(p.max, (W - side * 2) / (n * CELL_W), (H - p.top - 6) / (lines * ROW_H)));
      const cols = Math.max(n, Math.ceil(W / (pitch * CELL_W)) + 1), rs = Math.max(p.rows.length, Math.ceil(H / (pitch * ROW_H)) + 1), cells = new Uint8Array(cols * rs);
      p.rows.forEach((x, y) => [...x].forEach((ch, k) => { cells[y * cols + k] = Math.max(0, ch.charCodeAt(0) - 0x2800); }));
      const none = place([], cols, rs); sheet.setText({ ...none, cells }, none); if (first) { at.x = -W * 0.25; at.y = -H * 0.1; to.x = W * 0.2; to.y = H * 0.02; first = false; } ask();
    };
    const pose = (k: number): Pose => {
      const [w, h] = sheet.size, side = Math.min(W < 600 ? 14 : 28, (PAD - 0.25) * pitch), f = ease(k), l = side - (PAD - 0.25) * pitch + w * pitch / 2, r = W - side + (PAD - 0.25) * pitch - w * pitch / 2;
      return { scale: pitch * (1 - 0.14 * Math.sin(Math.PI * f)), x: mix(l, r, f), y: Math.min(live.current.top, TOP * pitch) - TOP * pitch + h * pitch / 2, tiltX: 0, tiltY: Math.PI * f, spin: 0 };
    };
    const ask = () => { if (!raf && seen) raf = requestAnimationFrame(frame); };
    const frame = (now: number) => {
      raf = 0; if (!W) return; const p = live.current, goal = p.flip ? 1 : 0; if (turn !== goal) { if (!t0) { t0 = now; from = turn; } const k = still ? 1 : Math.min(1, (now - t0) / 900); turn = mix(from, goal, k); if (k >= 1) { turn = goal; t0 = 0; } }
      const ps = pose(turn), m = sheet.matrix(ps); let high = 7;
      if (p.lamp) { to.x = p.lamp.x * W; to.y = p.lamp.y * H; high = mix(3.5, 46, p.lamp.high); }
      else if (p.glow && !held) { const [x, y] = sheet.toScreen(m, PAD + p.glow[1] * CELL_W - 4, TOP + p.glow[0] * ROW_H - 3); to.x = x; to.y = y; }
      const f = still || p.lamp ? 1 : 0.14; at.x += (to.x - at.x) * f; at.y += (to.y - at.y) * f;
      sheet.draw(ps, { light: sheet.toPage(m, at.x, at.y), height: high, marks: 0, back: turn > 0.5 ? 1.7 : 0, gloom: p.lamp ? 0.7 * (1 - p.lamp.high) : 0.5 }); p.onDraw?.(c);
      const tg = tags.current; if (tg) { tg.style.opacity = turn > 0.02 ? '0' : '1'; [...tg.children].forEach((el, i) => { const w = p.labels[i]; if (!w) return; const [x, y] = sheet.toScreen(m, PAD + w.col * CELL_W, TOP + w.row * ROW_H + 2.95); (el as HTMLElement).style.transform = `translate(${x}px,${y}px)`; (el as HTMLElement).style.fontSize = Math.max(9, Math.min(22, pitch * 0.92)) + 'px'; }); }
      if (turn !== goal || Math.abs(to.x - at.x) + Math.abs(to.y - at.y) > 0.5) ask();
    };
    again.current = (text) => (text ? fit() : ask());
    const move = (e: PointerEvent) => { if (live.current.lamp || e.pointerType === 'touch') return; const r = c.getBoundingClientRect(); held = true; to.x = e.clientX - r.left; to.y = e.clientY - r.top; ask(); }, leave = () => { held = false; ask(); };
    const ro = new ResizeObserver(fit); ro.observe(c); const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; ask(); }); io.observe(c); const b = box.current!; b.addEventListener('pointermove', move); b.addEventListener('pointerleave', leave);
    return () => { ro.disconnect(); io.disconnect(); cancelAnimationFrame(raf); b.removeEventListener('pointermove', move); b.removeEventListener('pointerleave', leave); sheet.free(); };
  }, []);
  const key = rows.join('\n'); useEffect(() => { again.current(true); }, [key, max, top, room]); useEffect(() => { again.current(); }, [flip, glow?.[0], glow?.[1], lamp, labels]);
  return <div class={`paper-stage ${className}`} ref={box} style={tall ? { height: `${tall}px` } : undefined}><p class="sr">{say}</p>{flat ? <p class="flatbraille" aria-hidden="true">{rows.join('\n')}</p> : <canvas ref={cv} aria-hidden="true" />}<div class="tags" ref={tags} aria-hidden="true">{labels.map((w) => <span class={`${w.hot ? 'hot' : ''}${w.dim ? ' dim' : ''}`}>{w.text}</span>)}</div>{children}</div>;
}
