"""TIME v3 — narration over plain black with big white grainy captions (words appear
as they are spoken), each line followed by its own fast, aligned match cut.
Sound: the voice lines + one click per cut.
Usage: python3 film3.py <scratch_dir> <out.mp4>"""
import json, os, subprocess, sys, numpy as np
from PIL import Image, ImageDraw, ImageFont

# reuse the aligned shot pools + grade from film2 (everything above its timeline)
S_DIR, OUTF = sys.argv[1], sys.argv[2]
src2 = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "film2.py")).read().split("# ── timeline")[0]
sys.argv = ["film2.py", S_DIR, OUTF]; exec(src2)
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "film2.py")).read().split("END_BLACK = 1.3")[1].split("ff = subprocess")[0])

VO = S + "vo/"
# (line wav, clip start in the full take, [(word, absolute start)], match-cut pool, cut seconds, frames per shot)
LINES = [
    (1, 0.00, [("TIME.", 0.24)], "clocks", 2.0, 3),
    (2, 2.25, [("DEVELOPMENT.", 2.32)], "progress", 4.6, None),
    (3, 4.35, [("OVER", 4.48), ("TIME…", 4.80), ("WE", 5.92), ("DEVELOPED.", 6.08)], "ages", 1.75, 3),
    (4, 7.74, [("IT", 7.76), ("TOOK", 8.0), ("US", 8.16), ("TEN", 8.4), ("THOUSAND", 8.8), ("YEARS", 9.36),
               ("TO", 9.76), ("GET", 9.92), ("FROM", 10.08), ("ROLLING", 10.32), ("A", 10.64), ("STONE…", 10.8)], "stones", 1.75, 3),
    (5, 11.94, [("…TO", 12.128), ("THIS.", 12.24)], "modern", 1.5, 3),
    (6, 13.63, [("BUT", 13.8), ("EVERY", 14.0), ("ONE", 14.32), ("OF", 14.48), ("US", 14.64), ("GETS", 14.88), ("THE", 15.12),
                ("SAME", 15.36), ("THING", 15.76), ("THE", 16.08), ("FIRST", 16.24), ("HUMAN", 16.56), ("GOT.", 16.88)], "faces", 3.0, 3),
    (7, 18.28, [("ABOUT", 18.4), ("FOUR", 18.88), ("THOUSAND", 19.2), ("WEEKS.", 19.68)], "clocks2", 2.0, 3),
    (8, 21.29, [("THE", 21.427), ("WHEEL", 21.52), ("TOOK", 22.0), ("TEN", 22.32), ("THOUSAND", 22.64), ("YEARS.", 23.12)], "wheels", 2.5, 3),
    (9, 24.62, [("WHAT", 24.72), ("ARE", 24.88), ("YOU", 25.04), ("GOING", 25.2), ("TO", 25.44), ("BUILD…", 25.84),
                ("WITH", 26.267), ("YOURS?", 26.4)], "build+yours", 2.0, 3),
]
POOLS["build+yours"] = POOLS["build"][:6] + POOLS["yours"][:4]
CAP_PAD = 0.35                      # black + caption held this long after the voice ends

FONT_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fonts", "gildadisplay.ttf")
import cv2
def word_alpha(word):
    """One big word in a high-contrast display serif, slightly widened, with a grainy sprayed halo
    (sharp core + soft blur), plus a downward smear on one letter: the look of the reference."""
    size = 250
    while True:
        F = ImageFont.truetype(FONT_PATH, size)
        im = Image.new("L", (W * 2, PH), 0); d = ImageDraw.Draw(im)
        tw = d.textlength(word, font=F) * 1.14
        if tw < W * 0.86 or size < 90: break
        size -= 10
    bb = d.textbbox((0, 0), word, font=F); x0 = 40
    d.text((x0, PH / 2 - (bb[1] + bb[3]) / 2), word, fill=255, font=F)
    a = np.asarray(im, np.float32)[:, :int(x0 + d.textlength(word, font=F) + 80)] / 255
    a = cv2.resize(a, (int(a.shape[1] * 1.14), PH), interpolation=cv2.INTER_AREA)   # wider letterforms
    out = np.zeros((PH, W), np.float32); ox = (W - a.shape[1]) // 2
    out[:, max(0, ox):max(0, ox) + min(W, a.shape[1])] = a[:, :min(W, a.shape[1])]
    r = np.random.default_rng(abs(hash(word)) % 2**32)
    halo = np.maximum(cv2.GaussianBlur(out, (0, 0), 6) * 1.4, cv2.GaussianBlur(out, (0, 0), 18) * 0.95)
    # smear one letter downward like the dissolving glyph in the reference
    if len(word) > 3:
        cols = np.nonzero(out.max(0) > 0.5)[0]
        if len(cols):
            c0 = cols[0] + int((cols[-1] - cols[0]) * r.uniform(0.25, 0.65)); band = slice(c0, c0 + size // 2)
            sm = cv2.blur(out[:, band], (9, 81)); sm = np.roll(sm, 30, 0)
            halo[:, band] = np.maximum(halo[:, band], sm * 1.1); out[:, band] *= 0.55
    return np.clip(np.maximum(out, halo), 0, 1), out

def emit_caption_word(alpha_core):
    """Stochastic stipple: every pixel lights with probability = alpha (fresh grain every frame)."""
    global t
    alpha, core = alpha_core
    u = rng.random((PH, W), dtype=np.float32)
    lit = (alpha ** 1.3 > u).astype(np.float32)
    a = 245 * np.maximum(lit, (core > 0.85) * (u > 0.08)) + rng.normal(0, 6, (PH, W)).astype(np.float32)
    a = np.roll(np.roll(a, rng.integers(-1, 2), 0), rng.integers(-2, 3), 1)
    g = np.clip(a, 0, 255).astype(np.uint8)
    canvas[:] = 0; canvas[BAR:BAR + PH] = g[..., None]; ff.stdin.write(canvas.tobytes()); t += 1

ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
    "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-crf", "27", "-preset", "medium", "-tune", "grain",
    "-pix_fmt", "yuv420p", OUTF + ".v.mp4"], stdin=subprocess.PIPE)
