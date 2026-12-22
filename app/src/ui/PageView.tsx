import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { engine } from '../engine/client';
import type { TextWord } from '../engine/worker';
import type { Line } from '../engine/types';
import { accept } from '../engine/edit';
import { download, fileName, share, toBrf } from '../exports';
import { pack } from '../link';
import { openPhoto, pixels } from '../photo';
import { Speaker } from '../speech';
import { loadDoc, saveDoc, type Doc } from '../store';
import { A, count, say, useTitle } from './kit';
import { Photo } from './Photo';
import { Follow } from './Follow';
import { Inspector } from './Inspector';

const RISKY = /\b(\d+\s?(mg|ml|mcg|milligrams?|tablets?|pills?|capsules?)|dos(e|age)|tablets?|prescription|allerg\w+|poison\w*|warning|hazard\w*|take \w+ (daily|twice))\b/i;
const uni = (l: Line) => l.cells.map((c, i) => '\u2800'.repeat(i || c.gap < 12 ? Math.min(c.gap, 30) : 0) + String.fromCharCode(0x2800 + c.dots)).join('');

export function PageView({ id, start }: { id: string; start: number }) {
  const [doc, setDoc] = useState<Doc | null | undefined>(undefined), [pi, setPi] = useState(start), [paras, setParas] = useState<{ words: TextWord[] }[] | null>(null);
  const [sel, setSel] = useState<number | null>(null), [spoken, setSpoken] = useState<number | null>(null), [voice, setVoice] = useState<'idle' | 'speaking' | 'paused'>('idle'), [turning, setTurning] = useState(''), [error, setError] = useState(''), [labels, setLabels] = useState(() => innerWidth > 860);
  const undo = useRef<Line[][]>([]), speaker = useRef<Speaker | null>(null), opener = useRef<HTMLElement | null>(null); speaker.current ??= new Speaker(setSpoken, setVoice);
  useTitle(doc?.title ?? 'Page');
  useEffect(() => { loadDoc(id).then((d) => { setDoc(d ?? null); setPi((p) => Math.min(p, (d?.pages.length ?? 1) - 1)); }); return () => speaker.current?.stop(); }, [id]);
  const page = doc?.pages[pi], lines = page?.read.lines;
  useEffect(() => { let live = true; if (lines && doc) engine.translate(lines, doc.code).then((p) => { if (live) setParas(p); }).catch((e) => setError(e.message)); return () => { live = false; }; }, [lines, doc?.code]);
  const words = useMemo(() => paras?.flatMap((p) => p.words) ?? [], [paras]), checks = useMemo(() => words.map((w, i) => (w.check ? i : -1)).filter((i) => i >= 0), [words]);
  const text = useMemo(() => paras?.map((p) => p.words.map((w) => w.text).join(' ')).join('\n\n') ?? '', [paras]);

  if (doc === undefined) return <p class="wait">Opening</p>;
  if (!doc || !page) return <div class="pagehead"><h1>This page is not on this device</h1><p>Pages are kept only in the browser that read them. <A to="/read">Read a new page</A></p></div>;

  const store = (next: Doc) => { setDoc({ ...next }); saveDoc(next).catch(() => say('Could not save. The device may be out of space.')); };
  const edit = (next: Line[], message = '') => {
    undo.current.push(page.read.lines);
    const pages = doc.pages.map((p, i) => (i === pi ? { ...p, read: { ...p.read, lines: next } } : p)); store({ ...doc, pages }); if (message) say(message);
  };
  const undoLast = () => { const l = undo.current.pop(); if (!l) return; const pages = doc.pages.map((p, i) => (i === pi ? { ...p, read: { ...p.read, lines: l } } : p)); store({ ...doc, pages }); say('Undone'); };
  async function reread(side: 'front' | 'back', turns?: 0 | 1 | 2 | 3) {
    const pg = page!; speaker.current?.stop(); setSel(null); setTurning(side === 'back' ? 'Reading the back' : 'Reading the front');
    try {
      const c = await openPhoto(pg.photo), read = await engine.read(pixels(c), { side, turns }); undo.current = [];
      store({ ...doc!, pages: doc!.pages.map((p, i) => (i === pi ? { ...p, read } : p)) }); say(`Read the ${side}. ${read.lines.length ? count(read.lines.length, 'line') : 'No braille found on that side'}.`);
    } catch (e) { setError((e as Error).message); } setTurning('');
  }
  const open = (i: number, from?: HTMLElement | null) => { opener.current = from ?? (document.activeElement as HTMLElement); setSel(i); };
  const close = () => { setSel(null); requestAnimationFrame(() => (opener.current?.isConnected ? opener.current : document.getElementById('text'))?.focus()); };
  const nextCheck = (from: number) => checks.find((i) => i > from) ?? checks[0];
  const brf = () => download(fileName(doc.title) + '.brf', toBrf(doc.pages.map((p) => p.read.lines.map(uni).join('\n')).join('\n\f')));
  const printAs = (mode: string) => { document.body.dataset.print = mode; addEventListener('afterprint', () => { delete document.body.dataset.print; }, { once: true }); print(); };
  const sendLink = async () => { const url = location.href.split('#')[0] + '#/s/' + await pack({ t: doc.title, c: doc.code, b: page.read.lines.map(uni) }); try { if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: doc.title, url }); else { await navigator.clipboard.writeText(url); say('Link copied. Anyone who has it can read this page.'); } } catch { /* closed the share sheet */ } };
  const saveText = () => download(fileName(doc.title) + '.txt', text);
  let n = -1;
  const risky = RISKY.test(text), side = page.read.side, seen = spoken ?? sel;

  return <div class="reader">
    <h1 class="sr">{doc.title}</h1>
    <section class="shot" aria-label="Photo">
      <Photo page={page} words={words} active={seen} labels={labels && !turning} onPick={(i) => open(i)} />
      {turning && <p class="over-photo" role="status">{turning}</p>}
      <div class="shotbar">
        <div class="seg" role="group" aria-label="Side of the sheet"><button aria-pressed={side === 'front'} disabled={!!turning} onClick={() => side !== 'front' && reread('front')}>Front</button><button aria-pressed={side === 'back'} disabled={!!turning} onClick={() => side !== 'back' && reread('back')}>Back</button></div>
        <button class="link" aria-pressed={labels} onClick={() => setLabels(!labels)}>English on the photo</button>
        <button class="link" disabled={!!turning} onClick={() => reread(side, ((page.read.view.turns + 1) % 4) as 0)}>Turn a quarter</button>
        <button class="link" disabled={!!turning} onClick={() => reread(side)}>Read again</button>
      </div>
    </section>

    <section class="result" aria-label="Reading">
      <input class="title" aria-label="Title" value={doc.title} maxLength={120} onChange={(e) => store({ ...doc, title: e.currentTarget.value.trim() || 'Untitled page' })} />
      {doc.pages.length > 1 && <nav class="pages" aria-label="Pages">{doc.pages.map((_, i) => <button aria-pressed={i === pi} onClick={() => { speaker.current?.stop(); setSel(null); setParas(null); undo.current = []; setPi(i); }}>{i + 1}</button>)}</nav>}
      {error && <div class="alert" role="alert"><p>{error}</p></div>}
      {risky && <div class="alert"><p><strong>Is this about medicine or safety?</strong> Do not act on this reading. One wrong dot can change a number. Check it with a braille reader or a pharmacist.</p></div>}
      {page.read.hints.map((h) => <div class="note"><p>{h.text}</p></div>)}

      {paras && <p class="tocheck">{checks.length ? <><button class="btn go" onClick={(e) => open(checks[0], e.currentTarget)}>Check {count(checks.length, 'word')}</button><span>The dots were hard to see there.</span></> : words.length ? <span>No doubtful words. {count(words.length, 'word')} read.</span> : null}</p>}
      <div class="text" id="text" tabIndex={-1} onClick={(e) => { const i = (e.target as HTMLElement).dataset?.w; if (i) open(Number(i), e.target as HTMLElement); }}>
        {paras?.map((p) => <p>{p.words.map((w) => { n++; const i = n, cls = `w${i === spoken ? ' said' : ''}${i === sel ? ' sel' : ''}`; return <>{w.check ? <button class={cls + ' check'} data-w={i}>{w.text}<span class="sr"> (check this word)</span></button> : <span class={cls} data-w={i}>{w.text}</span>}{' '}</>; })}</p>)}
        {!paras && !error && <p class="wait">Translating</p>}
      </div>

      <div class="tools" role="toolbar" aria-label="Actions">
        {Speaker.available && (voice === 'idle' ? <button class="btn go" disabled={!words.length} onClick={() => speaker.current!.play(words.map((w) => w.text), sel ?? 0)}>Read aloud</button>
          : <><button class="btn go" onClick={() => (voice === 'paused' ? speaker.current!.resume() : speaker.current!.pause())}>{voice === 'paused' ? 'Go on' : 'Pause'}</button><button class="btn" onClick={() => speaker.current!.stop()}>Stop</button></>)}
        <button class="btn" onClick={async () => { const r = await share(doc.title, text).catch(() => null); if (r === 'copied') say('Text copied'); else if (!r) say('Sharing is not allowed here'); }}>Share</button>
        <button class="btn" onClick={() => navigator.clipboard.writeText(text).then(() => say('Text copied'), () => say('Copying is not allowed here'))}>Copy</button>
        {undo.current.length > 0 && <button class="btn" onClick={undoLast}>Undo</button>}
        <details class="more"><summary class="btn">More</summary><div>
          <button class="link" onClick={saveText}>Save as text</button><button class="link" onClick={brf}>Save as braille file (.brf)</button><button class="link" onClick={() => printAs('')}>Print the text</button>
          <button class="link" onClick={() => words.length && open(sel ?? 0)}>Go through every word</button><A to={`/read?into=${doc.id}`}>Add another page</A></div></details>
      </div>
      {words.length > 0 && <nav class="nextup" aria-label="What next"><A to={`/write?reply=${doc.id}`}><strong>Write back</strong><span>Your answer, in braille</span></A><A to={`/learn/${doc.id}`}><strong>Learn to read it yourself</strong><span>A minute a day, from this page</span></A>
        <button onClick={() => printAs('follow')}><strong>Print it to follow along</strong><span>English under every braille line</span></button><button onClick={sendLink}><strong>Send it to someone</strong><span>A link that holds the whole page, without the photo</span></button></nav>}
      <label class="code"><span>Read as</span><select value={String(doc.code)} onChange={(e) => { const v = e.currentTarget.value; store({ ...doc, code: v === 'us' ? 'us' : (Number(v) as 1 | 2) }); }}>
        <option value="2">Unified English Braille</option><option value="1">Unified English, uncontracted only</option><option value="us">American braille, before 2016</option></select></label>
    </section>
    <Follow lines={page.read.lines} words={words} title={doc.title} />
    {sel !== null && words[sel] && <Inspector key={`${pi}`} page={page} code={doc.code} words={words} at={sel} checks={checks} onMove={setSel} onClose={close}
      onEdit={edit} onAccept={(w) => { const at = sel; edit(accept(page.read.lines, w), 'Marked as right'); const nx = checks.filter((i) => i !== at); if (nx.length) setSel(nx.find((i) => i > at) ?? nx[0]); else close(); }} next={() => { const i = nextCheck(sel); if (i !== undefined) setSel(i); }} />}
  </div>;
}
