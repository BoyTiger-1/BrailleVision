"""Train CellNet, the braille cell finder that ships inside BrailleVision.

One fully convolutional network looks at a grayscale page and predicts, for every
4x4 pixel block: is this the centre of a braille cell, which of the six dots are
raised, and which way the cell's columns and rows run (so warped pages still work).

Data: AngelinaDataset (Ilya Ovodov, CC BY 4.0), train split only, plus pages drawn
on the fly by `synth()`.

The "uploaded" split (50 photos sent in by the public) is the test set. The first model was
scored on all 50. After seeing it fail on pages lit from the right or by a phone flash, I
gave the even-numbered 25 photos up as a development set and kept the odd-numbered 25
locked. This version picks its checkpoint on val + those 25 development photos; the locked
half is only ever read by app/benchmark/.

Runs as a private Kaggle GPU kernel (about 1-2 h on a T4). Writes cellnet.pt,
cellnet.onnx and log.json.
"""
import csv, glob, json, math, os, random, subprocess, time
import cv2, numpy as np, torch, torch.nn as nn, torch.nn.functional as F
from torch.utils.data import Dataset, DataLoader

cv2.setNumThreads(1)
OUT = os.environ.get("OUT", "/kaggle/working")
DATA = os.environ.get("DATA", "/tmp/angelina")
STEPS = int(os.environ.get("STEPS", 24000))
BS = int(os.environ.get("BS", 16))
CROP = int(os.environ.get("CROP", 640))
TARGET_W = 26.0  # working cell width in pixels (two dot pitches)


# ---------------------------------------------------------------- shared preprocessing
def local_norm(gray, r=25, c=2.0):
    """(I - local mean) / local std over a (2r+1)^2 box. Mirrored in app/src/engine/image.ts."""
    g = gray.astype(np.float32)
    k = (2 * r + 1, 2 * r + 1)
    m = cv2.blur(g, k, borderType=cv2.BORDER_REPLICATE)
    v = cv2.blur(g * g, k, borderType=cv2.BORDER_REPLICATE) - m * m
    return np.clip((g - m) / np.sqrt(np.maximum(v, 0) + c * c), -4, 4)


