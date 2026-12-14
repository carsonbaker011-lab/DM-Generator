"""TIME — full cinematic edit.
Builds the whole film from: the clocks match cut, the Circles of Progress cut,
single push-in stills, black beats and the split ElevenLabs voice lines.
Sound = voice + one click per cut, nothing else.
Usage: python3 film.py <clocks_dir> <circles_dir> <vo_dir> <out.mp4>"""
import json, os, subprocess, sys, numpy as np
from PIL import Image

CLK, CIR, VO, OUTF = sys.argv[1:5]
FPS, W, H, PH = 24, 1920, 1080, 804
BAR = (H - PH) // 2
rng = np.random.default_rng(11)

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

def load(p): return np.asarray(Image.open(p).convert("L"), np.float32)
def zoom(pic, z):
    if abs(z - 1) < 1e-4: return pic
    cw, ch = W / z, PH / z
    im = Image.fromarray(pic.astype(np.uint8))
    return np.asarray(im.resize((W, PH), Image.BILINEAR, box=((W - cw) / 2, (PH - ch) / 2, (W + cw) / 2, (PH + ch) / 2)), np.float32)

ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
    "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-crf", "24", "-preset", "slow", "-tune", "grain",
    "-pix_fmt", "yuv420p", OUTF + ".v.mp4"], stdin=subprocess.PIPE)
canvas = np.zeros((H, W, 3), np.uint8)
t = 0; clicks = []; voice = []
def emit(pic):
    global t
    canvas[:] = 0
    canvas[BAR:BAR + PH] = finish(pic) if pic is not None else 0
    ff.stdin.write(canvas.tobytes()); t += 1
def black(sec):
    for _ in range(int(round(sec * FPS))): emit(None)
def click(vol=1.0): clicks.append((t / FPS, vol))
def say(n, lead=0.0):
    """Place voice line n starting `lead` seconds from now; returns its duration."""
    p = f"{VO}/l{n}.wav"; d = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries",
        "format=duration", "-of", "csv=p=0", p]))
    voice.append((t / FPS + lead, p)); return d
def seq(shots, z0=1.0, z1=1.06, vol=1.0, fade_out=0):
    """shots: list of (frame_path or list_of_paths, n_frames). One continuous push across the run."""
    total = sum(n for _, n in shots); k = 0
    for path, n in shots:
        click(vol)
        for f in range(n):
            p = path[min(f, len(path) - 1)] if isinstance(path, list) else path
            z = z0 + (z1 - z0) * k / max(1, total - 1)
            pic = zoom(load(p), z)
            if fade_out and k >= total - fade_out: pic = pic * (total - k) / fade_out
            emit(pic); k += 1
def still(path, sec, z0=1.0, z1=1.12, fade_in=0, fade_out=0, do_click=True):
    if do_click: click()
    pic = load(path); n = int(round(sec * FPS))
    for f in range(n):
        a = zoom(pic, z0 + (z1 - z0) * f / max(1, n - 1))
        if fade_in and f < fade_in: a = a * (f + 1) / fade_in
        if fade_out and f >= n - fade_out: a = a * (n - f) / fade_out
        emit(a)

clocks = json.load(open(f"{CLK}/order.json"))
circles = json.load(open(f"{CIR}/order.json"))
cf = lambda i: f"{CLK}/{clocks[i % len(clocks)]['frame']:03d}.png"

# ── 1. "Time." ─────────────────────────────────────────────────────────────
black(0.25); click(); black(0.35)
d = say(1); black(d + 0.15)
# ── 2. Clocks match cut, accelerating ──────────────────────────────────────
durs = [6, 5, 4, 4] + [3] * 6 + [2] * 6
seq([(cf(i), n) for i, n in enumerate(durs)], 1.0, 1.08)
# ── 3. "Development." ──────────────────────────────────────────────────────
black(0.15); d = say(2); black(d + 0.25)
# ── 4. Circles of Progress, wheel → car reveal; "Over time… we developed." over the reveal
shots = []
for m in circles[:-1]: shots.append((f"{CIR}/{m['frame']:03d}.png", m["dur"]))
fin = circles[-1]["seq"]; hold = fin + [fin[-1]] * 26
start_reveal = t + sum(n for _, n in shots) + 8
seq(shots, 1.0, 1.06)
click(); voice_at = None
for f, p in enumerate(hold):
    if f == 10: say(3)
    a = load(p); n = len(hold)
    if f >= n - 14: a = a * (n - f) / 14
    emit(a)
# ── 5. "It took us ten thousand years… to this." ───────────────────────────
black(0.3)
d = say(4, lead=0.15)
still(f"{CIR}/{circles[0]['frame']:03d}.png", d + 0.35, 1.0, 1.18, fade_in=10)       # the boulder, slow push
d = say(5, lead=0.05)
still(fin[0], d + 0.55, 1.0, 1.05)                                                    # hard cut to the race-car wheel on "this"
# ── 6. "But every one of us gets the same thing…" — clocks again, slower ───
black(0.2)
d = say(6, lead=0.1)
n_slow = int((d + 0.4) * FPS) // 12
seq([(cf(i * 3 + 1), 12) for i in range(n_slow)], 1.0, 1.05, vol=0.55)
# ── 7. "About four thousand weeks." — one clock, no clicks ──────────────────
d = say(7, lead=0.35)
still(cf(len(clocks) // 2), d + 0.9, 1.0, 1.22, do_click=False, fade_out=12)
# ── 8. "The wheel took ten thousand years." / "What are you going to build… with yours?"
black(0.6); d = say(8); black(d + 0.75)
d = say(9); black(d + 0.7)
click(); black(1.0)
ff.stdin.close(); ff.wait()
dur = t / FPS

# ── audio: voice + clicks only ─────────────────────────────────────────────
sr = 48000; a = np.zeros(int(dur * sr) + sr)
tick = np.random.default_rng(1).normal(0, 1, int(0.02 * sr)) * np.exp(-np.arange(int(0.02 * sr)) / sr * 260)
for c, v in clicks:
    i = int(c * sr); a[i:i + len(tick)] += 0.42 * v * tick
for at, p in voice:
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", p, "-f", "s16le", "-ar", str(sr), "-ac", "1", "-"])
    v = np.frombuffer(raw, np.int16).astype(np.float32) / 32768
    i = int(at * sr); a[i:i + len(v)] += v[:len(a) - i] * 1.1
a = np.clip(a[:int(dur * sr)], -1, 1)
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(sr), "-ac", "1", "-i", "-",
    "-i", OUTF + ".v.mp4", "-map", "1:v", "-map", "0:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
    "-shortest", "-movflags", "+faststart", OUTF], input=(a * 32767).astype(np.int16).tobytes(), check=True)
os.remove(OUTF + ".v.mp4")
json.dump({"duration": dur, "clicks": len(clicks), "voice": voice}, open(OUTF + ".json", "w"), indent=1)
print("film", round(dur, 2), "s,", len(clicks), "clicks")
