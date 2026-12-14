"""Assemble a curated circle sequence from several aligned pools + hand-picked proposals."""
import json, os, shutil, sys, cv2
import numpy as np
sys.argv = ["x"]; exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "circle_pick.py")).read())
d = "/tmp/claude-0/s/897105484456/scratchpad/"
OUT = d + "c4k/"; shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT)
props = json.load(open(d + "props.json"))
pools = {k: json.load(open(d + f"{k}/" + ("order.json" if k == "c2k" else "found.json"))) for k in ("c2", "c2b", "c3", "c2k")}
c2k_by_frame = {m["frame"]: m for m in pools["c2k"]}
SEQ = """man:s5:225,110,100 p:s32:0 c2k:0 p:s58:0 p:s98:0
c2k:1 c2k:2 c2k:3 c2k:4 c2k:5 c2k:6 c2k:7 c3:48 c2:14
c2k:8 c2:35 c2k:9 c2:98 c2k:10 c2:45
c2k:11 c2b:6 c2b:10 c2k:13 c2:70 c2k:14
c2k:15 c2k:16 c2:83 c2k:17 c2k:18
c2k:19 c2k:20 c2b:14 c2k:21 c2:144 c2:145
c2k:22 c2k:23 c2k:24 c2:187 c2k:25 c2k:26 c2b:7
c3:25 c2k:27 c2b:21 p:m4:1 p:m4:2 p:m50:2 p:m81:4 p:m81:5 c2k:28 c2k:29 c2k:30 c2k:31 c3:79 pull:m79:753.7,622.9,83""".split()
order = []
for n, tok in enumerate(SEQ):
    kind, key, *rest = tok.split(":"); dst = OUT + f"{n:03d}.png"
    if kind in ("c2", "c2b", "c3"):
        shutil.copy(d + f"{kind}/{int(key):03d}.png", dst); m = dict(pools[kind][int(key)])
    elif kind == "c2k":
        shutil.copy(d + f"c2k/{int(key):03d}.png", dst); m = dict(c2k_by_frame[int(key)])
    elif kind == "pull":                      # final shot: lock wheel on the ring, then ease back to reveal the car
        P = props[key]; g = load(P["file"]); m = dict(P["item"]); x, y, r = map(float, rest[0].split(","))
        os.makedirs(OUT + "final", exist_ok=True); seq = []
        k0 = R / r; k1 = max(W / g.shape[1], H / g.shape[0]) * 1.02          # always fill the frame
        for f in range(48):
            t = min(1, max(0, (f - 6) / 34)); e = t * t * (3 - 2 * t)          # hold 6 frames, then smoothstep
            k = k0 * (k1 / k0) ** e
            px, py = x + (g.shape[1] / 2 - x) * e, y + (g.shape[0] / 2 - y) * e
            if e > 0:                                                         # keep the view inside the photo once moving
                hx, hy = W / (2 * k), H / (2 * k)
                cpx = min(max(px, hx), g.shape[1] - hx) if g.shape[1] > 2 * hx else g.shape[1] / 2
                cpy = min(max(py, hy), g.shape[0] - hy) if g.shape[0] > 2 * hy else g.shape[0] / 2
                px, py = px + (cpx - px) * min(1, e * 4), py + (cpy - py) * min(1, e * 4)
            Mt = np.float32([[k, 0, CX - k * px], [0, k, CY - k * py]])
            o = cv2.warpAffine(g, Mt, (W, H), flags=cv2.INTER_LANCZOS4, borderValue=0)
            p = OUT + f"final/{f:03d}.png"; cv2.imwrite(p, cv2.createCLAHE(2.0, (8, 8)).apply(o)); seq.append(p)
        shutil.copy(seq[0], dst); m["seq"] = seq
    else:
        P = props[key]; g = load(P["file"]); m = dict(P["item"])
        if kind == "p": x, y, r = P["props"][int(rest[0])]
        else:                                   # manual circle given in the 520-px preview's coordinates
            sc = 520 / max(g.shape); x, y, r = [float(v) / sc for v in rest[0].split(",")]
        align(g, x, y, r, dst)
    m["frame"] = n; m["src"] = tok; order.append(m)
# accelerating rhythm: slow stone-age open, 3-frame body, 2-frame rush, ~1 s hold on the final wheel
N = len(order); durs = [5, 4, 4, 4, 3] + [3] * (N - 5 - 1 - 15) + [2] * 15
durs.append(int(8 * 24) - sum(durs))
for m, du in zip(order, durs): m["dur"] = du
json.dump(order, open(OUT + "order.json", "w"), indent=1)
print(N, "shots, final hold", durs[-1], "frames")
