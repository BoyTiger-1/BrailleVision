// Builds public/words.json from SCOWL (via the wordlist-english package): common words first.
import fs from 'node:fs';
import list from 'wordlist-english';
const keep = (w) => /^[a-z']+$/i.test(w) && (w.length > 1 || /^[aio]$/i.test(w));
const get = (n) => [...new Set(['english', 'english/american', 'english/british'].flatMap((d) => list[`${d}/${n}`] ?? []))].filter(keep);
const names = 'Aiden Alex Amelia Amy Anna Ava Ben Charlie Chloe Daniel David Ella Emily Emma Ethan Eva Grace Hannah Isla Jack Jacob James Kate Leo Liam Lily Lucas Lucy Maria Mason Maya Max Mia Noah Nora Oliver Olivia Owen Priya Ronit Ruby Ryan Sam Sarah Sofia Sophia Theo Tom Will Zoe'.toLowerCase().split(' ');
const seen = new Set(), out = [[10], [20], [35], [40, 50]].map((ls, i) => [...ls.flatMap(get), ...(i === 1 ? names : [])].filter((w) => { const k = w.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).map((w) => w.toLowerCase()));
fs.writeFileSync(new URL('../public/words.json', import.meta.url), JSON.stringify(out));
console.log(out.map((l) => l.length));
