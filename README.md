# BrailleVision

Photograph a page of braille and get the English. It runs in the browser on your phone, and the photo stays there.

It is for the people around a braille reader who don't read braille themselves: a parent with a homework page, a teacher with a stack of it, a friend with a birthday card. You can read what they wrote, and you can write back.

![The start page: a sheet of embossed braille lit from one side, with yellow English labels under each word](docs/home-desktop.png)

## What it does

![A photo of a birthday card with two cells marked, and advice on how to fix each one](docs/check-desktop.png)

- Reads a whole page at once, including contracted braille, capitals, numbers and punctuation.
- Reads the back of a two-sided sheet from the same photo.
- Puts the English on the photo, under the dots it came from.
- Marks the words it isn't sure of. Tap one to see it enlarged in the photo, flip dots, or pick a likely alternative.
- Helps you hold the camera: closer, straighten up, too dark. It can say so out loud and take the picture by itself when the page is sharp.
- Reads the text aloud, shares it, prints it, or saves it as text or as a `.brf` braille file.
- Turns your reply into braille for an embosser, a printout at true size, or a link that shows it in braille and in print.
- Walks you through punching a card by hand, one hole at a time, mirrored the way a slate needs it. Then it checks a photo of the finished card and names each wrong dot.
- Teaches you the braille on a page someone wrote to you, a sign at a time. The words you can now read light up on their page.
- Prints a page with the English under every braille line, so you can follow along while they read to you.
- Works offline after the first visit. Pages are saved on your device.

Do not use it for medicine, allergy, chemical or safety labels. One wrong dot turns a 1 into a 2.

## Before and after

This project started in May 2026 and was picked up again for Checkpoint: Unfinished Business (21 to 27 December 2026).

| | Before: [03102f5](https://github.com/BoyTiger-1/BrailleVision/commit/03102f5), 31 May | After, this week |
|---|---|---|
| Reads | One word at a time, letters only, 13 of 26 letters wrong | Whole pages, contracted braille, numbers, punctuation, both sides |
| Words right on 50 real photos | 0 of 2,380 | 2,191 of 2,380 |
| Your photo | Uploaded to a server | Stays on the phone |
| When unsure | Said 98% | Marks the word so you can fix it |
| Other direction | Nothing | Write, punch, check, print, send |
| Learning | Nothing | Practice from your own pages |

Kept from before: the name, the idea, and the two folders of letter pictures (used only to recheck the old number). All the code in `app/` and `research/` is from this week. [PATCH_NOTES.md](PATCH_NOTES.md) has the full list, and [docs/before](docs/before) has pictures of the old version.

## How well it reads

Measured on 50 phone photos that people sent to a public braille service (13,013 cells, 2,380 words). None were used for training. The worst photo, lit by a flash, came out 32 of 67.

| Whole photos | Words right | Cell F1 |
|---|---:|---:|
| May version | 0% | 0.04% |
| This version, all 50 photos | 92.1% | 97.6% |
| This version, 25 photos kept out of tuning | 93.0% | 97.9% |
| This version, 25 photos used for tuning | 91.2% | 97.2% |

![Test photo with each cell the app read drawn on it, black for right and yellow for wrong](docs/accuracy-desktop.png)

A word counts only if every dot in it is right. An earlier model was scored once on all the photos before I split them; every choice after that used only the tuning half. The photos are mostly Russian braille, so they measure dots, cells and words, but not the last step into English. That step is tested on text with known answers.

Two-sided pages: on flatbed scans of Chinese braille books it reads 99.1% of the front and 99.1% of the back (cell F1). Those are scans, which are easier than phone photos.

Doubtful cells: it marks 4.5% of cells for checking, and those marks cover 219 of the 295 wrong cells it reported in the 50 photos. The others look certain and aren't. Check anything that matters.

The biggest English photo I could test is a curved book page (it's in the samples). It reads the middle of the lines well and gets the part near the spine wrong. Two full facing pages in one photo mostly fail, so photograph one page at a time.

The card check has been tried only on computer-drawn cards, not on one punched with a real slate. No blind reader or teacher has tested any of it yet.

### About the old "~99%"

The May README said the letter classifier was about 99% accurate. That was wrong in every way that matters to someone holding a page. I repeated the test: 98.7%, as published. But every photo of a letter was an edited copy of one original picture, and copies sat on both the training and the testing side. Trained on the drawn alphabet and tested on the photo set, the same method gets 26%. The other way round it gets 4%, which is guessing. On real letters cut from the photos above it gets 37%. On whole photos it finds no complete word. Its letter table was also wrong for 13 of the 26 letters, and the sample generator used the same wrong table, so the samples always passed.

## Run it

```sh
cd app
npm install
npm run dev      # http://localhost:5110
```

[RUN.md](RUN.md) has the build, tests, benchmark and GitHub Pages steps.

## How it works

1. A small neural network (640,000 weights, 2.6 MB) looks at the photo after its lighting has been evened out. For each point it says whether a cell is centred there, which of the six dots are raised, and which way the cell leans.
2. The app tries a few zoom levels, picks the one where cells are the right size, and works out which way up the page is.
3. Cells are chained into lines, following curved paper, then split into words and paragraphs.
4. [liblouis](https://liblouis.io) turns the cells into English. This is the same translator many screen readers and braille displays use.
5. Words with a shaky cell are marked. Suggestions come from flipping the least certain dots and keeping real words.

For the back of a sheet, the photo is mirrored and its light and dark swapped: a dent seen from the front is a bump seen from behind.

The network was trained for this project on the training half of the Angelina dataset plus computer-drawn pages. The script is [research/train_cellnet.py](research/train_cellnet.py).

## Credits

- Photos for training and testing: [Angelina Braille Images Dataset](https://github.com/IlyaOvodov/AngelinaDataset) by Ilya Ovodov, CC BY 4.0
- Two-sided scans, for measuring only: [DSBI](https://github.com/yeluo1994/DSBI)
- Braille translation: liblouis 3.40, LGPL 2.1 or later, kept as separate files in `app/public/louis` so it can be replaced
- ONNX Runtime Web, MIT. Word list from SCOWL. Atkinson Hyperlegible Next by the Braille Institute, OFL
- Sample book page: [photo by Econterms](https://commons.wikimedia.org/wiki/File:Braille_magazine_example_pages.jpeg), cropped, CC BY-SA 4.0. The letter, homework and card samples are drawn by [a script](app/scripts/samples.ts)

BrailleVision's own code is MIT. The two folders of single-letter pictures are the May training data, kept so the old number can be checked.
