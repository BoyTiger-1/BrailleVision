import { useEffect, useRef, useState } from 'preact/hooks';
import { engine } from '../engine/client';
import type { Code } from '../engine/language';
import { UNSURE, type Suggestion, type Word } from '../engine/reader';
import type { Line } from '../engine/types';
import { apply, insertAfter, removeCell, setDots, setSpaceBefore, speakDots } from '../engine/edit';
import type { SavedPage } from '../store';
import { CellGlyph, say } from './kit';
import { useBitmap } from './Photo';
import { dotAt, point, viewTransform } from './view';

interface Props { page: SavedPage; code: Code; words: Word[]; at: number; checks: number[]; onMove: (i: number) => void; onClose: () => void; onEdit: (l: Line[], m?: string) => void; onAccept: (w: Word) => void; next: () => void }

/** Compare one word with the photo and fix its dots. */
export function Inspector({ page, code, words, at, checks, onMove, onClose, onEdit, onAccept, next }: Props) {
  const word = words[at], lines = page.read.lines, cells = word.cells.map(([l, c]) => lines[l]?.cells[c]).filter(Boolean);
  const [ci, setCi] = useState(0), [ideas, setIdeas] = useState<Suggestion[]>([]), box = useRef<HTMLDivElement>(null), head = useRef<HTMLHeadingElement>(null);
  const cur = Math.min(ci, cells.length - 1), cell = cells[cur], place = word.cells[cur];
  useEffect(() => { const d = cells.findIndex((c) => c.conf < UNSURE); setCi(d < 0 ? 0 : d); head.current?.focus(); }, [at]);
  useEffect(() => { let live = true; setIdeas([]); engine.suggest(word, lines, code).then((s) => { if (live) setIdeas(s); }).catch(() => {}); return () => { live = false; }; }, [word, code]);
  const toggle = (k: number) => { const d = cell.dots ^ (1 << k); if (!d) { say('A cell needs at least one dot. Use Remove cell instead.'); return; } onEdit(setDots(lines, place, d), `Dot ${k + 1} ${d >> k & 1 ? 'raised' : 'flat'}`); };
  const keys = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).tagName === 'INPUT') return;
    if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    else if (/^[1-6]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); toggle(Number(e.key) - 1); }
    else if (e.key === 'ArrowRight' && cur < cells.length - 1) { e.preventDefault(); setCi(cur + 1); say(`Cell ${cur + 2}, ${speakDots(cells[cur + 1].dots)}`); }
    else if (e.key === 'ArrowLeft' && cur > 0) { e.preventDefault(); setCi(cur - 1); say(`Cell ${cur}, ${speakDots(cells[cur - 1].dots)}`); }
  };
  if (!cell) return null;
  // For a word that was read with confidence, alternatives are noise unless one is a close call.
  const shown = checks.includes(at) ? ideas : ideas.filter((s) => s.p > 0.05);
  return <div class="inspector" ref={box} role="dialog" aria-modal="false" aria-labelledby="insp-h" onKeyDown={keys}>
    <div class="insp-head"><h2 id="insp-h" ref={head} tabIndex={-1}><span class="sr">Word {at + 1} of {words.length}: </span>{word.text}</h2><button class="btn" onClick={onClose}>Close</button></div>
    <Closeup cells={cells} page={page} cur={cur} />
    <div class="strip" role="group" aria-label="Cells in this word">{cells.map((c, i) => <button class={c.conf < UNSURE ? 'doubt' : ''} aria-pressed={i === cur} onClick={() => setCi(i)} aria-label={`Cell ${i + 1}, ${speakDots(c.dots)}${c.conf < UNSURE ? ', doubtful' : ''}`}><CellGlyph dots={c.dots} /></button>)}</div>
    <div class="fix">
      <div class="dots" role="group" aria-label={`Dots of cell ${cur + 1}. Keys 1 to 6 also work.`}>{[0, 3, 1, 4, 2, 5].map((k) => <button aria-pressed={!!(cell.dots >> k & 1)} aria-label={`Dot ${k + 1}`} onClick={() => toggle(k)}><span aria-hidden="true">{k + 1}</span></button>)}</div>
      <div class="ideas">
        {shown.length > 0 && <div role="group" aria-label="It could also be"><p class="dim">It could also be</p>{shown.map((s) => <button class="btn" onClick={() => onEdit(apply(lines, word, s), `Changed to ${s.text}`)}>{s.text}</button>)}</div>}
        <button class="btn go" onClick={() => onAccept(word)}>{checks.includes(at) ? 'This is right' : 'Done'}</button>
        <div class="small"><button class="link" onClick={() => { onEdit(insertAfter(lines, place), 'Cell added'); setCi(cur + 1); }}>Add a cell after</button><button class="link" onClick={() => onEdit(removeCell(lines, place), 'Cell removed')}>Remove cell</button>
          <button class="link" onClick={() => onEdit(setSpaceBefore(lines, place, !cell.gap), cell.gap ? 'Joined' : 'Space added')}>{cell.gap ? 'Join to the word before' : 'Add a space before'}</button></div>
      </div>
    </div>
    <div class="insp-nav"><button class="link" disabled={at === 0} onClick={() => onMove(at - 1)}>Previous word</button><button class="link" disabled={at === words.length - 1} onClick={() => onMove(at + 1)}>Next word</button>{checks.some((i) => i !== at) && <button class="link" onClick={next}>Next to check ({checks.filter((i) => i !== at).length})</button>}</div>
  </div>;
}

