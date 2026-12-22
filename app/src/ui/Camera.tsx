import { useEffect, useRef, useState } from 'preact/hooks';
import { engine } from '../engine/client';
import type { Glance } from '../engine/worker';
import { getSettings } from '../store';

/** Turn a quick look at the picture into one instruction. The most useful one wins. */
export function advice(g: Glance, shortSide: number): { text: string; good: boolean } {
  if (g.light < 45) return { text: 'Too dark. Turn on a lamp beside the page.', good: false };
  if (g.cells < 4) return { text: 'Looking for braille. Point the camera at the page.', good: false };
  if (g.width * shortSide < 13) return { text: 'Move closer.', good: false };
  if (g.cut) return { text: 'Move back a little. Some braille is outside the picture.', good: false };
  if (Math.abs(g.tilt) > 14) return { text: `Turn the phone a little to the ${g.tilt > 0 ? 'right' : 'left'}.`, good: false };
  if (g.sure < 0.72) return { text: 'Hold still, and let light fall across the page from one side.', good: false };
  return { text: `${g.cells} cells in view. Hold still.`, good: true };
}

export function Camera({ onPhoto, onClose }: { onPhoto: (b: Blob) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null), [tip, setTip] = useState('Starting the camera'), [good, setGood] = useState(false), [error, setError] = useState(''), [auto, setAuto] = useState(getSettings().autoShoot);
  const autoRef = useRef(auto); autoRef.current = auto; const stop = useRef(() => {}), done = useRef(false), shutter = useRef<HTMLButtonElement>(null);

  async function shoot() {
    if (done.current) return; const v = video.current!; if (!v.videoWidth) return; done.current = true; setTip('Taking the picture');
    try {
      const track = (v.srcObject as MediaStream).getVideoTracks()[0]; const IC = (window as unknown as { ImageCapture?: new (t: MediaStreamTrack) => { takePhoto(): Promise<Blob> } }).ImageCapture;
      let b: Blob | null = null;
      if (IC) b = await Promise.race([new IC(track).takePhoto().catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 2500))]);
      if (!b) { const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d')!.drawImage(v, 0, 0); b = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.92)); }
      stop.current(); if (b) onPhoto(b);
    } catch { done.current = false; setTip('That did not work. Try again.'); }
  }
  useEffect(() => {
    let live = true, timer = 0, stream: MediaStream | null = null, steady = 0, last = '';
    stop.current = () => { live = false; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
    const talk = (s: string) => { if (s === last) return; last = s; setTip(s); if (getSettings().coach && typeof speechSynthesis !== 'undefined') { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(s)); } };
    const c = document.createElement('canvas'), look = async () => {
      if (!live) return; const v = video.current;
      if (v?.videoWidth) {
        const s = 960 / Math.max(v.videoWidth, v.videoHeight); c.width = Math.round(v.videoWidth * s); c.height = Math.round(v.videoHeight * s);
        const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(v, 0, 0, c.width, c.height); const d = x.getImageData(0, 0, c.width, c.height);
        try { const g = await engine.glance({ data: d.data.buffer as ArrayBuffer, w: c.width, h: c.height }); if (!live) return; const a = advice(g, Math.min(v.videoWidth, v.videoHeight)); setGood(a.good); steady = a.good ? steady + 1 : 0; talk(a.good ? 'Good. Hold still.' : a.text); if (steady >= 3 && autoRef.current) { shoot(); return; } }
        catch (e) { setError((e as Error).message); return; }
      }
      timer = window.setTimeout(look, 250);
    };
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser cannot open the camera here. Take a photo with your camera app and choose it instead.');
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } } });
        if (!live) { stream.getTracks().forEach((t) => t.stop()); return; }
        video.current!.srcObject = stream; await video.current!.play(); shutter.current?.focus(); look();
      } catch (e) { const n = (e as Error).name; setError(n === 'NotAllowedError' ? 'The camera is blocked for this site. Allow it in the browser’s site settings, or choose a photo instead.' : n === 'NotFoundError' ? 'No camera found on this device. Choose a photo instead.' : (e as Error).message); }
    })();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { stop.current(); onClose(); } }; addEventListener('keydown', esc);
    return () => { removeEventListener('keydown', esc); stop.current(); if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); };
  }, []);
  return <div class="camera"><h1 class="sr">Camera</h1>
    <video ref={video} playsInline muted aria-label="Camera picture" />
    <div class={`tip${good ? ' good' : ''}`}><p role="status" aria-live="polite">{error || tip}</p></div>
    <div class="shoot"><button class="btn" onClick={() => { stop.current(); onClose(); }}>Close</button>
      {!error && <button ref={shutter} class="shutter" onClick={shoot} aria-label="Take the picture" />}
      {!error && <label class="switch"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.currentTarget.checked)} /><span>Take it for me</span></label>}</div>
  </div>;
}
