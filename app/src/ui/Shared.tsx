import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { engine } from '../engine/client';
import { asLines, type Word } from '../engine/reader';
import { unpack, type Note } from '../link';
import { Speaker } from '../speech';
import { A, useTitle } from './kit';
import { onSheet, Paper, tallEnough } from './Paper';

/** What someone sees when they open a link to a page. */
export function Shared({ data }: { data: string }) {
  const [note, setNote] = useState<Note | null>(null), [bad, setBad] = useState(false), [words, setWords] = useState<Word[]>([]), [paras, setParas] = useState<string[]>([]), [spoken, setSpoken] = useState<number | null>(null), [on, setOn] = useState(false), speaker = useRef<Speaker | null>(null); speaker.current ??= new Speaker(setSpoken, (s) => setOn(s !== 'idle'));
  useTitle(note?.t || 'A page for you');
  useEffect(() => { unpack(data).then(setNote, () => setBad(true)); return () => speaker.current?.stop(); }, [data]);
  const lines = useMemo(() => (note ? asLines(note.b.join('\n')) : []), [note]);
  useEffect(() => { if (note) engine.translate(lines, note.c).then((p) => { setWords(p.flatMap((q) => q.words)); setParas(p.map((q) => q.words.map((w) => w.text).join(' '))); }).catch(() => setBad(true)); }, [note]);
  if (bad) return <div class="pagehead"><h1>This link is incomplete</h1><p>Part of it may have been cut off when it was copied. Ask for it again, or <A to="/">start here</A>.</p></div>;
  const narrow = innerWidth < 860, s = onSheet(lines, words.map((w, i) => ({ ...w, check: i === spoken })), narrow ? 13 : 20);
  return <div class="shared"><Paper rows={s.rows} labels={s.labels} max={36} top={34} tall={narrow && s.rows.length ? tallEnough(s.rows, innerWidth) : 0} say="The page in braille" />
    <div class="pen"><h1>{note?.t}</h1><div class="said-text">{paras.map((p) => <p>{p}</p>)}</div><div class="acts">{Speaker.available && <button class="btn go" onClick={() => (on ? speaker.current!.stop() : speaker.current!.play(words.map((w) => w.text)))}>{on ? 'Stop' : 'Read it to me'}</button>}<A to="/write" class="btn">Write back</A><A to="/learn" class="btn">Learn to read braille</A></div>
      <p class="fine">The whole page is inside the link. No server has a copy.</p></div></div>;
}