# ---------------------------------------------------------------- model
class Block(nn.Module):
    def __init__(s, c, k=5, e=2):
        super().__init__()
        s.f = nn.Sequential(nn.Conv2d(c, c, k, padding=k // 2, groups=c, bias=False), nn.BatchNorm2d(c),
                            nn.Conv2d(c, c * e, 1), nn.ReLU(True), nn.Conv2d(c * e, c, 1, bias=False), nn.BatchNorm2d(c))
    def forward(s, x): return x + s.f(x)

def down(a, b): return nn.Sequential(nn.Conv2d(a, b, 3, 2, 1, bias=False), nn.BatchNorm2d(b), nn.ReLU(True))

class CellNet(nn.Module):
    # output channels: 0 centre, 1-6 dots, 7-8 offset, 9-10 column vector, 11-12 row vector
    def __init__(s, c=(20, 36, 84, 136), n=(2, 4, 4), f=52):
        super().__init__()
        s.stem = down(1, c[0])
        s.s4 = nn.Sequential(down(c[0], c[1]), *[Block(c[1]) for _ in range(n[0])])
        s.s8 = nn.Sequential(down(c[1], c[2]), *[Block(c[2]) for _ in range(n[1])])
        s.s16 = nn.Sequential(down(c[2], c[3]), *[Block(c[3], 7) for _ in range(n[2])])
        s.l4, s.l8, s.l16 = nn.Conv2d(c[1], f, 1), nn.Conv2d(c[2], f, 1), nn.Conv2d(c[3], f, 1)
        s.m8, s.m4 = Block(f), Block(f)
        s.head = nn.Sequential(nn.Conv2d(f, f, 1), nn.ReLU(True), nn.Conv2d(f, 13, 1))
        nn.init.constant_(s.head[-1].bias[:1], -4.0)
    def forward(s, x):
        a = s.s4(s.stem(x)); b = s.s8(a); d = s.s16(b)
        up = lambda t: F.interpolate(t, scale_factor=2, mode="nearest")
        p8 = s.m8(s.l8(b) + up(s.l16(d)))
        return s.head(s.m4(s.l4(a) + up(p8)))


# ---------------------------------------------------------------- data
def load_split(folder, lst):
    out = []
    for l in open(f"{DATA}/{folder}/{lst}.txt"):
        l = l.strip().replace("\\", "/")
        if not l: continue
        p = f"{DATA}/{folder}/{l}"
        im = cv2.imread(p, 0)
        if im is None: continue
        h, w = im.shape
        cells = []
        if os.path.exists(p[:-4] + ".csv"):
            for r in csv.reader(open(p[:-4] + ".csv"), delimiter=";"):
                if r:
                    x0, y0, x1, y1 = [float(v) for v in r[:4]]
                    cells.append((x0 * w, y0 * h, x1 * w, y1 * h, int(r[4])))
        out.append((im, np.array(cells, np.float32).reshape(-1, 5), l))
    return out

def dots_of(cells):
    """cells -> centre (n,2), u: left->right column vector, v: one row down, dots (n,6)"""
    x0, y0, x1, y1, lab = cells.T
    c = np.stack([(x0 + x1) / 2, (y0 + y1) / 2], 1)
    u = np.stack([(x1 - x0) / 2, 0 * x0], 1); v = np.stack([0 * x0, (y1 - y0) / 3], 1)
    d = np.stack([(lab.astype(int) >> k) & 1 for k in range(6)], 1).astype(np.float32)
    return c, u, v, d

def synth(rng, S):
    """Draw a braille page: embossed (one or two sided) or ink dots. Light always comes from the
    upper half, so a bump and a dent stay distinguishable, as they are in the photos."""
    P = rng.uniform(9, 17)                       # dot pitch
    cw = P * rng.uniform(2.3, 2.75); lh = P * rng.uniform(3.7, 4.8)
    ink = rng.random() < .4
    r = P * rng.uniform(.2, .36)
    def layout():
        cs, x0 = [], rng.uniform(-cw, cw * 3)
        y = rng.uniform(-lh, lh)
        while y < S + lh:
            x, n = x0, 0
            stop = S * (rng.uniform(.3, 1.1) if rng.random() < .3 else 1.1)
            while x < stop:
                if n <= 0:
                    n = rng.integers(1, 10); x += cw * (1 if rng.random() < .9 else rng.integers(2, 7))
                cs.append((x, y, rng.integers(1, 64))); x += cw; n -= 1
            y += lh * (1 if rng.random() < .92 else 2)
        return cs
    def splat(cs, jitter=.05):
        h = np.zeros((S, S), np.float32)
        for x, y, p in cs:
            for k in range(6):
                if p >> k & 1:
                    cx = x + P * (k // 3 - .5) + rng.normal(0, jitter * P); cy = y + P * (k % 3 - 1) + rng.normal(0, jitter * P)
                    cv2.circle(h, (int(cx * 16), int(cy * 16)), int(r * 16), 1.0, -1, cv2.LINE_AA, 4)
        return h
    front = layout(); hf = splat(front)
    base = rng.uniform(120, 245)
    low = cv2.resize(rng.normal(0, 1, (5, 5)).astype(np.float32), (S, S), interpolation=cv2.INTER_CUBIC)
    img = base + low * rng.uniform(0, 18) + cv2.GaussianBlur(rng.normal(0, 1, (S, S)).astype(np.float32), (0, 0), 1) * rng.uniform(0, 8)
    if ink:
        img = img + (rng.uniform(5, 70) - base) * cv2.GaussianBlur(hf, (0, 0), rng.uniform(.4, 1.3))
        if rng.random() < .35:                   # printed charts often show the empty positions as pale rings
            allp = splat([(x, y, 63) for x, y, _ in front], 0)
            ring = cv2.morphologyEx(allp, cv2.MORPH_GRADIENT, np.ones((3, 3), np.uint8)) if rng.random() < .5 else allp
            img = np.where(hf > .2, img, img - ring * rng.uniform(8, 35))
    else:
        soft = r * rng.uniform(.3, .65)          # small = flat-topped dots whose rims catch the light
        h = cv2.GaussianBlur(hf, (0, 0), soft)
        if rng.random() < .5: h = h - cv2.GaussianBlur(splat(layout()), (0, 0), soft) * rng.uniform(.5, 1)
        a = rng.uniform(math.radians(200), math.radians(330))     # direction towards the light, y down
        gx, gy = cv2.Sobel(h, cv2.CV_32F, 1, 0) / 8, cv2.Sobel(h, cv2.CV_32F, 0, 1) / 8
        amp = math.exp(rng.uniform(math.log(35), math.log(350)))
        img = img - (gx * math.cos(a) + gy * math.sin(a)) * amp * r / 3
        if rng.random() < .45:                   # flash or overhead light: steep rims go dark all the way round
            img = img - np.hypot(gx, gy) * amp * rng.uniform(.3, 1.2) * r / 3 + np.clip(h, 0, 1) * rng.uniform(0, .12) * amp
    cells = np.array([(x - P, y - 1.5 * P, x + P, y + 1.5 * P, p) for x, y, p in front], np.float32)
    return np.clip(img, 0, 255).astype(np.uint8), cells

def mirror(im, cells):
    """Mirroring moves the light from one side to the other. Bumps stay bumps, but dots 1-3 swap with 4-6."""
    c = cells.copy(); w = im.shape[1]
    if len(c):
        c[:, 0], c[:, 2] = w - cells[:, 2], w - cells[:, 0]
        l = cells[:, 4].astype(int); c[:, 4] = ((l & 7) << 3) | (l >> 3)
    return im[:, ::-1].copy(), c

class Pages(Dataset):
    def __init__(s, pages, n): s.p, s.n = pages, n; s.pos = [i for i, q in enumerate(pages) if len(q[1])]; s.neg = [i for i, q in enumerate(pages) if not len(q[1])]
    def __len__(s): return s.n
    def __getitem__(s, i):
        rng = np.random.default_rng([i, int(time.time() * 1e6) % 2**31])
        q = rng.random()
        if q < .27: im, cells = synth(rng, CROP + 80); native = False
        else:
            im, cells, _ = s.p[s.neg[rng.integers(len(s.neg))] if q < .30 else s.pos[rng.integers(len(s.pos))]]; native = True
            if rng.random() < .5: im, cells = mirror(im, cells)
        h, w = im.shape
        mw = float(np.median(cells[:, 2] - cells[:, 0])) if len(cells) else 22.
        tw = TARGET_W * math.exp(rng.normal(0, .22)) if native else mw * rng.uniform(.75, 1.3)
        sc = np.clip(tw / mw, .4, 2.5)
        if native and len(cells):
            j = rng.integers(len(cells)); cx, cy = cells[j, :2] + rng.uniform(-.35, .35, 2) * CROP / sc
        else: cx, cy = rng.uniform(.3, .7) * w, rng.uniform(.3, .7) * h
        ang = math.radians(rng.normal(0, 4) if rng.random() < .8 else rng.uniform(-15, 15))
        half = CROP / 2 / sc
        sq = np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]], np.float32) * half * np.array([rng.uniform(.92, 1.08), rng.uniform(.92, 1.08)])
        R = np.array([[math.cos(ang), -math.sin(ang)], [math.sin(ang), math.cos(ang)]])
        src = (sq @ R.T + [cx, cy] + rng.normal(0, .035 if rng.random() < .6 else 0, (4, 2)) * half * 2).astype(np.float32)
        M = cv2.getPerspectiveTransform(src, np.array([[0, 0], [CROP, 0], [CROP, CROP], [0, CROP]], np.float32))
        x = cv2.warpPerspective(im, M, (CROP, CROP), flags=cv2.INTER_AREA if sc < .8 else cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE if rng.random() < .6 else cv2.BORDER_CONSTANT, borderValue=int(rng.integers(0, 255)))
        # photometric
        if rng.random() < .3:
            f = rng.uniform(.35, .9); x = cv2.resize(cv2.resize(x, None, fx=f, fy=f, interpolation=cv2.INTER_AREA), (CROP, CROP), interpolation=cv2.INTER_LINEAR)
        g = x.astype(np.float32)
        if rng.random() < .3: g = cv2.GaussianBlur(g, (0, 0), rng.uniform(.4, 1.6))
        if rng.random() < .5: g = 255 * (np.clip(g, 0, 255) / 255) ** math.exp(rng.normal(0, .3))
        if rng.random() < .5: g = (g - g.mean()) * math.exp(rng.uniform(math.log(.25), math.log(1.4))) + g.mean() + rng.uniform(-25, 25)
        if rng.random() < .3:
            sh = cv2.resize(rng.uniform(.45, 1.1, (3, 3)).astype(np.float32), (CROP, CROP), interpolation=cv2.INTER_CUBIC); g = g * sh
        if rng.random() < .15:                   # hard shadow edge
            a, b = rng.uniform(-1, 1), rng.uniform(0, CROP); yy, xx = np.mgrid[:CROP, :CROP]; g = np.where(yy > a * xx + b, g * rng.uniform(.5, .85), g)
        if rng.random() < .5: g = g + rng.normal(0, rng.uniform(1, 6), g.shape)
        g = np.clip(g, 0, 255).astype(np.uint8)
        if rng.random() < .4: g = cv2.imdecode(cv2.imencode(".jpg", g, [1, int(rng.integers(22, 95))])[1], 0)
        x = local_norm(g)
        # targets
        G = CROP // 4
        hm = np.zeros((G, G), np.float32); reg = np.zeros((12, G, G), np.float32); mask = np.zeros((G, G), np.float32)
        if len(cells):
            c, u, v, d = dots_of(cells)
            tf = lambda p: cv2.perspectiveTransform(p[None].astype(np.float32), M)[0] / 4
            C, U, V = tf(c), tf(c + u), tf(c + v); U -= C; V -= C
            best = np.full((G, G), 1e9, np.float32)
            for k in range(len(C)):
                X, Y = C[k]
                if not (-1 < X < G + 1 and -1 < Y < G + 1): continue
                sg = max(.7, abs(U[k, 0]) * .28)
                x0, x1, y0, y1 = [int(t) for t in (max(0, X - 4), min(G, X + 5), max(0, Y - 4), min(G, Y + 5))]
                if x1 <= x0 or y1 <= y0: continue
                yy, xx = np.mgrid[y0:y1, x0:x1]
                d2 = (xx + .5 - X) ** 2 + (yy + .5 - Y) ** 2
                hm[y0:y1, x0:x1] = np.maximum(hm[y0:y1, x0:x1], np.exp(-d2 / 2 / sg ** 2))
                s2 = (d2 < 2.3) & (d2 < best[y0:y1, x0:x1])
                iy, ix = np.where(s2)
                for a, b in zip(iy, ix):
                    yy_, xx_ = y0 + a, x0 + b
                    best[yy_, xx_] = d2[a, b]; mask[yy_, xx_] = math.exp(-d2[a, b] / 2)
                    reg[:, yy_, xx_] = [*d[k], X - xx_ - .5, Y - yy_ - .5, *U[k], *V[k]]
                iy, ix = int(Y), int(X)
                if 0 <= iy < G and 0 <= ix < G: hm[iy, ix] = 1.
        return torch.from_numpy(x[None].astype(np.float32)), torch.from_numpy(hm), torch.from_numpy(reg), torch.from_numpy(mask)

