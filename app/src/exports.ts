/** Braille ASCII, the character set of .brf files that embossers and braille displays read. Index = dot bit mask. */
const BRF = ' A1B\'K2L@CIF/MSP"E3H9O6R^DJG>NTQ,*5<-U8V.%[$+X!&;:4\\0Z7(_?W]#Y)=';
export const toBrf = (u: string) => [...u].map((c) => { const d = c.charCodeAt(0) - 0x2800; return d >= 0 && d < 64 ? BRF[d] : c === '\n' ? '\r\n' : c === '\f' ? '\f' : ' '; }).join('');
export const fromBrf = (s: string) => [...s.toUpperCase()].map((c) => { const i = BRF.indexOf(c); return i >= 0 ? String.fromCharCode(0x2800 + i) : c; }).join('');

export function download(name: string, text: string, type = 'text/plain') {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export const fileName = (t: string) => (t.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 50) || 'braille').toLowerCase();
export async function share(title: string, text: string): Promise<'shared' | 'copied' | 'cancelled'> {
  if (navigator.share) { try { await navigator.share({ title, text }); return 'shared'; } catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled'; } }
  await navigator.clipboard.writeText(text); return 'copied';
}
