import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import note from './note.json';
import results from '../results.json';
import { CELL_W, PAD, place, ROW_H, Sheet, TOP, type NoteWord, type Placed, type Pose } from './sheet';
import { A, useTitle } from './kit';
import { WordField } from './WordField';

const FRONT = note.front as NoteWord[], BACK = note.back as NoteWord[];
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ease = (x: number) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2; };
const span = (p: number, a: number, b: number) => ease((p - a) / (b - a));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function Home() {
  useTitle('BrailleVision');
  const stage = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), labels = useRef<HTMLDivElement>(null), band = useRef<HTMLDivElement>(null);
  const caps = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)];
  const [flat, setFlat] = useState(false), [words, setWords] = useState<Placed[]>([]);

  useEffect(() => {
    const cv = canvas.current!, st = stage.current!, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let sheet: Sheet; try { sheet = new Sheet(cv); } catch { setFlat(true); return; }
    let W = 0, H = 0, hero: Pose, far: Pose, raf = 0, visible = true, read = still ? 99 : 0, cols = 0;
    const t0 = performance.now(), target = { x: 0, y: 0, on: false }, light = { x: 0, y: 0 };
    let placed: Placed[] = [], heroRows = 3;

    const fit = () => {
      if (!band.current) return; // the page has been left; clean-up follows
      const r = cv.getBoundingClientRect(); W = r.width; H = r.height; sheet.resize(W, H);
      const narrow = W < 760, tall = H * 0.0445;
      // On a wide, low window the dots are sized by its height, so the sheet gets more cells to still run off the right edge.
      const n = narrow ? 8 : Math.max(14, Math.ceil((W - 28) / (tall * CELL_W)));
      const pitch = narrow ? (W - 28) / (n * CELL_W) : Math.min((W - 48) / (14 * CELL_W), tall);
      if (n !== cols) { cols = n; const f = place(FRONT, n), b = place(BACK, n), rows = Math.max(f.rows, b.rows); placed = f.words; sheet.setText(place(FRONT, n, rows), place(BACK, n, rows)); }
      const [pw, ph] = sheet.size, bandH = band.current!.offsetHeight, room = H - bandH;
      heroRows = Math.max(1, Math.floor((room - (narrow ? 100 : 64)) / (ROW_H * pitch) + 0.25));
      hero = { scale: pitch, x: (narrow ? 14 : 28) - (PAD - 0.25) * pitch + pw * pitch / 2, y: (narrow ? 112 : 78) - TOP * pitch + ph * pitch / 2, tiltX: 0, tiltY: 0, spin: 0 };
      const s = Math.min((W * (narrow ? 0.84 : 0.5)) / pw, (H * (narrow ? 0.52 : 0.8)) / ph);
      far = { scale: s, x: W * (narrow ? 0.5 : 0.69), y: H * (narrow ? 0.66 : 0.52), tiltX: 0, tiltY: 0, spin: 0 };
      setWords(placed.filter((w) => w.row < heroRows)); light.x = -W * 0.2; light.y = -H * 0.1; ask();
    };
    const ask = () => { if (!raf && visible) raf = requestAnimationFrame(frame); };
    const progress = () => clamp(-st.getBoundingClientRect().top / Math.max(1, st.offsetHeight - H));

    const frame = (now: number) => {
      if (!band.current) return;
      raf = 0; const t = (now - t0) / 1000, p = progress(), out = span(p, 0.06, 0.26), flip = span(p, 0.7, 0.86);
      const pose: Pose = {
        scale: mix(hero.scale, far.scale, out), x: mix(hero.x, far.x, out), y: mix(hero.y, far.y, out),
        tiltX: -0.42 * out * (1 - span(p, 0.42, 0.55) * 0.7), tiltY: 0.34 * out * (1 - span(p, 0.42, 0.55)) + Math.PI * flip, spin: 0.05 * out,
      };
      // The light follows the pointer; without one it swings in from the left once, then rests low on the page.
      if (!target.on) { const k = still ? 1 : 1 - Math.pow(1 - clamp(t / 1.6), 3); target.x = mix(-W * 0.25, W * 0.16, k); target.y = H * 0.02; }
      if (out > 0.02 && !target.on) { target.x = W * (0.3 + 0.75 * clamp((p - 0.1) / 0.8)); target.y = -H * 0.1; }
      const f = still ? 1 : 0.14; light.x += (target.x - light.x) * f; light.y += (target.y - light.y) * f;
      const m = sheet.matrix(pose), [lx, ly] = sheet.toPage(m, light.x, light.y);
      sheet.draw(pose, { light: [lx, ly], height: mix(7, 11, out), marks: span(p, 0.44, 0.62) * (1 - flip) + span(p, 0.86, 0.96), back: out, gloom: mix(0.55, 0.25, out) });

      const k = labels.current!; k.style.opacity = String(clamp(1 - out * 6)); k.style.visibility = out > 0.2 ? 'hidden' : 'visible';
      if (out < 0.2) {
        if (!still) read = (t - 0.9) * 7;
        [...k.children].forEach((el, i) => {
          const w = placed[i]; if (!w) return; const [x, y] = sheet.toScreen(m, PAD + w.col * CELL_W, TOP + w.row * ROW_H + 2.95);
          (el as HTMLElement).style.transform = `translate(${x}px,${y}px)`; el.classList.toggle('on', i < read);
        });
      }
      band.current!.style.transform = `translateY(${out * 105}%)`; band.current!.style.visibility = out > 0.98 ? 'hidden' : 'visible';
      caps.forEach((c, i) => { const a = [0.24, 0.48, 0.8][i], b = [0.42, 0.68, 1.2][i], v = span(p, a, a + 0.05) * (1 - span(p, b, b + 0.05)); c.current!.style.opacity = String(v); c.current!.style.transform = `translateY(${(1 - v) * 24}px)`; });
      const moving = Math.abs(target.x - light.x) + Math.abs(target.y - light.y) > 0.4 || t < 1.7 || read < placed.length && out < 0.2;
      if (moving) ask();
    };
    const move = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); target.on = true; target.x = e.clientX - r.left; target.y = e.clientY - r.top; ask(); };
    const scroll = () => { if (progress() > 0.05) target.on = target.on && matchMedia('(hover: hover)').matches; ask(); };
    const ro = new ResizeObserver(fit); ro.observe(cv); const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; ask(); }); io.observe(cv);
    st.addEventListener('pointermove', move); addEventListener('scroll', scroll, { passive: true });
    return () => { ro.disconnect(); io.disconnect(); cancelAnimationFrame(raf); st.removeEventListener('pointermove', move); removeEventListener('scroll', scroll); };
  }, []);

  const letter = useMemo(() => FRONT.map((w) => w[0]).join(' '), []);
  return <div class="home">
    <div class={`stage${flat ? ' flat' : ''}`} ref={stage}>
      <div class="pin">
        <canvas ref={canvas} aria-hidden="true" />
        <div class="readings" ref={labels} aria-hidden="true">{words.map((w) => <span>{w.text}</span>)}</div>
        <p class="sr">A sheet of embossed braille, lit from one side. It says: {letter}</p>
        <div class="band" ref={band}>
          <h1>Read what they wrote.</h1>
          <div class="start"><p>Photograph a page of braille and get the English. It happens on your phone. The photo goes nowhere.</p>
            <div class="acts"><A to="/read" class="btn go">Photograph a page</A><A to="/read?sample=letter" class="btn">Try a sample</A></div></div>
        </div>
        <div class="cap" ref={caps[0]}><h2>Braille has no ink.</h2><p>A camera sees only light and shadow. The reader looks for bumps catching the light, and skips the dents that come through from the other side.</p></div>
        <div class="cap" ref={caps[1]}><h2>One cell can be a word.</h2><p>Most books and school papers use contracted braille, where a single cell means “the” or “were”. Capitals, numbers and punctuation have cells of their own. All of it is read.</p></div>
        <div class="cap" ref={caps[2]}><h2>The back is in the same photo.</h2><p>Ask for the other side and the dents become the text. You don’t have to turn the page over.</p></div>
      </div>
    </div>

    <section class="proof" aria-labelledby="proof-h">
      <h2 id="proof-h">Every dot below is a word from a real photo.</h2>
      <WordField old={results.old.wordsRight} now={results.all.wordsRight} total={results.all.words} />
      <p class="proofnote">{results.photos} phone photos sent in by strangers to a public braille service, {results.all.words.toLocaleString('en')} words. The version of this app from May read {results.old.wordsRight === 0 ? 'none' : results.old.wordsRight} of them correctly. This one reads {results.all.wordsRight.toLocaleString('en')}. <A to="/accuracy">How that was measured, and where it still fails</A></p>
    </section>

    <section class="ways" aria-label="What you can do">
      <A to="/read"><strong>Read a page</strong><span>Homework, a birthday card, a letter from school. Doubtful words are marked so you can check them against the photo.</span></A>
      <A to="/write"><strong>Write back</strong><span>Type a reply and see it in braille. Then make it by hand: the app walks you through every hole, and checks the finished card from a photo.</span></A>
      <A to="/learn"><strong>Learn from it</strong><span>Practise on a page someone wrote to you. It lights up word by word as you learn to read it yourself.</span></A>
    </section>
    <footer class="foot"><p>Do not use BrailleVision for medicine, allergy, chemical or safety labels. One wrong dot can change a number. Ask a braille reader or the pharmacist.</p>
      <p>Free and open source, MIT licence. Translation by liblouis. <a href="https://github.com/BoyTiger-1/BrailleVision">Source code</a></p></footer>
  </div>;
}
