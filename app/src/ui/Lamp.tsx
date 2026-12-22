import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { engine } from '../engine/client';
import note from './note.json';
import { Paper, type Label } from './Paper';
import { place, type NoteWord } from './sheet';

/** Why light matters, tried by hand: move the lamp and the real reader reports what it can still see. */
export function Lamp() {
  const n = innerWidth < 760 ? 9 : 12, text = useMemo(() => place(note.front as NoteWord[], n), [n]), rows = useMemo(() => { const r = Array.from({ length: text.rows }, () => Array(n).fill('\u2800')); (note.front as NoteWord[]).forEach((w, i) => [...w[1]].forEach((c, k) => { r[text.words[i].row][text.words[i].col + k] = c; })); return r.map((x) => x.join('')); }, [text]);
  const total = rows.join('').replace(/\u2800/g, '').length, [side, setSide] = useState(0.95), [pos, setPos] = useState({ x: 0.02, y: 0.06 }), [seen, setSeen] = useState<{ cells: number; sure: number } | null>(null), cv = useRef<HTMLCanvasElement | null>(null), busy = useRef(false), box = useRef<HTMLDivElement>(null), none: Label[] = [];
  const lamp = useMemo(() => ({ ...pos, high: 1 - side }), [pos.x, pos.y, side]);
  useEffect(() => {
    let live = true; const t = setTimeout(async () => {
      const c = cv.current; if (!c?.width || busy.current) return; busy.current = true;
      try { const s = Math.min(1, 800 / Math.max(c.width, c.height)), k = document.createElement('canvas'); k.width = Math.round(c.width * s); k.height = Math.round(c.height * s); await new Promise((r) => requestAnimationFrame(r)); if (!snap.current) return; k.getContext('2d')!.drawImage(snap.current, 0, 0, k.width, k.height); const d = k.getContext('2d')!.getImageData(0, 0, k.width, k.height), g = await engine.glance({ data: d.data.buffer as ArrayBuffer, w: k.width, h: k.height }); if (live) setSeen({ cells: Math.min(g.cells, total), sure: g.sure }); } catch { /* the reader is still loading */ } finally { busy.current = false; }
    }, seen ? 120 : 500); return () => { live = false; clearTimeout(t); };
  }, [lamp]);
  // WebGL clears its picture after each frame, so keep a copy to show the reader.
  const snap = useRef<HTMLCanvasElement | null>(null), keep = (c: HTMLCanvasElement) => { cv.current = c; const k = (snap.current ??= document.createElement('canvas')); if (k.width !== c.width || k.height !== c.height) { k.width = c.width; k.height = c.height; } k.getContext('2d')!.drawImage(c, 0, 0); };
  const drag = (e: PointerEvent) => { if (e.pointerType === 'mouse' && !e.buttons && e.type === 'pointermove') return; const r = box.current!.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; if (y > 1) return; setPos({ x, y }); setSide(Math.max(0, Math.min(1, Math.hypot(x - 0.5, y - 0.42) * 1.9))); };
  const good = seen && seen.cells >= total * 0.95;
  return <section class="lamp" aria-labelledby="lamp-h"><div class="lampsheet" ref={box} onPointerDown={drag} onPointerMove={drag}><Paper rows={rows} labels={none} max={34} top={34} lamp={lamp} onDraw={keep} say="A sheet of braille with a lamp you can move" /><i class="bulb" style={{ left: `${Math.max(3, Math.min(97, pos.x * 100))}%`, top: `${Math.max(4, Math.min(94, pos.y * 100))}%` }} aria-hidden="true" /></div>
    <div class="lampbar"><h2 id="lamp-h">{seen ? <><b>{seen.cells}</b> of {total} cells seen</> : 'Drag the lamp'}</h2><p>{!seen ? 'The reader is waking up.' : good ? 'Light from one side. Every dot has a shadow, so this photo would read well.' : side > 0.6 ? 'Low light from the side shows most dots. Keep the lamp off the page, so no corner is left dark.' : 'Light from straight above, like a flash, takes the shadows away and the reader loses the dots.'}</p>
      <label><span>Straight above</span><input type="range" min={0} max={100} value={Math.round(side * 100)} aria-label="Lamp position, from straight above to low at the side" onInput={(e) => { const v = Number(e.currentTarget.value) / 100; setSide(v); setPos({ x: 0.5 - v * 0.52, y: 0.42 - v * 0.38 }); }} /><span>From the side</span></label></div></section>;
}
