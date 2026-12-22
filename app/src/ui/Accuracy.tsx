import { useTitle } from './kit';
import { Photos } from './Photos';
import { Gallery } from './Gallery';
import { WordField } from './WordField';
import r from '../results.json';

const pc = (a: number, b: number, d = 1) => (100 * a / b).toFixed(d) + '%', n = (x: number) => x.toLocaleString('en');
const { old, all, locked, dev, books, handwritten: hand, flags, sides } = r;

const worst = Math.min(...r.pages.filter((p) => !p.dev).map((p) => p.r / p.w));

export function Accuracy() {
  useTitle('Accuracy');
  const row = (name: string, s: typeof all, hi = false) => <tr class={hi ? 'hi' : ''}><th scope="row">{name}</th><td class="n">{pc(s.wordsRight, s.words)}</td><td class="n">{(100 * s.f1).toFixed(1)}%</td></tr>;
  return <div class="about"><div class="lead"><Gallery /><div class="claim"><h1>{pc(locked.wordsRight, locked.words, 0)} of words right, on photos it was never tuned on.</h1><p>The version from May got none. Here are six of the {r.photos} test photos, good ones and bad ones. Black cells are right, yellow ones are wrong.</p><ul class="scores">{([['Phone photos kept out of tuning', locked.wordsRight / locked.words], ['The worst of those photos', worst], ['Handwritten, from the training source', hand.wordsRight / hand.words], ['Clean book pages, same source', books.wordsRight / books.words], ['The May version, any photo', old.wordsRight / old.words]] as [string, number][]).map(([k, v]) => <li style={{ '--v': `${100 * v}%` }}><span>{k}</span><b>{pc(v, 1)}</b></li>)}</ul><p class="fine">Photos: Angelina Braille Images Dataset, CC BY 4.0. Most are Russian braille.</p></div></div>
    <div class="fieldwrap"><h2>All {n(all.words)} words, one dot each</h2><WordField old={old.wordsRight} now={all.wordsRight} total={all.words} /></div>

    <article><h2>The same {r.photos} photos, before and after</h2><div>
      <p>These are phone photos that people sent to a public braille reading service: school books, handwritten work, some of it dim, tilted or lit by a flash. They hold {n(all.cells)} cells and {n(all.words)} words. The reader never trained on them.</p>
      <div class="scroll" tabIndex={0} role="region" aria-label="Results table"><table><thead><tr><th scope="col">Whole photos</th><th scope="col" class="n">Words right</th><th scope="col" class="n">Cell F1</th></tr></thead><tbody>
        {row('May version', old)}{row('This version, all photos', all, true)}{row('This version, 25 photos kept out of tuning', locked)}{row('This version, 25 photos used for tuning', dev)}</tbody></table></div>
      <p>A word counts only if every dot of every cell in it is right. Cell F1 charges for cells that were missed and for cells that were made up. An earlier model was scored once on all 50 photos before they were split in two; every choice since then used only the tuning half.</p></div></article>

    <article><h2>It depends on the photo</h2><div>
      <Photos pages={r.pages.filter((p) => !p.dev)} title="Kept out of tuning" /><Photos pages={r.pages.filter((p) => p.dev)} title="Used for tuning" />
      <details><summary>Every photo as a table</summary><div class="scroll" tabIndex={0} role="region" aria-label="Every photo"><table><thead><tr><th scope="col">Photo</th><th scope="col">Used for tuning</th><th scope="col" class="n">Words right</th><th scope="col" class="n">Cells right</th></tr></thead><tbody>{r.pages.map((p, i) => <tr><th scope="row">{i + 1}</th><td>{p.dev ? 'Yes' : 'No'}</td><td class="n">{p.r} of {p.w}</td><td class="n">{p.k} of {p.c}</td></tr>)}</tbody></table></div></details>
      <p>Flat, sharp pages lit from one side come out nearly perfect. A flash straight on, or thin paper with strong dots on the back, still causes most of the mistakes.</p></div></article>

    <article><h2>When it is wrong, does it say so?</h2><div>
      <p>Often, not always. {pc(flags.marked, flags.cells)} of cells are marked for checking, and those marks cover {n(flags.caught)} of the {n(flags.wrong)} wrong cells it reported. The rest look certain and are wrong, so check anything that matters against the photo.</p></div></article>

    <article><h2>Both sides of the sheet</h2><div><p>On flatbed scans of two-sided Chinese books, which it never trained on, cell F1 is {(100 * sides.front).toFixed(1)}% for the front and {(100 * sides.back).toFixed(1)}% for the back, from the same scan ({n(sides.cells)} cells). Scans are easier than phone photos.</p></div></article>

    <article><h2>Easier pages</h2><div><p>On {n(books.cells)} cells of clean book pages held out from training, words are {pc(books.wordsRight, books.words)} right. On held-out handwritten student work, {pc(hand.wordsRight, hand.words)}. Those photos came from the same people as the training photos, so treat them as the best case.</p></div></article>

    <article><h2>What happened to “99% accurate”?</h2><div>
      <p>The May version said its letter reader was about 99% accurate. That number came from practice pictures: every photo of a letter was an edited copy of one original, and copies landed on both the training and the testing side. It was mostly recognising pictures it had already seen.</p>
      <p>Given real letters cut out of these photos, it got {pc(old.oneLetter[0], old.oneLetter[1])} right. Given a whole photo, it found no complete word. Its letter table was also wrong for 13 of the 26 letters.</p></div></article>

    <article><h2>What has not been measured</h2><div>
      <p>The test photos are mostly Russian braille. Dots are dots in any language, so cells and words count fairly, but the step from cells to English is checked only on text with known answers, not on a large set of English photos.</p>
      <p>The largest English photo I could test, a curved book page, reads well in the middle of its lines and wrongly near the spine. It is one of the samples, so you can see for yourself.</p>
      <p>Checking a punched card has been tried on computer-drawn cards only, not yet on one made with a real slate.</p>
      <p>No blind reader or teacher has tested this app yet. The screen reader labels and keyboard paths pass automatic checks, which is not the same thing.</p></div></article>

    <article><h2>Do not use it for safety</h2><div><p>Not for medicine, allergy, chemical or warning labels. One wrong dot turns 1 into 2. Ask a braille reader or a pharmacist.</p></div></article>

    <article><h2>Built on</h2><div><p>Training and test photos: <a href="https://github.com/IlyaOvodov/AngelinaDataset">Angelina Braille Images Dataset</a> by Ilya Ovodov, CC BY 4.0. Braille translation: <a href="https://liblouis.io">liblouis</a>, LGPL 2.1 or later. The reader runs on ONNX Runtime Web, MIT. Sample book page: photo by <a href="https://commons.wikimedia.org/wiki/File:Braille_magazine_example_pages.jpeg">Econterms</a>, cropped, CC BY-SA 4.0. Two-sided scans, for measuring only: <a href="https://github.com/yeluo1994/DSBI">DSBI</a>. Word list: SCOWL. Typeface: Atkinson Hyperlegible Next by the Braille Institute, OFL.</p></div></article>
  </div>;
}
