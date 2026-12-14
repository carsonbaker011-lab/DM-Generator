"""TIME v2 — every phrase of the narration gets its own fast, aligned match cut.
Audio is the continuous ElevenLabs take (no splitting) + one click per cut.
Usage: python3 film2.py <scratch_dir> <out.mp4>"""
import json, os, subprocess, sys, numpy as np
from PIL import Image

S, OUTF = sys.argv[1].rstrip("/") + "/", sys.argv[2]
FPS, W, H, PH = 24, 1920, 1080, 804
BAR = (H - PH) // 2
rng = np.random.default_rng(11)

# ── shot pools (all pre-aligned: circles on the same ring, eyes on the same points) ──
c4k = json.load(open(S + "c4k/order.json"))
by_src = {m["src"]: S + f"c4k/{m['frame']:03d}.png" for m in c4k}
def src(*toks): return [by_src[t] for t in toks]
clocks = [S + f"clocks/{i:03d}.png" for i in range(12)]
eyes_meta = json.load(open(S + "eyes/used.json"))
BAD_EYES = {0, 7, 17, 23, 25, 45, 58, 59, 76, 77, 80, 81, 82}
eyes = [S + f"eyes/{m['frame']:03d}.png" for m in eyes_meta if m["frame"] not in BAD_EYES]
eyes_new_to_old = eyes[::-1]

POOLS = {
    "clocks": clocks,
    "progress": [S + f"c4k/{m['frame']:03d}.png" for m in c4k if m["src"] not in ("p:m4:1", "p:m4:2", "c2b:21")],
    "ages": src("c2k:0", "c2k:8", "c2:35", "c2k:15", "c2k:9", "c2:98", "c2k:16", "c2k:10", "c2:83", "c2:45"),
    "stones": src("man:s5:225,110,100", "p:s32:0", "p:s58:0", "p:s98:0", "c2k:6", "c2k:1", "c2k:2"),
    "modern": src("c3:25", "p:m50:2", "p:m81:4", "p:m81:5", "c3:79", "pull:m79:753.7,622.9,83"),
    "faces": eyes_new_to_old,
    "clocks2": clocks[::-1][1:] + clocks[:1],
    "wheels": src("c2k:3", "c2k:7", "c2k:4", "c3:48", "c2k:5", "c2:14", "c2k:17", "c2k:21", "c2k:18", "c2k:22",
                  "c2k:28", "c2k:23", "c3:25", "c2k:24", "p:m50:2", "c2:187", "p:m81:4", "c3:79", "pull:m79:753.7,622.9,83"),
    "build": src("c2k:19", "c2k:20", "c2b:14", "c2:144", "c2:145", "c2k:25") + [S + "c2/137.png", S + "c2/138.png"],
    "yours": eyes[::7],
}

# ── timeline locked to the narration's word timings (seconds) ──
SEGMENTS = [  # (start, end, pool, frames_per_shot)
    (0.00, 2.30, "clocks", 3),      # "Time."
    (2.30, 7.74, "progress", None), # "Development." … "Over time… we developed."
    (7.74, 9.72, "ages", 3),        # "It took us ten thousand years"
    (9.72, 12.08, "stones", 3),     # "to get from rolling a stone…"
    (12.08, 13.76, "modern", 3),    # "…to this."
    (13.76, 18.32, "faces", 3),     # "But every one of us gets the same thing the first human got."
    (18.32, 21.36, "clocks2", 3),   # "About four thousand weeks."
    (21.36, 24.66, "wheels", 3),    # "The wheel took ten thousand years."
    (24.66, 26.20, "build", 3),     # "What are you going to build…"
    (26.20, 27.20, "yours", 3),     # "…with yours?"
]
END_BLACK = 1.3

