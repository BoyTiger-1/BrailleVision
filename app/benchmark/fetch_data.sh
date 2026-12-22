#!/bin/sh
# Gets the labelled photos (Angelina Braille Images Dataset, CC BY 4.0) and the May version of this app.
# Usage: BV_DATA=/some/folder sh benchmark/fetch_data.sh   (then pass the same BV_DATA to the benchmarks)
set -e
D="${BV_DATA:?set BV_DATA to a folder outside the repo}"; mkdir -p "$D/angelina"
[ -d "$D/angelina/repo" ] || git clone --depth 1 https://github.com/IlyaOvodov/AngelinaDataset "$D/angelina/repo"
[ -d "$D/old" ] || git worktree add "$D/old" 03102f5
