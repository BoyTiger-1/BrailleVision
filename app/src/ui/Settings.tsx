import { useEffect, useRef, useState } from 'preact/hooks';
import { clear } from 'idb-keyval';
import { Speaker } from '../speech';
import { getSettings, putSettings, type Settings } from '../store';
import { Confirm, say, useTitle } from './kit';
import note from './note.json';
import { Paper } from './Paper';
import { place, type NoteWord } from './sheet';

const WORDS = (note.front as NoteWord[]).map((w) => w[0]);
/** Settings on one side, and on the other a page that shows and speaks what they do. */
export function SettingsPage() {
  useTitle('Settings'); const [s, set] = useState(getSettings), [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]), up = (p: Partial<Settings>) => { const n = { ...s, ...p }; set(n); putSettings(n); }, [at, setAt] = useState<number | null>(null), [on, setOn] = useState(false), sp = useRef<Speaker | null>(null); sp.current ??= new Speaker(setAt, (x) => setOn(x !== 'idle'));
  useEffect(() => { if (typeof speechSynthesis === 'undefined') return; const f = () => setVoices(speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'))); f(); speechSynthesis.addEventListener('voiceschanged', f); return () => { sp.current?.stop(); speechSynthesis.removeEventListener('voiceschanged', f); }; }, []);
  const Pick = <K extends keyof Settings>({ k, label, opts }: { k: K; label: string; opts: [Settings[K], string][] }) => <fieldset class="set"><legend>{label}</legend><div class="seg">{opts.map(([v, t]) => <button aria-pressed={s[k] === v} onClick={() => up({ [k]: v } as Partial<Settings>)}>{t}</button>)}</div></fieldset>;
  const n = 9, laid = place(note.front as NoteWord[], n), rows = Array.from({ length: laid.rows }, () => Array(n).fill('\u2800')); (note.front as NoteWord[]).forEach((w, i) => [...w[1]].forEach((c, k) => { rows[laid.words[i].row][laid.words[i].col + k] = c; }));
  return <div class="settings"><section class="preview" aria-label="How a page will look and sound"><Paper rows={rows.map((r) => r.join('')).slice(0, 3)} labels={laid.words.filter((w) => w.row < 3)} max={36} top={30} say="A braille note" /><div class="sample"><p class="text">{WORDS.map((w, i) => <><span class={`w${i === at ? ' said' : ''}`}>{w}</span>{' '}</>)}</p>{Speaker.available && <button class="btn go" onClick={() => (on ? sp.current!.stop() : sp.current!.play(WORDS))}>{on ? 'Stop' : 'Hear it'}</button>}</div></section>
    <section class="sets"><h1>Settings</h1>
      <Pick k="size" label="Size of the reading" opts={[[1, 'Normal'], [1.25, 'Large'], [1.5, 'Larger'], [2, 'Largest']]} />
      <Pick k="theme" label="Colours" opts={[['auto', 'Same as device'], ['light', 'Black on white'], ['dark', 'White on black']]} />
      <fieldset class="set"><legend>Voice</legend><div class="voice"><label class="sr" for="v">Voice</label><select id="v" value={s.voice} onChange={(e) => up({ voice: e.currentTarget.value })}><option value="">Device default</option>{voices.map((v) => <option value={v.voiceURI}>{v.name}</option>)}</select>
        <label>Speed <input type="range" min="0.6" max="2" step="0.1" value={s.rate} onChange={(e) => up({ rate: Number(e.currentTarget.value) })} /> <output>{s.rate}×</output></label></div></fieldset>
      <Pick k="code" label="Braille on new pages" opts={[[2, 'Unified English'], [1, 'Uncontracted'], ['us', 'American, before 2016']]} />
      <Pick k="coach" label="Speak camera directions" opts={[[true, 'On'], [false, 'Off']]} />
      <Pick k="autoShoot" label="Take the picture when it is sharp" opts={[[true, 'On'], [false, 'Off']]} />
      <fieldset class="set"><legend>Your pages</legend><p>Kept in this browser and never sent anywhere. Clearing the site's data removes them. <Confirm label="Delete everything" question="Delete every saved page?" yes="Delete all" onYes={() => clear().then(() => { localStorage.removeItem('bv-learn'); localStorage.removeItem('bv-card'); localStorage.removeItem('bv-draft'); say('Everything deleted'); })} /></p></fieldset></section></div>;
}
