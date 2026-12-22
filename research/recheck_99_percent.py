"""Where did "~99% on held-out practice data" come from?

Retrains the May 2026 classifier with its own code and hyperparameters and changes only
how the test images are held out. Runs on a private Kaggle CPU kernel; prints one line per test.
"""
import hashlib, subprocess, sys, time
from pathlib import Path
R = Path("/tmp/bv")
if not R.exists(): subprocess.run(["git", "clone", "-q", "https://github.com/BoyTiger-1/BrailleVision.git", str(R)], check=True)
subprocess.run(["git", "-C", str(R), "checkout", "-q", "03102f5"], check=True)
sys.path.insert(0, str(R / "scripts"))
import numpy as np, train_model as T
from sklearn.model_selection import train_test_split
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

rng = np.random.default_rng(42)
def expand(items, k):
    X, y = [], []
    for lab, im in items:
        X.append(T.preprocess_cell(im, 50)); y.append(lab)
        for _ in range(k): X.append(T.preprocess_cell(T.augment(im, rng), 50)); y.append(lab)
    return np.stack(X), np.array([ord(l) - 65 for l in y])
def fit(X, y):
    m = make_pipeline(StandardScaler(), MLPClassifier((1024, 512, 256), alpha=1e-4, batch_size=128, learning_rate="adaptive", max_iter=100,
                      early_stopping=True, validation_fraction=.1, n_iter_no_change=12, random_state=42))
    return m.fit(X, y)
sets = [[(l, T.load_image(p)) for l, p in T.iter_labeled_images(d)] for d in T.discover_dataset_dirs()]
for s, d in zip(sets, T.discover_dataset_dirs()):
    print(d.name, len(s), "files,", len({hashlib.md5(i.tobytes()).hexdigest() for _, i in s}), "different images", flush=True)
allim = sets[0] + sets[1]; t = time.time()
X, y = expand(allim, 4); a, b, c, d = train_test_split(X, y, test_size=.15, random_state=42, stratify=y)
print(f"as published: split after augmenting       {fit(a, c).score(b, d):.4f}  {time.time()-t:.0f}s", flush=True)
i, j = train_test_split(np.arange(len(allim)), test_size=.15, random_state=42, stratify=[l for l, _ in allim])
a, c = expand([allim[k] for k in i], 4); b, d = expand([allim[k] for k in j], 0)
print(f"split first, then augment the training half {fit(a, c).score(b, d):.4f}", flush=True)
for p, q, n in [(0, 1, "train on drawn alphabet, test on photo set"), (1, 0, "train on photo set, test on drawn alphabet")]:
    a, c = expand(sets[p], 4); b, d = expand(sets[q], 0); print(f"{n}  {fit(a, c).score(b, d):.4f}", flush=True)
