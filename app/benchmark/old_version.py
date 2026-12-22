"""Score the May 2026 version of BrailleVision (commit 03102f5) on the same photos as new.ts.

usage: python old_version.py <checkout of 03102f5> <AngelinaDataset clone> <gt.json from gt.ts>

It is scored three ways, from hardest to kindest:
  page   the photo as taken
  line   one straight line of braille at a time, cropped and levelled for it
  cell   one letter at a time, cropped around the label, through its own ML classifier
"""
import json, sys
from pathlib import Path
import cv2, numpy as np
old, gt = Path(sys.argv[1]), json.load(open(sys.argv[2]))
sys.path.insert(0, str(old / "backend"))
from braille.classifier import load_model, predict_cell
from braille.detector import _cell_groups_to_braille, _estimate_pitch, _group_dots_into_cells, _pick_best_dots
bundle = load_model(old / "models/braille_classifier.pkl")

# Real English braille letters (dots as bit masks), to grade the classifier's answers.
L = dict(zip("abcdefghijklmnopqrstuvwxyz", [1, 3, 9, 25, 17, 11, 27, 19, 10, 26, 5, 7, 13, 29, 21, 15, 31, 23, 14, 30, 37, 39, 58, 45, 61, 53]))
INV = {v: k for k, v in L.items()}

def read(gray):
    """Exactly the steps in detect_braille_ml, but keeping the dot patterns so its wrong letter table is not held against it."""
    dots = _pick_best_dots(gray)
    if len(dots) < 2: return []
    pitch = _estimate_pitch(dots); groups = _group_dots_into_cells(dots); cells = _cell_groups_to_braille(groups, pitch)
    return [dict(x=float(np.mean([d.x for d in g])), y=float((min(d.y for d in g) + max(d.y for d in g)) / 2), dots=c.pattern) for g, c in zip(groups, cells)]

def lev(a, b):
    p = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        q = [i]
        for j, y in enumerate(b, 1): q.append(min(p[j] + 1, q[-1] + 1, p[j - 1] + (x != y)))
        p = q
    return p[-1]

out = {}; T = dict(line_edits=0, line_cells=0, line_exact=0, lines=0, words=0, words_right=0, cell_right=0, cell_n=0)
for pg in gt:
    im = cv2.imread(pg["file"]); g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY); h, w = g.shape; C = pg["cells"]
    r = dict(page=read(g)); r["text_len"] = len(r["page"])
    for ids in pg["lines"]:
        cs = [C[i] for i in ids]
        if len(cs) < 2: continue
        x, y = np.array([c["x"] for c in cs]), np.array([c["y"] for c in cs]); m = np.polyfit(x, y, 1)[0] if len(cs) > 2 else 0
        M = cv2.getRotationMatrix2D((float(x.mean()), float(y.mean())), float(np.degrees(np.arctan(m))), 1)
        R = cv2.warpAffine(im, M, (w, h), borderMode=cv2.BORDER_REPLICATE); q = np.c_[x, y, np.ones(len(x))] @ M.T
        H, W = np.median([c["h"] for c in cs]), np.median([c["w"] for c in cs])
        a, b, c0, d = [int(v) for v in (max(0, q[:, 0].min() - W * 1.2), q[:, 0].max() + W * 1.2, max(0, q[:, 1].min() - H * .75), q[:, 1].max() + H * .75)]
        crop = R[c0:d, a:b]
        if min(crop.shape[:2]) < 8: continue
        crop = cv2.resize(crop, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
        got = [c["dots"] for c in read(cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY))]; want = [c["dots"] for c in cs]
        e = lev(want, got); T["line_edits"] += min(e, len(want)); T["line_cells"] += len(want); T["lines"] += 1; T["line_exact"] += e == 0
    for k, c in enumerate(C):
        if c["dots"] in INV and k % 4 == 0:
            a, b, c0, d = [int(v) for v in (max(0, c["x"] - c["w"] * .6), c["x"] + c["w"] * .6, max(0, c["y"] - c["h"] * .6), c["y"] + c["h"] * .6)]
            crop = im[c0:d, a:b]
            if min(crop.shape[:2]) < 5: continue
            T["cell_n"] += 1; T["cell_right"] += predict_cell(crop, bundle)[0].lower() == INV[c["dots"]]
    out[pg["name"]] = r
T["line_cell_accuracy"] = 1 - T["line_edits"] / T["line_cells"]; T["cell_accuracy"] = T["cell_right"] / T["cell_n"]
print(json.dumps(T, indent=1)); json.dump(dict(total=T, pages=out), open(Path(sys.argv[2]).with_name("old_reads.json"), "w"))
