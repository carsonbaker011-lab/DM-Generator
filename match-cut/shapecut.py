"""Shape-matched cut engine.
For every photo, try many 16:9 framings (scale x position). Describe each
framing by its blurred tonal layout + edge layout. Then build the sequence
greedily, roughly chronologically: from the next few unused photos in date
order, pick the photo *and framing* whose shapes best overlay the current shot.
Writes 16:9 frames + order.json."""
import json, os, sys, cv2, numpy as np

SRC, OUT = sys.argv[1], sys.argv[2]
N_SHOTS = int(sys.argv[3]) if len(sys.argv) > 3 else 170
WINDOW = 14                                   # chronological look-ahead
ASPECT = 2.39                                 # scope framing inside a 16:9 frame
W, H = 1920, 804; DW, DH = 60, 25             # output crop + descriptor grid
os.makedirs(OUT, exist_ok=True)
man = json.load(open(os.path.join(SRC, "manifest.json")))

def border_trim(g):
    """Strip glass-negative borders, scanner edges and mounts: peel off edge rows/cols that are
    near-uniform or near-black/white, then take a safety margin."""
    def bad(line): return line.std() < 18 or line.mean() < 30 or line.mean() > 235
    t, b, l, r = 0, g.shape[0], 0, g.shape[1]
    for _ in range(int(0.2 * g.shape[0])):
        if bad(g[t, l:r]): t += 1
        elif bad(g[b - 1, l:r]): b -= 1
        else: break
    for _ in range(int(0.2 * g.shape[1])):
        if bad(g[t:b, l]): l += 1
        elif bad(g[t:b, r - 1]): r -= 1
        else: break
    g = g[t:b, l:r]; h, w = g.shape; m = int(0.04 * min(h, w))
    return g[m:h - m, m:w - m]

FACE = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
def faces(g):
    s = 800 / max(g.shape); sm = cv2.resize(g, None, fx=s, fy=s)
    return [tuple(v / s for v in f) for f in FACE.detectMultiScale(cv2.equalizeHist(sm), 1.1, 6, minSize=(24, 24))]

def descr(patch):
    p = cv2.resize(patch, (DW * 4, DH * 4), interpolation=cv2.INTER_AREA).astype(np.float32)
    tone = cv2.GaussianBlur(cv2.resize(p, (DW, DH), interpolation=cv2.INTER_AREA), (0, 0), 1.2)
    ex = cv2.Sobel(p, cv2.CV_32F, 1, 0, ksize=3); ey = cv2.Sobel(p, cv2.CV_32F, 0, 1, ksize=3)
    def norm(a): a = a - a.mean(); return a / (np.linalg.norm(a) + 1e-6)
    gx = cv2.GaussianBlur(cv2.resize(ex, (DW, DH), interpolation=cv2.INTER_AREA), (0, 0), 1)
    gy = cv2.GaussianBlur(cv2.resize(ey, (DW, DH), interpolation=cv2.INTER_AREA), (0, 0), 1)
    return np.concatenate([norm(tone).ravel() * 1.0, norm(gx).ravel() * 0.6, norm(gy).ravel() * 0.6])

