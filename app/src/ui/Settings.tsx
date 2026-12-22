import { useEffect, useState } from 'preact/hooks';
import { clear } from 'idb-keyval';
import { getSettings, putSettings, type Settings } from '../store';
import { Confirm, say, useTitle } from './kit';
export function SettingsPage() {
  useTitle('Settings'); const [s, set] = useState(getSettings), [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]), up = (p: Partial<Settings>) => { const n = { ...s, ...p }; set(n); putSettings(n); };
  useEffect(() => { if (typeof speechSynthesis === 'undefined') return; const f = () => setVoices(speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'))); f(); speechSynthesis.addEventListener('voiceschanged', f); return () => speechSynthesis.removeEventListener('voiceschanged', f); }, []);
  const Pick = <K extends keyof Settings>({ k, label, opts }: { k: K; label: string; opts: [Settings[K], string][] }) => <fieldset class="set"><legend>{label}</legend><div class="seg">{opts.map(([v, t]) => <button aria-pressed={s[k] === v} onClick={() => up({ [k]: v } as Partial<Settings>)}>{t}</button>)}</div></fieldset>;
  return <div class="settings"><div class="pagehead"><h1>Settings</h1></div>
    <Pick k="theme" label="Colours" opts={[['auto', 'Same as device'], ['light', 'Black on white'], ['dark', 'White on black']]} />
    <Pick k="size" label="Size of the reading" opts={[[1, 'Normal'], [1.25, 'Large'], [1.5, 'Larger'], [2, 'Largest']]} />
    <Pick k="code" label="Braille on new pages" opts={[[2, 'Unified English'], [1, 'Uncontracted'], ['us', 'American, before 2016']]} />
    <Pick k="coach" label="Speak camera directions" opts={[[true, 'On'], [false, 'Off']]} />
    <Pick k="autoShoot" label="Take the picture when it is sharp" opts={[[true, 'On'], [false, 'Off']]} />
    <fieldset class="set"><legend>Reading voice</legend><div class="voice"><label class="sr" for="v">Voice</label><select id="v" value={s.voice} onChange={(e) => up({ voice: e.currentTarget.value })}><option value="">Device default</option>{voices.map((v) => <option value={v.voiceURI}>{v.name}</option>)}</select>
      <label>Speed <input type="range" min="0.6" max="2" step="0.1" value={s.rate} onChange={(e) => up({ rate: Number(e.currentTarget.value) })} /> <output>{s.rate}×</output></label></div></fieldset>
    <fieldset class="set"><legend>Your pages</legend><p>Photos and text are stored in this browser and are never sent anywhere. Clearing the browser’s site data removes them. <Confirm label="Delete everything" question="Delete every saved page?" yes="Delete all" onYes={() => clear().then(() => say('Everything deleted'))} /></p></fieldset></div>;
}
