import { useEffect, useRef, useState } from 'preact/hooks';
import { engine } from '../engine/client';
import { getSettings, loadDoc, saveDoc, uid, type Doc } from '../store';
import { openPhoto, pixels, toBlob } from '../photo';
import { wrapBraille } from '../engine/draw';
import { getCard } from '../draft';
import { A, go, say, useTitle } from './kit';
import { Lamp } from './Lamp';
import { Camera } from './Camera';

const SAMPLES = {
  letter: { file: 'samples/letter.jpg', title: 'Letter from Maya', name: 'A letter', about: 'Writing on both sides of the sheet' },
  homework: { file: 'samples/homework.jpg', title: 'Science homework', name: 'Science homework', about: 'Tilted, in poor light' },
  magazine: { file: 'samples/magazine.jpg', title: 'A curved book page', name: 'A real book page', about: 'Curved into the spine. The edge comes out wrong' },
  card: { file: 'samples/card.jpg', title: 'Birthday card', name: 'A card with two mistakes', about: 'See if it finds them' },
} as const;
/** What the sample card was meant to say. */
const CARD = 'Happy birthday, Maya! You are ten today. Love, Dad';
type Sample = keyof typeof SAMPLES;

export function Read({ into, sample, check }: { into: string; sample: string; check: boolean }) {
  useTitle(check ? 'Check a card' : 'Read a page'); const card = check ? getCard() : null;
  const [camera, setCamera] = useState(false), [busy, setBusy] = useState<{ stage: string; done: number; src: string } | null>(null), [error, setError] = useState(''), [over, setOver] = useState(false);
  const began = useRef(false);

  async function read(blob: Blob, title = '', isSample = '', meant = card?.rows) {
    setError(''); setCamera(false); let src = '';
    try {
      const c = await openPhoto(blob), saved = await toBlob(c); src = URL.createObjectURL(saved);
      setBusy({ stage: 'Opening the photo', done: 0, src }); say('Reading the photo', false);
      const r = await engine.read(pixels(c), meant ? { side: 'front' } : {}, (stage, done) => setBusy({ stage, done, src }));
      const code = getSettings().code, cells = r.lines.reduce((a, l) => a + l.cells.length, 0);
      if (!cells) { setError(r.hints[0]?.text ?? 'No braille found in this photo.'); setBusy(null); return; }
      const text = (await engine.translate(r.lines, code)).map((p) => p.words.map((w) => w.text).join(' ')).join(' ');
      const old = into ? await loadDoc(into) : undefined;
      const doc: Doc = old ?? { id: uid(), title: title || text.split(' ').slice(0, 6).join(' ').slice(0, 60) || 'Untitled page', created: Date.now(), updated: 0, code, pages: [], preview: text.slice(0, 200), sample: isSample || undefined, check: meant };
      doc.pages.push({ id: uid(), photo: saved, w: c.width, h: c.height, read: r }); await saveDoc(doc);
      if (meant && !into) go(`/check/${doc.id}`); else go(`/page/${doc.id}?p=${doc.pages.length - 1}`);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); setBusy(null); } finally { if (src) setTimeout(() => URL.revokeObjectURL(src), 2000); }
  }
  async function useSample(k: Sample) { const s = SAMPLES[k]; try { const r = await fetch(s.file); if (!r.ok) throw new Error('The sample could not be loaded.'); await read(await r.blob(), s.title, k, k === 'card' ? wrapBraille((await engine.toBraille(CARD, 2)).text, 20) : undefined); } catch (e) { setError((e as Error).message); } }
  useEffect(() => { engine.warm().catch(() => {}); if (sample && sample in SAMPLES && !began.current) { began.current = true; useSample(sample as Sample); } }, []);
  useEffect(() => {
    const paste = (e: ClipboardEvent) => { const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith('image/')); if (f) read(f); };
    addEventListener('paste', paste); return () => removeEventListener('paste', paste);
  }, [into]);

  const working = !!busy; useEffect(() => { if (working) window.scrollTo(0, 0); }, [working]);
  if (busy) return <div class="busy" key="busy"><img src={busy.src} alt="" /><div class="scan" style={{ '--d': String(busy.done || 0.001) }} /><div class="busytext"><h1>{busy.stage}</h1><progress value={busy.done} max={1} aria-label="Progress" /></div></div>;
  if (camera) return <Camera onPhoto={(b) => read(b)} onClose={() => setCamera(false)} />;
  const list = (Object.keys(SAMPLES) as Sample[]).filter((k) => (check ? k === 'card' : true));
  return <div class={`take${over ? ' over' : ''}`} key="take" onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer?.files[0]; if (f) read(f); }}>
    <div class="choose">
      <h1>{check ? 'Photograph your card' : into ? 'Add a page' : 'Read a page'}</h1>
      {check && <p>{card ? <>It should say: {card.text}</> : <>Write a card first, or try the one below. <A to="/write">Write a card</A></>}</p>}
      {error && <div class="alert" role="alert"><p>{error}</p></div>}
      <button class="big yellow" onClick={() => setCamera(true)}><strong>Use the camera</strong><span>It guides you and takes the picture when it's sharp.</span></button>
      <label class={`big black${over ? ' over' : ''}`}><input type="file" accept="image/*" class="sr" onChange={(e) => { const f = e.currentTarget.files?.[0]; if (f) read(f); e.currentTarget.value = ''; }} /><strong>Choose a photo</strong><span>Or drop one anywhere here, or paste it.</span></label>
      <h2>{check ? 'No card yet?' : 'No braille nearby? Try one of these.'}</h2><ul class="samples">{list.map((k) => <li><button class="row" onClick={() => useSample(k)}><img src={`samples/thumb-${k}.jpg`} alt="" width="72" height="54" loading="lazy" /><strong>{SAMPLES[k].name}</strong><span>{SAMPLES[k].about}</span></button></li>)}</ul><p class="fine">{check ? 'This card was drawn by a computer.' : 'The book page is a real photo. The other three were drawn by a computer.'}</p>
    </div>
    <Lamp />
  </div>;
}
