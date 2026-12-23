# Running BrailleVision

You need Node 22 or newer.

```sh
cd app
npm install
npm run dev        # http://localhost:5110
```

The camera needs `https` or `localhost`. To try it on a phone, publish it (below) and open the page there. "Choose a photo" works anywhere.

## Build and serve

```sh
npm run build      # writes app/dist, about 21 MB
npm run preview    # serves it on http://localhost:5110
```

`dist` is plain files with relative paths, so any static host works, in any subfolder. Offline mode is only in the built version.

## GitHub Pages

1. Push `main`.
2. Build the app (`cd app && npm run build`) and push the contents of `app/dist` to the `gh-pages` branch.
3. In the repository settings, open Pages and set the source to the `gh-pages` branch.

## Tests

```sh
npm test                          # reader, translation, editing, files, card check, learning, links
npx playwright install chromium   # once
npm run build && npm run test:e2e # keyboard use, accessibility rules, card check, learning, offline, privacy, layout
```

Set `CHROMIUM=/path/to/chrome` to use a browser you already have.

## Repeat the measurements

```sh
export BV_DATA=/some/folder/outside/the/repo
sh benchmark/fetch_data.sh
npx tsx benchmark/new.ts uploaded test dev      # 25 of the 50 phone photos
npx tsx benchmark/new.ts uploaded test locked   # the other 25
npx tsx benchmark/new.ts books val
npx tsx benchmark/new.ts handwritten val
npx tsx benchmark/results.ts                # updates the Accuracy page (also needs old_reads.json)
```

`benchmark/old_version.py` runs the May code on the same photos and writes `old_reads.json`. It needs Python with OpenCV and scikit-learn. `research/recheck_99_percent.py` repeats the check of the old 99% figure.

Two-sided scans: clone https://github.com/yeluo1994/DSBI into `$BV_DATA/dsbi/repo`, then `npx tsx benchmark/two_sides.ts 6 1`.
