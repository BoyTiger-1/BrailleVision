import { getSettings } from './store';
/** Reads words aloud, sentence by sentence (long utterances stall in some browsers), reporting the word being spoken. */
export class Speaker {
  private queue: { text: string; first: number; starts: number[] }[] = []; private i = 0; private stopped = true;
  constructor(private onWord: (i: number | null) => void, private onState: (s: 'idle' | 'speaking' | 'paused') => void) {}
  static available = typeof speechSynthesis !== 'undefined';
  play(words: string[], from = 0) {
    this.stop(); this.stopped = false; this.queue = []; let cur: string[] = [], first = from;
    const flush = (n: number) => { if (cur.length) { const starts: number[] = []; let p = 0; for (const w of cur) { starts.push(p); p += w.length + 1; } this.queue.push({ text: cur.join(' '), first, starts }); } cur = []; first = n; };
    for (let k = from; k < words.length; k++) { cur.push(words[k]); if (/[.!?:;]["\u201d')]*$/.test(words[k]) || cur.length > 30) flush(k + 1); }
    flush(words.length); this.i = 0; this.next();
  }
  private next() {
    if (this.stopped) return; const q = this.queue[this.i];
    if (!q) { this.stop(); return; }
    const s = getSettings(), u = new SpeechSynthesisUtterance(q.text); u.rate = s.rate; u.lang = 'en'; const v = speechSynthesis.getVoices().find((x) => x.voiceURI === s.voice); if (v) { u.voice = v; u.lang = v.lang; }
    u.onstart = () => this.onWord(q.first);
    u.onboundary = (e) => { let k = 0; while (k + 1 < q.starts.length && q.starts[k + 1] <= e.charIndex) k++; this.onWord(q.first + k); };
    u.onend = () => { if (!this.stopped) { this.i++; this.next(); } }; u.onerror = () => this.stop();
    this.onState('speaking'); speechSynthesis.speak(u);
  }
  pause() { speechSynthesis.pause(); this.onState('paused'); }
  resume() { speechSynthesis.resume(); this.onState('speaking'); }
  stop() { this.stopped = true; if (Speaker.available) speechSynthesis.cancel(); this.onWord(null); this.onState('idle'); }
}