/** The word cut out of the photo, enlarged, with a ring on each dot the reader believes is raised. */
export function Closeup({ cells, page, cur, plain = false }: { cells: Line['cells']; page: SavedPage; cur: number; plain?: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null), im = useBitmap(page.photo), [rings, setRings] = useState(true);
  useEffect(() => {
    const c = cv.current; if (!c || !im || !cells[cur]) return; const { m, W, H } = viewTransform(page.read.view, page.w, page.h);
    const near = cells.filter((q) => Math.abs(point(m, q.x, q.y)[1] - point(m, cells[cur].x, cells[cur].y)[1]) < Math.hypot(...q.v) * 2.5);
    const pitch = Math.hypot(...cells[cur].u), pts = near.map((q) => point(m, q.x, q.y)), d = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
    const x0 = Math.min(...pts.map((p) => p[0])) - pitch * 2.2, x1 = Math.max(...pts.map((p) => p[0])) + pitch * 2.2, y = point(m, cells[cur].x, cells[cur].y)[1];
    const k = Math.min(w / (x1 - x0), h / (pitch * 5)), cx = (x0 + x1) / 2; c.width = w * d; c.height = h * d; const x = c.getContext('2d')!; x.fillStyle = '#070707'; x.fillRect(0, 0, c.width, c.height);
    x.setTransform(d * k, 0, 0, d * k, d * (w / 2 - cx * k), d * (h / 2 - y * k)); x.save(); x.beginPath(); x.rect(0, 0, W, H); x.clip(); x.transform(...m); x.imageSmoothingQuality = 'high'; x.filter = 'contrast(1.25)'; x.drawImage(im, 0, 0); x.restore(); x.filter = 'none';
    near.forEach((q) => { if (!rings) return; const on = q === cells[cur];
      for (let i = 0; i < 6; i++) { const [px, py] = point(m, ...dotAt(q, i)); const up = q.dots >> i & 1; if (!up && !on) continue; x.beginPath(); x.arc(px, py, up ? pitch * 0.4 : pitch * 0.1, 0, 7); x.lineWidth = (on ? 4.5 : 3) / k; x.strokeStyle = '#000'; x.stroke(); x.lineWidth = (on ? 2.5 : 1.2) / k; x.strokeStyle = on ? '#ffd60a' : '#fff'; x.stroke(); } });
  }, [im, cells, cur, rings, page]);
  return <div class="close"><canvas ref={cv} role="img" aria-label="This word in the photo, enlarged" />{!plain && <button class="link" aria-pressed={rings} onClick={() => setRings(!rings)}>{rings ? 'Hide rings' : 'Show rings'}</button>}</div>;
}