yy, xx = np.mgrid[0:PH, 0:W].astype(np.float32)
vig = np.clip(1 - 0.42 * (((xx - W / 2) / (W / 2)) ** 2 + ((yy - PH / 2) / (PH / 1.15)) ** 2), 0.35, 1)
def tone(gray):
    x = gray / 255.0; x = 0.03 + 0.93 * (x ** 1.05)
    r = x + 0.045 * x * (1 - x) * 4 * (x > 0.5) + 0.02 * x
    g = x + 0.01 * x
    b = x - 0.03 * x + 0.035 * (1 - x) * (x < 0.5)
    return np.clip(np.stack([r, g, b], -1) * 255, 0, 255)
def finish(a):
    a = a * vig * (1 + rng.normal(0, 0.02)) + rng.normal(0, 8, a.shape).astype(np.float32)
    a = np.roll(np.roll(a, rng.integers(-1, 2), 0), rng.integers(-2, 3), 1)
    return tone(np.clip(a, 0, 255)).astype(np.uint8)
cache = {}
def load(p):
    if p not in cache: cache[p] = Image.open(p).convert("L")
    return cache[p]
def zoom(im, z):
    cw, ch = W / z, PH / z
    return np.asarray(im.resize((W, PH), Image.BILINEAR, box=((W - cw) / 2, (PH - ch) / 2, (W + cw) / 2, (PH + ch) / 2)), np.float32)

ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
    "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-crf", "27", "-preset", "medium", "-tune", "grain",
    "-pix_fmt", "yuv420p", OUTF + ".v.mp4"], stdin=subprocess.PIPE)
canvas = np.zeros((H, W, 3), np.uint8)
t = 0; cuts = []; log = []
for s0, s1, pool_name, fps_shot in SEGMENTS:
    pool = POOLS[pool_name]
    F = int(round(s1 * FPS)) - t
    if fps_shot is None:                          # fit the whole pool into the segment
        n = len(pool); base = [F // n + (1 if i < F % n else 0) for i in range(n)]
        if min(base) < 2: base, pool = [2] * (F // 2), pool[:F // 2]; base[-1] += F - sum(base)
        shots = list(zip(pool, base))
    else:
        n = max(1, F // fps_shot); shots = [(pool[i % len(pool)], fps_shot) for i in range(n)]
        shots[-1] = (shots[-1][0], shots[-1][1] + F - n * fps_shot)
    k = 0
    for path, nf in shots:
        cuts.append(t / FPS); log.append((round(t / FPS, 2), pool_name, os.path.basename(path)))
        im = load(path)
        for f in range(nf):
            z = 1.0 + 0.05 * k / max(1, F - 1)       # one gentle push per segment keeps everything locked
            canvas[:] = 0; canvas[BAR:BAR + PH] = finish(zoom(im, z))
            ff.stdin.write(canvas.tobytes()); t += 1; k += 1
cuts.append(t / FPS)                              # final click on the cut to black
for _ in range(int(END_BLACK * FPS)):
    canvas[:] = 0; ff.stdin.write(canvas.tobytes()); t += 1
ff.stdin.close(); ff.wait()
dur = t / FPS

sr = 48000; a = np.zeros(int(dur * sr))
raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", S + "vo/full.mp3", "-f", "s16le", "-ar", str(sr), "-ac", "1", "-"])
v = np.frombuffer(raw, np.int16).astype(np.float32) / 32768
a[:min(len(a), len(v))] += v[:len(a)] * 1.1
tick = np.random.default_rng(1).normal(0, 1, int(0.02 * sr)) * np.exp(-np.arange(int(0.02 * sr)) / sr * 260)
for c in cuts:
    i = int(c * sr); j = min(len(a), i + len(tick)); a[i:j] += 0.3 * tick[:j - i]
a = np.clip(a, -1, 1)
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(sr), "-ac", "1", "-i", "-",
    "-i", OUTF + ".v.mp4", "-map", "1:v", "-map", "0:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
    "-shortest", "-movflags", "+faststart", OUTF], input=(a * 32767).astype(np.int16).tobytes(), check=True)
os.remove(OUTF + ".v.mp4")
json.dump(log, open(OUTF + ".cuts.json", "w"))
print("film", round(dur, 2), "s,", len(cuts), "cuts")
