"""Helper for hard photos: draw the top refined circle proposals (numbered)
so a person can pick the right one, then align by the chosen proposal."""
import json, sys, cv2, numpy as np
sys.argv = sys.argv[:1] + ["/dev/null", "/tmp/_unused"]
import os
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() and os.path.exists(__file__) else ".", "circles2.py")).read().split("found = []")[0].replace(
    'man = []\nfor s in SRC.split(","): man += json.load(open(os.path.join(s, "manifest.json")))', "man = []"))

def proposals(g, n=6):
    s = 800 / max(g.shape); sm = cv2.resize(g, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    sm = cv2.GaussianBlur(sm, (0, 0), 1.4); mn = min(sm.shape)
    edges = cv2.Canny(sm, 30, 90)
    gx = cv2.Sobel(sm.astype(np.float32), cv2.CV_32F, 1, 0); gy = cv2.Sobel(sm.astype(np.float32), cv2.CV_32F, 0, 1)
    props = []
    for p2 in (0.7, 0.5, 0.3):
        cs = cv2.HoughCircles(sm, cv2.HOUGH_GRADIENT_ALT, 1.5, mn * 0.05, param1=120, param2=p2,
                              minRadius=int(mn * 0.08), maxRadius=int(mn * 0.6))
        if cs is not None: props += [tuple(c) for c in cs[0]]
    out = []
    for x, y, r in props[:60]:
        f = refine(edges, gx, gy, x, y, r)
        if f and f[3] > 0.8: out.append((f[2] * (0.4 + f[4]) * f[3], f[0] / s, f[1] / s, f[2] / s, f[3], f[4]))
        else: out.append((r * 0.3, x / s, y / s, r / s, 0, 0))
    out.sort(key=lambda t: -t[0]); keep = []
    for o in out:
        if all(np.hypot(o[1] - k[1], o[2] - k[2]) > 0.15 * o[3] or abs(o[3] - k[3]) > 0.15 * o[3] for k in keep): keep.append(o)
        if len(keep) == n: break
    return keep

def load(path):
    g = cv2.imread(path, cv2.IMREAD_GRAYSCALE)
    if g.shape[1] > 1.6 * g.shape[0]:
        L, Rt = g[:, :g.shape[1] // 2], g[:, g.shape[1] // 2: g.shape[1] // 2 * 2]
        a, b = cv2.resize(L, (64, 64)).astype(np.float32).ravel(), cv2.resize(Rt, (64, 64)).astype(np.float32).ravel()
        if np.corrcoef(a, b)[0, 1] > 0.5: g = L
    return border_trim(g)

def align(g, x, y, r, out_path):
    k = R / r; M = np.float32([[k, 0, CX - k * x], [0, k, CY - k * y]])
    out = cv2.warpAffine(g, M, (W, H), flags=cv2.INTER_LANCZOS4, borderValue=0)
    cv2.imwrite(out_path, cv2.createCLAHE(2.0, (8, 8)).apply(out))
