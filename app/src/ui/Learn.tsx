import { useEffect, useMemo, useState } from 'preact/hooks';
import { engine } from '../engine/client';
import { asLines, type Word } from '../engine/reader';
import { choices, knows, nextStep, readable, sign, SIGNS, spell, type Known } from '../engine/signs';
import type { Line } from '../engine/types';
import { allDocs, type Doc } from '../store';
import { A, CellGlyph, say, useTitle } from './kit';
import { Closeup } from './Inspector';
import note from './note.json';
import { onSheet, Paper } from './Paper';
import { Photo } from './Photo';

const K = 'bv-learn', load = (): Known => { try { return JSON.parse(localStorage.getItem(K) ?? '{}') as Known; } catch { return {}; } };
const NOTE = asLines((note.front as [string, string][]).map((w) => w[1]).join('\u2800'));
const about = (id: string) => { const s = sign(id); return s.kind === 'word' ? `On its own, it is the word “${s.means}”.` : s.kind === 'digit' ? `After the number sign, it is ${s.means}.` : s.kind === 'mark' ? (s.means === 'capital' ? 'It makes the next letter a capital.' : 'It means a number comes next.') : ['the', 'and', 'for', 'of', 'with'].includes(s.means) ? `It is “${s.means}”, as a word or inside one.` : s.kind === 'part' ? `One cell for the letters “${s.means}”.` : ''; };
const title = (id: string) => { const s = sign(id); return s.kind === 'mark' ? (s.means === 'capital' ? 'capital' : 'number') : s.means; };

export function Learn({ id }: { id: string }) {
  useTitle('Learn to read it'); const [docs, setDocs] = useState<Doc[] | null>(null), [pick, setPick] = useState(id), [known, setKnown] = useState<Known>(load), [words, setWords] = useState<Word[]>([]), [answer, setAnswer] = useState<string | null>(null), [turn, setTurn] = useState(0), [last, setLast] = useState('');
  useEffect(() => { allDocs().then((d) => { setDocs(d); if (!id && d[0]) setPick(d[0].id); }); }, []);
  const doc = docs?.find((d) => d.id === pick), page = doc?.pages[0], lines: Line[] = page?.read.lines ?? NOTE;
  useEffect(() => { let live = true; setWords([]); if (docs) engine.translate(lines, doc?.code ?? 2).then((p) => { if (live) setWords(p.flatMap((q) => q.words)); }).catch(() => {}); return () => { live = false; }; }, [lines, docs]);
  const page1 = useMemo(() => spell(words, lines), [words]), mine = useMemo(() => new Set(page1.filter((s) => readable(s, known)).map((s) => s.word)), [page1, known]);
  const step = useMemo(() => nextStep(page1, known, Date.now(), last), [page1, turn]), opts = useMemo(() => (step?.ask ? choices(step.id, Math.random) : []), [step]);
  const where = useMemo(() => { if (!step) return null; const all = page1.flatMap((s) => s.signs.filter((x) => x.id === step.id).map((x) => ({ s, x }))); return all[turn % Math.max(1, all.length)] ?? null; }, [step]);
  const put = (sid: string, level: number) => { const k = { ...known, [sid]: { level, seen: Date.now() } }; setKnown(k); localStorage.setItem(K, JSON.stringify(k)); };
  const forward = () => { setAnswer(null); setLast(step?.id ?? ''); setTurn((t) => t + 1); };
  const reply = (sid: string) => { if (!step || answer) return; const ok = sign(sid).means === sign(step.id).means; setAnswer(sid); put(step.id, ok ? Math.max(2, (known[step.id]?.level ?? 1) + 1) : 1); say(ok ? 'Right' : `It is ${title(step.id)}`, false); if (ok) setTimeout(forward, 750); };
  useEffect(() => { const k = (e: KeyboardEvent) => { const n = Number(e.key); if (step?.ask && !answer && n >= 1 && n <= 4 && opts[n - 1]) reply(opts[n - 1].id); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  if (!docs) return <p class="wait">Opening</p>;
  const total = words.length, pc = total ? Math.round(100 * mine.size / total) : 0, learnt = SIGNS.filter((s) => knows(known, s.id)).length, narrow = innerWidth < 760;
  const sheet = page ? null : onSheet(lines, words.map((w, i) => ({ ...w, text: mine.has(i) ? w.text : '' })), narrow ? 8 : 13);
  const at = where ? words[where.s.word]?.cells[where.x.cell] : undefined;
  return <div class="learn">
    <section class="shot" aria-label="The page you are learning from">{page ? <Photo page={page} words={words} active={null} labels only={mine} dimmed onPick={() => {}} /> : <Paper rows={sheet!.rows} labels={sheet!.labels} max={44} top={28} say="A short braille note to practise on" />}
      <div class="shotbar"><p class="can"><b>{pc}%</b> {total ? `You can read ${mine.size} of the ${total} words here yourself` : 'Reading the page'}</p>
        {docs.length > 0 && <label class="pickpage"><span class="sr">Learn from</span><select value={pick} onChange={(e) => { setPick(e.currentTarget.value); setTurn(0); setAnswer(null); }}><option value="">A short note</option>{docs.map((d) => <option value={d.id}>{d.title}</option>)}</select></label>}</div></section>
    <section class="lesson" aria-live="polite">
      {!step && !!total && <><h1>{page1.length ? 'You know every sign here.' : 'Nothing to practise on this page.'}</h1><p>{page1.length ? 'Come back in a day or two and it will ask you again, so they stick.' : 'It may not be English, or the photo was hard to read. Pick another page.'}</p><div class="acts"><A to="/read" class="btn go">Read another page</A><A to="/write" class="btn">Write to them</A></div></>}
      {step && <><h1 class="sr">Learn to read braille</h1>
        <div class="card"><CellGlyph dots={sign(step.id).dots} />{page && at && <Closeup key={turn} cells={words[where!.s.word].cells.filter(([l]) => l === at[0]).map(([l, c]) => lines[l].cells[c])} page={page} cur={where!.x.cell} plain />}</div>
        {step.ask ? <><h2>{answer && sign(answer).means !== sign(step.id).means ? `It’s “${title(step.id)}”.` : 'What is this?'}</h2><div class="answers">{opts.map((o, i) => <button class={answer ? (o.id === step.id ? 'yes' : o.id === answer ? 'no' : '') : ''} disabled={!!answer} onClick={() => reply(o.id)}><small aria-hidden="true">{i + 1}</small>{title(o.id)}</button>)}</div>{answer && sign(answer).means !== sign(step.id).means && <button class="btn go" onClick={forward}>Go on</button>}</>
          : <><h2>This is “{title(step.id)}”.</h2><p>{about(step.id)}{where && ` Here it is in “${where.s.text}”.`}</p><button class="btn go" onClick={() => { put(step.id, 1); forward(); }}>Got it</button></>}
      </>}
      {!total && docs && <p>Getting the page ready</p>}
      <p class="tally">{learnt} of {SIGNS.length} signs learned. <A to="/write">Write with them</A></p>
    </section></div>;
}
