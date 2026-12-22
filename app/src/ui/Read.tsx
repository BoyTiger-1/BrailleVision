import { useEffect, useRef, useState } from 'preact/hooks';
import { engine } from '../engine/client';
import { getSettings, loadDoc, saveDoc, uid, type Doc } from '../store';
import { openPhoto, pixels, toBlob } from '../photo';
import { go, say, useTitle } from './kit';
import { Camera } from './Camera';

const SAMPLES = {
  letter: { file: 'samples/letter.jpg', title: 'Letter from Maya', name: 'A letter', about: 'Contracted braille on both sides of the sheet. Computer-drawn, so the right answer is known.' },
  homework: { file: 'samples/homework.jpg', title: 'Science homework', name: 'Science homework', about: 'A tilted page in poor light, with numbers and a word or two to check. Computer-drawn.' },
  magazine: { file: 'samples/magazine.jpg', title: 'Magazine review', name: 'A real magazine', about: 'A photo of an open two-sided braille magazine: curved paper, tight dots, the hardest kind of page.' },
} as const;
type Sample = keyof typeof SAMPLES;

export function Read({ into, sample }: { into: string; sample: string }) {
  useTitle('Read a page');
  const [camera, setCamera] = useState(false), [busy, setBusy] = useState<{ stage: string; done: number; src: string } | null>(null), [error, setError] = useState(''), [over, setOver] = useState(false);
  const began = useRef(false);

  async function read(blob: Blob, title = '', isSample = '') {
    setError(''); setCamera(false); let src = '';
    try {
      const c = await openPhoto(blob), saved = await toBlob(c); src = URL.createObjectURL(saved);
      setBusy({ stage: 'Opening the photo', done: 0, src }); say('Reading the photo', false);
      const r = await engine.read(pixels(c), {}, (stage, done) => setBusy({ stage, done, src }));
      const code = getSettings().code, cells = r.lines.reduce((a, l) => a + l.cells.length, 0);
      if (!cells) { setError(r.hints[0]?.text ?? 'No braille found in this photo.'); setBusy(null); return; }
      const text = (await engine.translate(r.lines, code)).map((p) => p.words.map((w) => w.text).join(' ')).join(' ');
      const old = into ? await loadDoc(into) : undefined;
      const doc: Doc = old ?? { id: uid(), title: title || text.split(' ').slice(0, 6).join(' ').slice(0, 60) || 'Untitled page', created: Date.now(), updated: 0, code, pages: [], preview: text.slice(0, 200), sample: isSample || undefined };
      doc.pages.push({ id: uid(), photo: saved, w: c.width, h: c.height, read: r }); await saveDoc(doc);
      go(`/page/${doc.id}?p=${doc.pages.length - 1}`);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); setBusy(null); } finally { if (src) setTimeout(() => URL.revokeObjectURL(src), 2000); }
  }
  async function useSample(k: Sample) { const s = SAMPLES[k]; try { const r = await fetch(s.file); if (!r.ok) throw new Error('The sample could not be loaded.'); await read(await r.blob(), s.title, k); } catch (e) { setError((e as Error).message); } }
  useEffect(() => { engine.warm().catch(() => {}); if (sample && sample in SAMPLES && !began.current) { began.current = true; useSample(sample as Sample); } }, []);
  useEffect(() => {
    const paste = (e: ClipboardEvent) => { const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith('image/')); if (f) read(f); };
    addEventListener('paste', paste); return () => removeEventListener('paste', paste);
  }, [into]);

  const working = !!busy; useEffect(() => { if (working) window.scrollTo(0, 0); }, [working]);
  if (busy) return <div class="busy" key="busy"><img src={busy.src} alt="" /><div class="scan" style={{ '--d': String(busy.done || 0.001) }} /><div class="busytext"><h1>{busy.stage}</h1><progress value={busy.done} max={1} aria-label="Progress" /></div></div>;
  if (camera) return <Camera onPhoto={(b) => read(b)} onClose={() => setCamera(false)} />;
  return <div class="take" key="take">
    <div class="pagehead"><h1>{into ? 'Add a page' : 'Read a page'}</h1></div>
    {error && <div class="alert" role="alert"><p>{error}</p></div>}
    <div class={`choices${over ? ' over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer?.files[0]; if (f) read(f); }}>
      <button class="big yellow" onClick={() => setCamera(true)}><strong>Use the camera</strong><span>It tells you when to move closer, and takes the picture when the page is sharp.</span></button>
      <label class="big black"><input type="file" accept="image/*" class="sr" onChange={(e) => { const f = e.currentTarget.files?.[0]; if (f) read(f); e.currentTarget.value = ''; }} /><strong>Choose a photo</strong><span>Or drop one here, or paste it.</span></label>
    </div>
    <div class="cols">
      <section><h2>For a clear photo</h2><ul class="plain"><li>Light the page from one side: a window or a lamp, not the flash.</li><li>Lay it flat and fill the picture with it.</li><li>Large pages read better as two halves.</li></ul></section>
      <section><h2>No braille nearby?</h2><ul class="samples">{(Object.keys(SAMPLES) as Sample[]).map((k) => <li><button class="row" onClick={() => useSample(k)}><strong>{SAMPLES[k].name}</strong><span>{SAMPLES[k].about}</span></button></li>)}</ul></section>
    </div>
  </div>;
}
