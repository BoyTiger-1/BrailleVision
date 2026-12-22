# Patch notes

## 3.0, December 2026

Everything here was done since 21 December. Starting point: [03102f5](https://github.com/BoyTiger-1/BrailleVision/commit/03102f5), 31 May 2026.

**If you used the May version, don't trust what it told you.** It had 13 of the 26 letters wrong. Correct braille for "mom" came back as "ioi", at 100% confidence.

### New

- Reads whole pages. The May version handled one word, sometimes.
- Reads contracted braille, which is what most books and school papers use. Also capitals, numbers, punctuation and the older American code.
- Reads the back of a two-sided sheet from the same photo.
- Shows the English on the photo itself, under each word.
- Marks doubtful words. Open one to compare it with the photo, change dots with a tap or keys 1 to 6, or pick a suggestion. Undo works.
- The camera tells you to move closer, straighten up or add light, and can take the picture when it's sharp.
- Write back: type a reply, get braille for an embosser or a printer. It reads its own braille back and tells you if the words changed.
- Punch a card by hand. The app shows every hole, mirrored for a slate, and can talk you through it. Photograph the finished card and it names each wrong dot: "Line 2, cell 8. Press dot 2 flat with a fingernail."
- Learn from a page someone wrote to you. It teaches one sign at a time, asks again later, and lights up the words you can now read.
- Print to follow along: the English under every braille line.
- Send a page as a link. The whole page is inside the link, so no server has it.
- A lamp you can drag, on the Read page, to see why a flash ruins a braille photo. The number of cells is the real reader's.
- A library of your pages, with search. Several photos can be one document.
- Read aloud, share, print, save as text or `.brf`.
- Works with no connection after the first visit.

### Changed

- Your photos stay on your device. The May version sent every one to a server.
- No server at all, so no more waiting for it to wake up.
- New design, black, white and yellow, with large type and a dark mode. Every screen works from the keyboard, and buttons and results have screen reader labels.
- Upside-down and sideways photos turn themselves the right way up.

### Fixed

- All 26 letters.
- Spaces between words. There were none.
- Lines stay separate. A full page used to collapse into one string.
- The number sign and capital sign.
- Confidence means something now. It used to say 98% on nonsense.

### Corrected

- We said "~99% accurate". That came from practice pictures that were nearly copies of each other. On 50 real photos the May version got none of 2,380 words right. This version gets 2,191 (92.1%). [How that was measured](README.md#how-well-it-reads).

### Still wrong or missing

- Flash photos, faint dots and thin paper with strong dots on the back still cause mistakes, and some wrong words are not marked.
- English only. Other languages come out as cells, not words. Maths and music are not translated.
- Pages that curve into a book's spine go wrong near the spine.
- The card check has only seen computer-drawn cards so far.
- Embossed pictures and tables are read as if they were text.
- Not tested yet by blind readers, or with VoiceOver and TalkBack on a real phone.

### Removed

- The Python server, the old pages and the old classifier. They are still at 03102f5.
