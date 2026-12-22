// Draws the two computer-made sample pages, and shrinks the magazine photo.  npx tsx scripts/samples.ts [magazine.jpg]
import sharp from 'sharp';
import { loadLouis } from '../benchmark/lib';
import { drawPage, rng, wrapBraille } from '../src/engine/draw';
const L = loadLouis(), out = new URL('../public/samples/', import.meta.url).pathname;
const br = (paras: string[], w: number) => paras.flatMap((p) => wrapBraille(L.toBraille(p, 2).text, w));

async function shoot(name: string, front: string[], back: string[] | undefined, o: { shape: number; angle: number; tilt: number; blur: number; tint: number[]; desk: number[]; strength: number; vignette: number; seed: number }) {
  const g = drawPage(front, { pitch: 21, back, margin: 90, noise: 9, strength: o.strength, light: -2.35, seed: o.seed }), W = 2000, H = Math.round(W * o.shape), rand = rng(o.seed + 7), px = Buffer.alloc(W * H * 3);
  const s = g.w / (W * 0.88), c = Math.cos(o.angle), n = Math.sin(o.angle), ph = g.h;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    // perspective: the far edge of the page is a little narrower
    const k = 1 + o.tilt * (0.5 - y / H), dx = (x - W / 2) * k, dy = (y - H / 2) * k, X = (dx * c + dy * n) * s + g.w / 2, Y = (-dx * n + dy * c) * s + ph / 2;
    const i = (y * W + x) * 3, far = Math.hypot(x / W - 0.18, y / H - 0.1), li = 1.06 - far * o.vignette, inside = X > 4 && X < g.w - 4 && Y > 4 && Y < g.h - 4;
    let v: number;
    if (inside) { const xi = Math.min(g.w - 2, Math.floor(X)), yi = Math.floor(Y), fx = X - xi, fy = Y - yi; const q = (a: number, b: number) => (b < g.h ? g.data[b * g.w + a] : 205 + (rand() - 0.5) * 9); v = (q(xi, yi) * (1 - fx) + q(xi + 1, yi) * fx) * (1 - fy) + (q(xi, yi + 1) * (1 - fx) + q(xi + 1, yi + 1) * fx) * fy; for (let ch = 0; ch < 3; ch++) px[i + ch] = Math.max(0, Math.min(255, v * li * o.tint[ch])); }
    else { const d = Math.min(1, Math.max(0, Math.max(-X, X - g.w, -Y, Y - g.h)) / 30), gr = Math.sin(y * 0.021 + Math.sin(x * 0.004) * 3) * 5 + rand() * 6; for (let ch = 0; ch < 3; ch++) px[i + ch] = Math.max(0, (o.desk[ch] + gr) * li * (0.55 + 0.45 * d)); }
  }
  await sharp(px, { raw: { width: W, height: H, channels: 3 } }).blur(o.blur).jpeg({ quality: 82 }).toFile(out + name); console.log(name);
}
await shoot('letter.jpg', br(['Dear Dad,', 'Today we went to the science museum. I touched a real meteorite! It was heavier than my whole backpack.', 'Can we go back on Saturday at 10:30? I saved you the map.'], 30).concat('\u2800\u2800' + L.toBraille('Love, Maya', 2).text),
  br(['P.S. Things to bring: two sandwiches, my cane, and the blue notebook with my questions about space.', 'Grandma can come too, if she wants.'], 30), { shape: 0.62, angle: 0.02, tilt: 0.06, blur: 0.8, tint: [1.08, 1.07, 1.05], desk: [66, 52, 42], strength: 270, vignette: 0.28, seed: 3 });
await shoot('homework.jpg', br(['Maya, science, page 4', 'Why do we have seasons?', 'The Earth is tilted by about 23 degrees. In June the north leans toward the sun, so the light is stronger and the days are longer.', 'In December it leans away. That is why it is winter here and summer in Australia.', 'It is not because we are closer to the sun!'], 32), undefined,
  { shape: 0.82, angle: -0.085, tilt: 0.16, blur: 2.6, tint: [1.0, 0.99, 0.96], desk: [58, 64, 70], strength: 95, vignette: 0.75, seed: 11 });
// A hand-punched card with two mistakes in it: one dot missing, one too many. `CARD` in src/ui/Read.tsx says what it should be.
const card = br(['Happy birthday, Maya! You are ten today. Love, Dad'], 20).map((r) => [...r]), hit = (row: number, cell: number, dots: number) => { let n = -1; card[row] = card[row].map((c) => (c !== '\u2800' && ++n === cell ? String.fromCharCode(c.charCodeAt(0) ^ dots) : c)); };
hit(0, 2, 0b000001); hit(1, 3, 0b100000);
await shoot('card.jpg', card.map((r) => r.join('')), undefined, { shape: 0.62, angle: 0.05, tilt: 0.08, blur: 1.1, tint: [1.08, 1.03, 0.93], desk: [40, 52, 60], strength: 230, vignette: 0.35, seed: 5 });
for (const k of ['letter', 'homework', 'magazine', 'card']) { const m = await sharp(out + k + '.jpg').metadata(), w = m.width!, h = m.height!, s = w * 0.3; await sharp(out + k + '.jpg').extract({ left: Math.round(w * 0.3), top: Math.round(h * 0.3), width: Math.round(s), height: Math.round(s * 0.75) }).resize(216, 162).jpeg({ quality: 80 }).toFile(out + `thumb-${k}.jpg`); }
if (process.argv[2]) { await sharp(process.argv[2]).rotate().resize(3000, 3000, { fit: 'inside' }).jpeg({ quality: 80 }).toFile(out + 'magazine.jpg'); console.log('magazine'); }