cands = []   # per photo: list of (box, descriptor)
for i, m in enumerate(man):
    g = cv2.imread(m["file"], cv2.IMREAD_GRAYSCALE)
    if g is None or min(g.shape) < 400: cands.append(None); continue
    h, w = g.shape
    if w > 1.6 * h:                                          # stereograph / side-by-side pair: keep one half
        L, R = g[:, :w // 2], g[:, w // 2: w // 2 * 2]
        a, b = cv2.resize(L, (64, 64)).astype(np.float32).ravel(), cv2.resize(R, (64, 64)).astype(np.float32).ravel()
        if np.corrcoef(a, b)[0, 1] > 0.5 or "stereo" in (m.get("collection") or []):
            g = border_trim(L)
    g = border_trim(g); h, w = g.shape
    if g.std() < 25: cands.append(None); continue          # washed out
    m["_g"] = g
    mag = cv2.GaussianBlur(np.abs(cv2.Laplacian(cv2.resize(g, (480, int(480 * h / w))).astype(np.float32), cv2.CV_32F)), (0, 0), 2)
    mag_mean = mag.mean() + 1e-6; fs = faces(g); sx = 480 / w
    base_w = min(w, h * ASPECT); out = []
    for s in (1.0, 0.82, 0.66, 0.54):
        cw, ch = base_w * s, base_w * s / ASPECT
        if cw * 1.0 < 560: continue                          # don't upscale past ~3.4x
        for fx in np.linspace(0, 1, 5):
            for fy in np.linspace(0, 1, 5):
                x0, y0 = (w - cw) * fx, (h - ch) * fy
                box = (x0, y0, cw, ch)
                detail = mag[int(y0 * sx):int((y0 + ch) * sx), int(x0 * sx):int((x0 + cw) * sx)].mean() / mag_mean
                if detail < 0.85: continue                          # empty sky / blank ground
                sub = g[int(y0):int(y0 + ch), int(x0):int(x0 + cw)]
                sm_ = cv2.resize(sub, (96, 40), interpolation=cv2.INTER_AREA).astype(np.float32)
                if min(sm_[r:r + 3].std() for r in range(0, 38, 2)) < 7 or \
                   min(sm_[:, c:c + 4].std() for c in range(0, 93, 3)) < 7: continue   # mount / border / blank band
                inside = 0; cut = False
                for fx_, fy_, fw_, fh_ in fs:
                    ov_w = max(0, min(x0 + cw, fx_ + fw_) - max(x0, fx_)); ov_h = max(0, min(y0 + ch, fy_ + fh_) - max(y0, fy_))
                    frac = ov_w * ov_h / (fw_ * fh_)
                    if 0.05 < frac < 0.95: cut = True
                    if frac >= 0.95: inside += 1
                if cut: continue                                    # never slice through a face
                bonus = 0.10 * s + 0.08 * min(inside, 2) + 0.05 * min(detail, 1.6)
                out.append((box, descr(g[int(y0):int(y0 + ch), int(x0):int(x0 + cw)]), bonus))
                if cw >= w - 1: break
            if ch >= h - 1: break
    cands.append(out if out else None)
    if i % 50 == 0: print("described", i, flush=True)

alive = [i for i, c in enumerate(cands) if c]
alive.sort(key=lambda i: (man[i]["year"], man[i]["pk"]))
print("usable photos", len(alive))

# start: the photo whose best framing is most "graphic" (high-contrast structure)
def contrast(i): return man[i]["_g"].std()
cur = max(alive[:10], key=contrast)
cur_box, cur_d, _ = max(cands[cur], key=lambda c: c[2])
seq = [(cur, cur_box, 1.0)]; used = {cur}
label_count = {}
while len(seq) < N_SHOTS:
    c = int(len(seq) * (len(alive) - 1) / (N_SHOTS - 1))          # march through history at a steady pace
    pool = [i for i in alive[max(0, c - WINDOW): c + WINDOW] if i not in used]
    if not pool: break
    best = None
    for i in pool:
        # discourage too many shots of one moment in a row
        pen = 0.12 * sum(man[j]["label"] == man[i]["label"] for j, _, _ in seq[-4:])
        D = np.stack([c[1] for c in cands[i]]); B = np.array([c[2] for c in cands[i]])
        sims = D @ cur_d / 1.72 + B
        k = int(sims.argmax()); sc = float(sims[k]) - pen
        if best is None or sc > best[0]: best = (sc, i, k)
    sc, i, k = best
    used.add(i); label_count[man[i]["label"]] = label_count.get(man[i]["label"], 0) + 1
    cur_box, cur_d, _ = cands[i][k]
    seq.append((i, cur_box, sc))

order = []
for n, (i, box, sc) in enumerate(seq):
    g = man[i]["_g"]; x0, y0, cw, ch = box
    crop = g[int(y0):int(y0 + ch), int(x0):int(x0 + cw)]
    # gentle local contrast so different eras share a tonal look
    crop = cv2.createCLAHE(2.0, (8, 8)).apply(crop)
    cv2.imwrite(os.path.join(OUT, f"{n:03d}.png"), cv2.resize(crop, (W, H), interpolation=cv2.INTER_LANCZOS4))
    m = {k: v for k, v in man[i].items() if not k.startswith("_")}; m["match"] = round(sc, 3); m["frame"] = n
    order.append(m)
json.dump(order, open(os.path.join(OUT, "order.json"), "w"), indent=1)
print("shots", len(order), "mean match", round(float(np.mean([o["match"] for o in order[1:]])), 3))
print("years", [o["year"] for o in order][::10])
