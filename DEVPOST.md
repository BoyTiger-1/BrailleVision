# Devpost submission

Fields to paste. Lines in [square brackets] are for Ronit to confirm or fill in.

**Name:** BrailleVision

**Tagline:** Photograph a page of braille and read it in English. It runs on your phone, marks the words it isn't sure of, and helps you write back.

## What it is and who it's for

BrailleVision reads a photo of a braille page and gives you the English. It's for people who live or work with a braille reader but can't read braille: parents, teachers, classmates, friends. They get homework, notes and cards they can't read, and have no easy way to answer.

You photograph the page. A few seconds later you have the text, with doubtful words marked so you can check them against the photo. You can hear it, share it, print it, or type a reply and get braille back. The photo never leaves your device.

## Where it was at kickoff

Starting point: https://github.com/BoyTiger-1/BrailleVision/commit/03102f5 (31 May 2026).

It was a website with a Python server that looked finished. It wasn't. When I ran it again this week:

- Correct braille for "mom" came back as "ioi", with 100% confidence. The letter table was wrong for 13 of 26 letters. My sample generator used the same table, so my samples always passed.
- On 50 real phone photos it got none of 2,380 words right.
- It couldn't read contracted braille, which is what most braille books and school papers use.
- Every photo was uploaded, and the free server didn't answer within a minute when I tried it.

[Why you stopped, in your own words. The last commit was 31 May, a redesign and a README polish. For example: "It passed my own samples, so I thought it was done."]

## Inspiration

[Your own reason goes here, if there is one. Otherwise:] A child can hand in homework their own parent can't read. I wanted something they could open on the phone they already have, that doesn't send a child's work to a server.

## Before and after, in short

Before (03102f5): a page and a Python server that read single words with a wrong letter table.
New this week: all of the reader, the app, writing back, punching and checking a card, learning, offline use, and the tests. Kept: the name, the idea, and the old letter pictures, used only to recheck the old number.

## What it does

It reads whole pages of contracted or uncontracted braille with capitals, numbers and punctuation. If the sheet has writing on both sides, it reads the back from the same photo. It turns sideways and upside-down photos the right way up. The camera view coaches you ("move closer", "add light from one side") and takes the picture when the page is sharp.

Every word it doubts is marked. Tap one to see it enlarged with a ring on every dot it found, change dots, or choose a suggestion.

Then there are three things for people who don't read braille yet:

- **Make a braille card by hand and know it's right.** Type a message. The app shows you each hole to punch, mirrored the way a slate needs. When you're done, photograph the card and it says what to fix, like "Line 1, cell 3. A cell is missing here. It should be dot 1."
- **Learn from a page they wrote.** It teaches the signs that page uses, a sign at a time. As you learn, the words you can read light up on the photo.
- **Follow along.** Print the page with English under every braille line and sit next to them while they read it.

You can also send a page as a link, print a reply at true size, or save it for an embosser.

## How it was built

The reader is a small neural network trained this week on photos from the Angelina Braille Images Dataset (CC BY 4.0) and computer-drawn pages with fake lighting, creases, tilts and dots showing through. It has 640,000 weights and runs in the browser with ONNX Runtime Web. TypeScript code finds the right zoom, chains cells into lines and works out words. liblouis does the braille translation. The app is Preact, and the lit sheet on most screens is WebGL drawing real contracted braille.

Reading the back came from a simple fact: a dent seen from the front is a bump seen from behind. So the app mirrors the photo, swaps light and dark, and runs the same network.

## Challenges

The worst one was my own number. The May README said "~99%". I repeated the test: 98.7%, as published. But every photo of a letter was an edited copy of one original picture, and copies sat on both the training and the testing side. Trained on the drawn alphabet and tested on the photo set, the same method gets 26%. The other way round it gets 4%, which is guessing. So the first job was a fair test: 50 photos from strangers, scored the same way for both versions.

Then the new version had its own version of that problem. My first benchmark skipped a step the real app takes. When I made it run exactly what users run, one photo dropped from 100% to 1%, because the app had picked the dots on the back. I'd never have seen that otherwise.

## Accomplishments

On the same 50 photos, words read correctly went from none to 2,191 of 2,380 (92.1%). On the 25 photos I kept out of all tuning, it's 93.0%. On scans of two-sided pages it reads 99.1% of the back (cell F1).

It works offline and sends nothing anywhere. The main steps work with only a keyboard, and every screen passes automatic accessibility checks in light and dark. The tests cover all of that.

## What I learned

Test with data you didn't make. My samples and my mistakes came from the same table, so they agreed with each other.

Also, an app that says "check this word" is more use than one that sounds sure.

## What's next, with another week

1. Sit down with braille readers and a teacher of blind students, and watch them use it. Nobody outside has tried it yet.
2. Try it with VoiceOver and TalkBack on real phones.
3. Collect English photos with permission. The test photos are mostly Russian, so the step into English is only tested on text with known answers.
4. Punch cards on a real slate and check them. So far that has only been tried on computer-drawn cards.
5. Flash photos and faint dots, where most mistakes still are.

## Built with

typescript, preact, vite, onnx-runtime-web, pytorch, liblouis, webgl, webassembly, indexeddb, service-worker, web-speech-api, playwright, vitest

## Links

- Try it: [GitHub Pages link once published, probably https://boytiger-1.github.io/BrailleVision/]
- Code: https://github.com/BoyTiger-1/BrailleVision
- Starting point: https://github.com/BoyTiger-1/BrailleVision/commit/03102f5
- Patch notes: https://github.com/BoyTiger-1/BrailleVision/blob/main/PATCH_NOTES.md
- Lineage report: [**PLACEHOLDER, NOT RUN YET.** Ronit decides whether to run `npx uselineage --since 2026-12-21T19:00+07:00`. It reads local AI session logs and uploads a summary. The rules ask for this link.]
- Video: [link]

## AI disclosure

Claude Code (Anthropic) wrote most of this week's code, training script and text under Ronit's direction. The braille-reading network was trained for this project and is not a hosted AI service. [Add any other tools you used.]

## Do not use for safety

BrailleVision makes mistakes. Do not use it for medicine, allergy, chemical or warning labels.
