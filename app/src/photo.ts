import type { Pixels } from './engine/worker';

const MAX = 3000;
/** Decode a photo with its rotation applied, and scale very large ones down. */
export async function openPhoto(file: Blob): Promise<HTMLCanvasElement> {
  let img: ImageBitmap | HTMLImageElement;
  try { img = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch {
    img = new Image(); const url = URL.createObjectURL(file); img.src = url;
    try { await img.decode(); } catch { throw new Error('This file could not be opened as a picture. Try a JPG or PNG. On an iPhone, HEIC photos open in Safari but not in every browser.'); } finally { URL.revokeObjectURL(url); }
  }
  const s = Math.min(1, MAX / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
  const x = c.getContext('2d', { willReadFrequently: true })!; x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  return c;
}
export function pixels(c: HTMLCanvasElement): Pixels { const d = c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height); return { data: d.data.buffer as ArrayBuffer, w: c.width, h: c.height }; }
export const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Could not save the photo'))), 'image/jpeg', 0.88));
