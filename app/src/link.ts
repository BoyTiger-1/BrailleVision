import type { Code } from './engine/language';
/** A page as a link. Everything is in the part after "#", which browsers never send to a server. */
export interface Note { t: string; c: Code; b: string[] }
const pipe = async (d: BlobPart, s: CompressionStream | DecompressionStream) => new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(s)).arrayBuffer());
export async function pack(n: Note): Promise<string> {
  const z = await pipe(JSON.stringify({ ...n, b: n.b.map((r) => [...r].map((c) => String.fromCharCode(48 + Math.max(0, c.charCodeAt(0) - 0x2800))).join('')) }), new CompressionStream('deflate-raw'));
  let s = ''; for (const x of z) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export async function unpack(s: string): Promise<Note> {
  const raw = Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)), n = JSON.parse(new TextDecoder().decode(await pipe(raw, new DecompressionStream('deflate-raw')))) as Note;
  if (!Array.isArray(n.b)) throw new Error('not a page'); const c = n.c === 1 || n.c === 'us' ? n.c : 2;
  return { t: String(n.t).slice(0, 120), c, b: n.b.slice(0, 200).map((r) => [...String(r).slice(0, 60)].map((x) => String.fromCharCode(0x2800 + ((x.charCodeAt(0) - 48) & 63))).join('')) };
}
