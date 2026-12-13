"""Find the dominant circle in each photo and lock it to the same centre and
radius on screen, so every cut is a circle-on-circle match. Photos are
ordered by stage of human development (the harvest's stage number)."""
import json, os, sys, cv2, numpy as np

SRC, OUT = sys.argv[1], sys.argv[2]
PER_STAGE = int(sys.argv[3]) if len(sys.argv) > 3 else 3
W, H = 1920, 804; CX, CY, R = W / 2, H / 2, 300
os.makedirs(OUT, exist_ok=True)
man = json.load(open(os.path.join(SRC, "manifest.json")))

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
    g = g[t:b, l:r]; h, w = g.shape; m = int(0.03 * min(h, w))
    return g[m:h - m, m:w - m]

def support(edges, x, y, r):
    """Fraction of the circumference that sits on a real edge."""
    th = np.linspace(0, 2 * np.pi, 180, endpoint=False)
    px, py = (x + r * np.cos(th)).astype(int), (y + r * np.sin(th)).astype(int)
    ok = (px >= 0) & (py >= 0) & (px < edges.shape[1]) & (py < edges.shape[0])
    if ok.mean() < 0.85: return 0
    return edges[py[ok], px[ok]].mean() / 255

def best_circle(g):
    s = 700 / max(g.shape); sm = cv2.resize(g, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    sm = cv2.GaussianBlur(sm, (0, 0), 1.5); mn = min(sm.shape)
    edges = cv2.dilate(cv2.Canny(sm, 40, 120), np.ones((3, 3), np.uint8))
    cs = cv2.HoughCircles(sm, cv2.HOUGH_GRADIENT_ALT, 1.5, mn * 0.2, param1=200, param2=0.6,
                          minRadius=int(mn * 0.09), maxRadius=int(mn * 0.55))
    if cs is None: return None
    best = None
    for x, y, r in cs[0]:
        sup = support(edges, x, y, r)
        sc = sup * (0.6 + r / mn)                 # strong edge + big circle
        if sup > 0.45 and (best is None or sc > best[0]): best = (sc, x / s, y / s, r / s, sup)
    return best

found = []
for i, m in enumerate(man):
    g = cv2.imread(m["file"], cv2.IMREAD_GRAYSCALE)
    if g is None or min(g.shape) < 300: continue
    if g.shape[1] > 1.6 * g.shape[0]:                     # stereo card: keep one half
        L, Rt = g[:, :g.shape[1] // 2], g[:, g.shape[1] // 2: g.shape[1] // 2 * 2]
        a, b = cv2.resize(L, (64, 64)).astype(np.float32).ravel(), cv2.resize(Rt, (64, 64)).astype(np.float32).ravel()
        if np.corrcoef(a, b)[0, 1] > 0.5 or "stereo" in (m.get("collection") or []): g = L
    g = border_trim(g)
    c = best_circle(g)
    if not c: continue
    sc, x, y, r, sup = c
    k = R / r
    if k > 3.6: continue                          # would be too soft
    M = np.float32([[k, 0, CX - k * x], [0, k, CY - k * y]])
    out = cv2.warpAffine(g, M, (W, H), flags=cv2.INTER_LANCZOS4, borderValue=0)
    cover = cv2.warpAffine(np.full(g.shape, 255, np.uint8), M, (W, H)).mean() / 255
    if cover < 0.7: continue
    out = cv2.createCLAHE(2.0, (8, 8)).apply(out)
    m2 = {k_: v for k_, v in m.items()}; m2.update(score=float(sc), support=float(sup), cover=float(cover))
    found.append((m2, out))
print("circles", len(found), "of", len(man))
found.sort(key=lambda t: (t[0]["year"], -t[0]["score"]))
take, per = [], {}
for m, out in found:
    key = m["year"]
    if per.get(key, 0) >= PER_STAGE: continue
    per[key] = per.get(key, 0) + 1; take.append((m, out))
for n, (m, out) in enumerate(take):
    m["frame"] = n; cv2.imwrite(os.path.join(OUT, f"{n:03d}.png"), out)
json.dump([m for m, _ in take], open(os.path.join(OUT, "order.json"), "w"), indent=1)
print("shots", len(take), [(m["label"], round(m["support"], 2)) for m, _ in take])