def loss_fn(o, hm, reg, mask):
    o = o.float(); p = torch.sigmoid(o[:, 0]).clamp(1e-5, 1 - 1e-5)
    pos = hm >= .999
    lc = -(torch.where(pos, (1 - p) ** 2 * p.log(), (1 - hm) ** 4 * p ** 2 * (1 - p).log())).sum() / pos.sum().clamp(min=1)
    m = mask[:, None]; n = m.sum().clamp(min=1)
    ld = (F.binary_cross_entropy_with_logits(o[:, 1:7], reg[:, :6] * .98 + .01, reduction="none") * m).sum() / n
    lr = ((o[:, 7:13] - reg[:, 6:]).abs() * m).sum() / n
    return lc + ld * 1.5 + lr * .4, (lc.item(), ld.item(), lr.item())


# ---------------------------------------------------------------- validation
@torch.no_grad()
def predict(net, im, sc, dev, thr=.3):
    h, w = im.shape
    g = cv2.resize(im, (int(w * sc), int(h * sc)), interpolation=cv2.INTER_LINEAR if sc > 1 else cv2.INTER_AREA)
    x = local_norm(g); H, W = [(t + 15) // 16 * 16 for t in x.shape]
    x = np.pad(x, ((0, H - x.shape[0]), (0, W - x.shape[1])))
    o = net(torch.from_numpy(x[None, None].astype(np.float32)).to(dev)).float()[0]
    p = torch.sigmoid(o[0]); pk = (p == F.max_pool2d(p[None], 3, 1, 1)[0]) & (p > thr)
    iy, ix = torch.where(pk); q = o[:, iy, ix].cpu().numpy(); s = p[iy, ix].cpu().numpy()
    X = (ix.cpu().numpy() + .5 + q[7]) * 4 / sc; Y = (iy.cpu().numpy() + .5 + q[8]) * 4 / sc
    lab = sum(((q[1 + k] > 0).astype(int) << k) for k in range(6))
    o_ = np.argsort(-s); keep = []
    uw = np.abs(q[9]) * 8 / sc if len(s) else s
    for i in o_:
        if all(abs(X[i] - X[j]) > .55 * uw[i] or abs(Y[i] - Y[j]) > .75 * uw[i] for j in keep if abs(Y[i] - Y[j]) < 60): keep.append(i)
    return X[keep], Y[keep], lab[keep], s[keep]

def evaluate(net, pages, dev, sweep=(26.,)):
    net.eval(); res = {}
    for tw in sweep:
        tp = det = gt = np_ = 0
        for im, cells, _ in pages:
            mw = np.median(cells[:, 2] - cells[:, 0]); X, Y, L, S = predict(net, im, tw / mw, dev)
            c = dots_of(cells)[0]; used = set(); np_ += len(X); gt += len(cells)
            for x, y, l in zip(X, Y, L):
                d = np.maximum(np.abs(c[:, 0] - x) / mw, np.abs(c[:, 1] - y) / (1.5 * mw)); j = int(d.argmin())
                if d[j] < .5 and j not in used: used.add(j); det += 1; tp += int(l == int(cells[j, 4]))
        res[tw] = dict(f1=2 * tp / (np_ + gt), det_f1=2 * det / (np_ + gt), rec=tp / gt, prec=tp / max(np_, 1))
    net.train(); return res

def main():
    if not os.path.exists(DATA): subprocess.run(["git", "clone", "-q", "--depth", "1", "https://github.com/IlyaOvodov/AngelinaDataset.git", DATA], check=True)
    random.seed(0); np.random.seed(0); torch.manual_seed(0)
    dev = "cuda" if torch.cuda.is_available() else "cpu"
    tr = load_split("books", "train") + load_split("handwritten", "train") + load_split("not_braille", "train")
    va = load_split("books", "val") + load_split("handwritten", "val")
    dv = load_split("uploaded", "test")[::2]    # development half, see the note at the top
    print("pages", len(tr), len(va), "device", dev, flush=True)
    net = CellNet().to(dev).to(memory_format=torch.channels_last); ema = CellNet().to(dev)
    warm = glob.glob("/kaggle/input/**/cellnet.pt", recursive=True)
    if warm: net.load_state_dict(torch.load(warm[0], map_location=dev)); print("warm start", warm[0])
    ema.load_state_dict(net.state_dict())
    print("params", sum(p.numel() for p in net.parameters()))
    dl = DataLoader(Pages(tr, STEPS * BS), BS, num_workers=int(os.environ.get("NW", 4)), pin_memory=True, drop_last=True, persistent_workers=False)
    opt = torch.optim.AdamW(net.parameters(), 2e-3, weight_decay=.02)
    sch = torch.optim.lr_scheduler.OneCycleLR(opt, 2e-3, total_steps=STEPS + 1, pct_start=.08)
    scaler = torch.amp.GradScaler(enabled=dev == "cuda"); log = []; best = -1; t0 = time.time(); run = np.zeros(3)
    for i, b in enumerate(dl, 1):
        x, hm, reg, mask = [t.to(dev, non_blocking=True) for t in b]
        with torch.autocast(dev, torch.float16, enabled=dev == "cuda"): o = net(x.to(memory_format=torch.channels_last))
        l, parts = loss_fn(o, hm, reg, mask); opt.zero_grad(); scaler.scale(l).backward(); scaler.unscale_(opt)
        nn.utils.clip_grad_norm_(net.parameters(), 5.); scaler.step(opt); scaler.update(); sch.step(); run += parts
        k = min(.999, i / (i + 20))
        with torch.no_grad():
            for a, c in zip(ema.state_dict().values(), net.state_dict().values()): a.mul_(k).add_(c, alpha=1 - k) if a.dtype.is_floating_point else a.copy_(c)
        if i % 200 == 0 and (i < 1000 or i % 1000 == 0): print(i, f"{time.time()-t0:.0f}s", run / 200 if i < 1000 else run / (1000 if i > 1000 else 200), flush=True)
        if i % 200 == 0 and i < 1000 or i % 1000 == 0: run[:] = 0
        if i % 2000 == 0 or i == STEPS:
            r = evaluate(ema, va, dev)[26.]; q = evaluate(ema, dv, dev)[26.]
            log.append(dict(step=i, val=r, dev=q)); print("  val", r, "\n  dev", q, flush=True)
            if r["f1"] + q["f1"] >= best: best = r["f1"] + q["f1"]; torch.save(ema.state_dict(), f"{OUT}/cellnet.pt")
            json.dump(log, open(f"{OUT}/log.json", "w"))
    ema.load_state_dict(torch.load(f"{OUT}/cellnet.pt")); print("sweep", evaluate(ema, dv, dev, (18., 22., 26., 30., 34.)))
    ema = ema.cpu().eval()
    torch.onnx.export(ema, torch.zeros(1, 1, 320, 256), f"{OUT}/cellnet.onnx", input_names=["page"], output_names=["cells"], opset_version=17,
                      dynamic_axes={"page": {2: "h", 3: "w"}, "cells": {2: "h4", 3: "w4"}}, dynamo=False)
    subprocess.run(["rm", "-rf", DATA]); print("done", os.path.getsize(f"{OUT}/cellnet.onnx"))

if __name__ == "__main__": main()
