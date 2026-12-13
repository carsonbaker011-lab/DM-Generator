"""Strict front-on circle lock.
1. Hough proposes circles.
2. Each proposal is refined by fitting an ellipse to edge pixels whose
   gradient points radially (rim edges), in a narrowing band, twice.
3. Kept only if it is truly round (minor/major >= 0.93, i.e. seen front-on),
   the rim is visible around >= 75% of the circumference, and it lies
   inside the photo. The largest such rim wins (outer edge, not the hub).
4. The rim is scaled/translated to the same centre and radius on screen.
Writes aligned frames, QC frames with a guide ring, and found.json."""
import json, os, sys, cv2, numpy as np

SRC, OUT = sys.argv[1:3]
W, H = 1920, 804; CX, CY, R = W / 2, H / 2, 320
os.makedirs(OUT, exist_ok=True); os.makedirs(OUT + "/qc", exist_ok=True)
man = []
for s in SRC.split(","): man += json.load(open(os.path.join(s, "manifest.json")))

def border_trim(g):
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
    return g[t:b, l:r]

def refine(edges, gx, gy, x, y, r):
    ey, ex = np.nonzero(edges)
    for band in (0.12, 0.06, 0.035):
        dx, dy = ex - x, ey - y; d = np.hypot(dx, dy) + 1e-6
        sel = np.abs(d - r) < band * r
        if sel.sum() < 40: return None
        gxs, gys = gx[ey[sel], ex[sel]], gy[ey[sel], ex[sel]]
        radial = np.abs(gxs * dx[sel] + gys * dy[sel]) / (np.hypot(gxs, gys) * d[sel] + 1e-6)
        px, py = ex[sel][radial > 0.85], ey[sel][radial > 0.85]
        if len(px) < 40: return None
        (x, y), (a1, a2), ang = cv2.fitEllipse(np.stack([px, py], 1).astype(np.float32))
        ratio = min(a1, a2) / max(a1, a2); r = (a1 + a2) / 4
    ang_bins = np.unique(((np.arctan2(py - y, px - x) + np.pi) / (2 * np.pi) * 48).astype(int) % 48)
    return x, y, r, ratio, len(ang_bins) / 48

def best_circle(g):
    s = 800 / max(g.shape); sm = cv2.resize(g, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    sm = cv2.GaussianBlur(sm, (0, 0), 1.4); mn = min(sm.shape); hh, ww = sm.shape
    edges = cv2.Canny(sm, 30, 90)
    gx = cv2.Sobel(sm.astype(np.float32), cv2.CV_32F, 1, 0); gy = cv2.Sobel(sm.astype(np.float32), cv2.CV_32F, 0, 1)
    props = []
    for p2 in (0.8, 0.6):
        cs = cv2.HoughCircles(sm, cv2.HOUGH_GRADIENT_ALT, 1.5, mn * 0.05, param1=150, param2=p2,
                              minRadius=int(mn * 0.12), maxRadius=int(mn * 0.6))
        if cs is not None: props += [tuple(c) for c in cs[0]]
    best = None
    for x, y, r in props[:40]:
        f = refine(edges, gx, gy, x, y, r)
        if not f: continue
        x, y, r, ratio, cov = f
        if ratio < 0.93 or cov < 0.75 or r < mn * 0.12: continue
        if x - r < -0.02 * mn or y - r < -0.02 * mn or x + r > ww + 0.02 * mn or y + r > hh + 0.02 * mn: continue
        sc = r * (0.5 + cov)
        if best is None or sc > best[0]: best = (sc, x / s, y / s, r / s, ratio, cov)
    return best

found = []
for i, m in enumerate(man):
    g = cv2.imread(m["file"], cv2.IMREAD_GRAYSCALE)
    if g is None or min(g.shape) < 300: continue
    if g.shape[1] > 1.6 * g.shape[0]:
        L, Rt = g[:, :g.shape[1] // 2], g[:, g.shape[1] // 2: g.shape[1] // 2 * 2]
        a, b = cv2.resize(L, (64, 64)).astype(np.float32).ravel(), cv2.resize(Rt, (64, 64)).astype(np.float32).ravel()
        if np.corrcoef(a, b)[0, 1] > 0.5: g = L
    g = border_trim(g)
    c = best_circle(g)
    if not c: continue
    sc, x, y, r, ratio, cov = c
    k = R / r
    if k > 4.0: continue
    M = np.float32([[k, 0, CX - k * x], [0, k, CY - k * y]])
    out = cv2.warpAffine(g, M, (W, H), flags=cv2.INTER_LANCZOS4, borderValue=0)
    cover = cv2.warpAffine(np.full(g.shape, 255, np.uint8), M, (W, H))[:, int(CX - 1.6 * R):int(CX + 1.6 * R)].mean() / 255
    if cover < 0.9: continue                        # the circle and its surroundings must be filled
    out = cv2.createCLAHE(2.0, (8, 8)).apply(out)
    n = len(found); cv2.imwrite(f"{OUT}/{n:03d}.png", out)
    qc = cv2.cvtColor(cv2.resize(out, (480, 201)), cv2.COLOR_GRAY2BGR)
    cv2.circle(qc, (240, 100), int(R / 4), (0, 0, 255), 1)
    cv2.putText(qc, f"{n} {m['label']} {ratio:.2f}", (4, 14), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (0, 255, 255), 1)
    cv2.imwrite(f"{OUT}/qc/{n:03d}.jpg", qc)
    m2 = dict(m); m2.update(frame=n, ratio=float(ratio), coverage=float(cov), k=float(k)); found.append(m2)
json.dump(found, open(f"{OUT}/found.json", "w"), indent=1)
print("front-on circles", len(found), "of", len(man))
