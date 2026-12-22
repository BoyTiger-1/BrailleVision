# BrailleVision

Photograph a page of braille and get the English. It runs in the browser on your phone, and the photo stays there.

It is for the people around a braille reader who don't read braille themselves: a parent with a homework page, a teacher with a stack of it, a friend with a birthday card. You can read what they wrote, and you can write back.

![The start page: a sheet of embossed braille lit from one side, with yellow English labels under each word](docs/home-desktop.png)

## What it does

- Reads a whole page at once, including contracted braille, capitals, numbers and punctuation.
- Reads the back of a two-sided sheet from the same photo.
- Puts the English on the photo, under the dots it came from.
- Marks the words it isn't sure of. Tap one to see it enlarged in the photo, flip dots, or pick a likely alternative.
- Helps you hold the camera: closer, straighten up, too dark. It can say so out loud and take the picture by itself when the page is sharp.
- Reads the text aloud, shares it, prints it, or saves it as text or as a `.brf` braille file.
- Turns your reply into braille for an embosser, a printout at true size, or a slate (mirrored, so you can punch it from the back).
- Works offline after the first visit. Pages are saved on your device.

Do not use it for medicine, allergy, chemical or safety labels. One wrong dot turns a 1 into a 2.

## How well it reads

Measured on {{PHOTOS}} phone photos that people sent to a public braille service ({{CELLS}} cells, {{WORDS}} words). None were used for training.

| Whole photos | Words right | Cell F1 |
|---|---:|---:|
| May version | {{OLDW}} | {{OLDF}} |
| This version, all {{PHOTOS}} photos | {{ALLW}} | {{ALLF}} |
| This version, 25 photos kept out of tuning | {{LOCKW}} | {{LOCKF}} |
| This version, 25 photos used for tuning | {{DEVW}} | {{DEVF}} |

A word counts only if every dot in it is right. An earlier model was scored once on all the photos before I split them; every choice after that used only the tuning half. The photos are mostly Russian braille, so they measure dots, cells and words, but not the last step into English. That step is tested on text with known answers.

Two-sided pages: on flatbed scans of Chinese braille books it reads {{FRONTF}} of the front and {{BACKF}} of the back (cell F1). Those are scans, which are easier than phone photos.

Doubtful cells: it marks {{FLAGS}} of cells for checking, and those marks cover {{CAUGHT}} of the {{WRONG}} wrong cells it reported in the {{PHOTOS}} photos. The others look certain and aren't. Check anything that matters.

No blind reader or teacher has tested it yet.

### About the old "~99%"

The May README said the letter classifier was about 99% accurate. That was wrong in every way that matters to someone holding a page. {{RECHECK}} On real letters cut from the photos above it gets {{ONE}}. On whole photos it finds no complete word. Its letter table was also wrong for 13 of the 26 letters, and the sample generator used the same wrong table, so the samples always passed.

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
- ONNX Runtime Web, MIT. Word list from SCOWL. Atkinson Hyperlegible Next by the Braille Institute, OFL{{MAG}}

BrailleVision's own code is MIT. The two folders of single-letter pictures are the May training data, kept so the old number can be checked.
