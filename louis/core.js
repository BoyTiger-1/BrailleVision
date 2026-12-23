/* Thin wrapper around the unmodified liblouis build in liblouis.js (LGPL-2.1-or-later).
   Swap that file or the tables/ folder for another liblouis build and this keeps working.
   Works as a classic worker script and in Node (see benchmark/). */
(function (root) {
  const TABLES = ['en-ueb-g2.ctb', 'en-ueb-g1.ctb', 'en-ueb-chardefs.uti', 'en-ueb-math.ctb', 'braille-patterns.cti',
    'latinLetterDef6Dots.uti', 'latinUppercaseComp6.uti', 'spaces.uti', 'text_nabcc.dis', 'unicode.dis',
    'en-us-g2.ctb', 'en-us-g1.ctb', 'en-chardefs.cti', 'en-us-compbrl.uti', 'en-us-emphasis.uti', 'litdigits6Dots.uti', 'loweredDigits6Dots.uti'];
  const LIST = { 1: 'unicode.dis,en-ueb-g1.ctb', 2: 'unicode.dis,en-ueb-g2.ctb', us: 'unicode.dis,en-us-g2.ctb' };

  function create(build, files) {
    const M = build;
    for (const name of TABLES) M.FS.createDataFile('/', name, new TextEncoder().encode(files[name]), true, false, false);
    M.ccall('lou_setLogLevel', null, ['number'], [40000]);

    // Both directions share a signature. pos[i] = index in the input that output character i came from.
    function run(fn, grade, text) {
      const chars = Array.from(text, (c) => c.codePointAt(0));
      const n = chars.length;
      if (!n) return { text: '', from: [] };
      const cap = n * 12 + 64;
      const size = 4 * (n + 1 + cap + cap + n + 1 + 2) + 64;
      const base = M._malloc(size);
      const inb = base, out = inb + 4 * (n + 1), outPos = out + 4 * cap, inPos = outPos + 4 * (n + 1), li = inPos + 4 * cap, lo = li + 4;
      M.HEAP32.fill(0, base >> 2, (base + size) >> 2);
      chars.forEach((c, i) => { M.HEAPU32[(inb >> 2) + i] = c; });
      M.setValue(li, n, 'i32'); M.setValue(lo, cap, 'i32');
      const ok = M.ccall(fn, 'number', ['string', ...Array(10).fill('number')],
        [LIST[grade], inb, li, out, lo, 0, 0, outPos, inPos, 0, 0]);
      const len = M.getValue(lo, 'i32');
      const res = ok ? {
        text: Array.from(M.HEAPU32.subarray(out >> 2, (out >> 2) + len), (c) => String.fromCodePoint(c)).join(''),
        from: Array.from(M.HEAP32.subarray(inPos >> 2, (inPos >> 2) + len)),
      } : null;
      M._free(base);
      if (!res) throw new Error('liblouis could not translate this text');
      return res;
    }
    return {
      version: M.ccall('lou_version', 'string', [], []),
      toBraille: (text, grade) => run('lou_translate', grade, text),
      toEnglish: (cells, grade) => run('lou_backTranslate', grade, cells),
    };
  }
  root.LouisCore = { TABLES, create };
  if (typeof module !== 'undefined') module.exports = root.LouisCore;
})(typeof self !== 'undefined' ? self : globalThis);