canvas = np.zeros((H, W, 3), np.uint8)
t = 0; cuts = []; voice = []
def emit(pic):
    global t
    canvas[:] = 0; canvas[BAR:BAR + PH] = finish(pic); ff.stdin.write(canvas.tobytes()); t += 1
def emit_caption(pic):
    """Plain black + white grainy letters: no colour grade, just film grain and a touch of gate weave."""
    global t
    a = pic * (0.92 + 0.08 * rng.random(pic.shape, dtype=np.float32)) + rng.normal(0, 7, pic.shape).astype(np.float32)
    a = np.roll(np.roll(a, rng.integers(-1, 2), 0), rng.integers(-2, 3), 1)
    g = np.clip(a, 0, 255).astype(np.uint8)
    canvas[:] = 0; canvas[BAR:BAR + PH] = g[..., None]; ff.stdin.write(canvas.tobytes()); t += 1
def wav_len(p): return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p]))

emit_caption(np.zeros((PH, W), np.float32)); emit_caption(np.zeros((PH, W), np.float32))
for n, clip0, words, pool_name, cut_sec, fps_shot in LINES:
    p = f"{VO}l{n}.wav"; L = wav_len(p); t0 = t / FPS
    voice.append((t0, p))
    n_frames = int(round((L + CAP_PAD) * FPS)); cache_cap = {}
    for f in range(n_frames):                      # black + caption, words appear as spoken
        now = clip0 + f / FPS
        cur = [w for w, ws in words if ws - 0.03 <= now]
        word = cur[-1] if cur else words[0][0]             # one word on screen at a time
        if word not in cache_cap: cache_cap[word] = word_alpha(word)
        emit_caption_word(cache_cap[word])
    pool = POOLS[pool_name]; F = int(round(cut_sec * FPS))
    if fps_shot is None:
        k = max(1, F // 2); idx = np.linspace(0, len(pool) - 1, k).round().astype(int)
        shots = [(pool[i], 2) for i in idx]; shots[-1] = (shots[-1][0], 2 + F - 2 * k)
    else:
        k = max(1, F // fps_shot); shots = [(pool[i % len(pool)], fps_shot) for i in range(k)]
        shots[-1] = (shots[-1][0], fps_shot + F - k * fps_shot)
    j = 0
    for path, nf in shots:                         # the match cut
        cuts.append(t / FPS); im = load(path)
        for f in range(nf):
            emit(zoom(im, 1.0 + 0.05 * j / max(1, F - 1))); j += 1
cuts.append(t / FPS)
for _ in range(int(1.2 * FPS)): emit_caption(np.zeros((PH, W), np.float32))
ff.stdin.close(); ff.wait()
dur = t / FPS

sr = 48000; a = np.zeros(int(dur * sr))
for at, p in voice:
    v = np.frombuffer(subprocess.check_output(["ffmpeg", "-v", "error", "-i", p, "-f", "s16le", "-ar", str(sr), "-ac", "1", "-"]), np.int16).astype(np.float32) / 32768
    i = int(at * sr); a[i:i + len(v)] += v[:len(a) - i] * 1.1
tick = np.random.default_rng(1).normal(0, 1, int(0.02 * sr)) * np.exp(-np.arange(int(0.02 * sr)) / sr * 260)
for c in cuts:
    i = int(c * sr); j = min(len(a), i + len(tick)); a[i:j] += 0.3 * tick[:j - i]
a = np.clip(a, -1, 1)
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(sr), "-ac", "1", "-i", "-",
    "-i", OUTF + ".v.mp4", "-map", "1:v", "-map", "0:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
    "-shortest", "-movflags", "+faststart", OUTF], input=(a * 32767).astype(np.int16).tobytes(), check=True)
os.remove(OUTF + ".v.mp4")
print("film", round(dur, 2), "s,", len(cuts), "cuts,", len(voice), "voice lines")
