"""Render the eye-locked match-cut sequence: slow start, accelerating cuts,
year stamp, film grain, vignette, slow push-in, and a shutter-click track."""
import json, os, subprocess, sys, numpy as np
from PIL import Image, ImageDraw, ImageFont

FR, OUT = sys.argv[1], sys.argv[2]
W, H, FPS = 1080, 1350, 30
used = json.load(open(os.path.join(FR, "used.json")))
n = len(used)
SERIF = "/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf"
SERIF_I = "/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf"
f_year = ImageFont.truetype(SERIF, 64); f_small = ImageFont.truetype(SERIF_I, 30)
f_title = ImageFont.truetype(SERIF, 78)

# durations (frames): ease from 0.9 s down to 0.13 s, last frame held
durs = [max(4, round(FPS * (0.9 - 0.77 * (i / max(1, n - 2)) ** 0.6))) for i in range(n)]
durs[-1] = FPS * 2

yy, xx = np.mgrid[0:H, 0:W]
vig = 1 - 0.55 * (((xx - W / 2) / (W / 2)) ** 2 + ((yy - H * 0.45) / (H / 1.6)) ** 2)
vig = np.clip(vig, 0.25, 1)
rng = np.random.default_rng(7)

def text_frame(lines, fonts, alpha=1.0):
    im = Image.new("L", (W, H), 0); d = ImageDraw.Draw(im)
    y = H / 2 - 60 * len(lines) / 2
    for t, f in zip(lines, fonts):
        w = d.textlength(t, font=f); d.text(((W - w) / 2, y), t, fill=int(235 * alpha), font=f); y += 100
    return np.asarray(im, np.float32)

def grade(a, k):
    a = a * vig + rng.normal(0, 9, a.shape)                    # grain
    a *= 1 + rng.normal(0, 0.015)                              # flicker
    return np.clip(a, 0, 255).astype(np.uint8)

ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "gray",
    "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-pix_fmt", "yuv420p", "-c:v", "libx264",
    "-crf", "28", "-preset", "slow", "-tune", "grain", "-movflags", "+faststart", os.path.join(OUT, "video_only.mp4")], stdin=subprocess.PIPE)
cuts, t = [], 0
title = ["A Century of Faces", ""]
for k in range(int(FPS * 2.2)):                                # title card
    a = min(1, k / 15, (FPS * 2.2 - k) / 12)
    ff.stdin.write(grade(text_frame(title + [f"{used[0]['year']} – {used[-1]['year']}"], [f_title, f_small, f_small], a), k).tobytes()); t += 1
total_frames = sum(durs)
for i, m in enumerate(used):
    base = Image.open(os.path.join(FR, f"{m['frame']:03d}.png")).convert("L")
    cuts.append(t / FPS)
    for k in range(durs[i]):
        z = 1 + 0.06 * (t / (total_frames + 66))                # continuous push-in across cuts
        cw, ch = W / z, H / z
        x0, y0 = (W - cw) / 2, H * 0.42 - ch * 0.42
        im = base.resize((W, H), Image.BICUBIC, box=(x0, y0, x0 + cw, y0 + ch))
        d = ImageDraw.Draw(im)
        d.text((60, H - 140), ("c. " if m.get("approx") else "") + str(m["year"]), fill=235, font=f_year)
        if i == n - 1:
            fade = min(1, max(0, (k - FPS) / (FPS * 0.9)))
            arr = np.asarray(im, np.float32) * (1 - fade)
        else: arr = np.asarray(im, np.float32)
        ff.stdin.write(grade(arr, t).tobytes()); t += 1
credit = ["Photographs: Digital Commonwealth / Boston Public Library", "and partner Massachusetts institutions", "No known copyright restrictions"]
for k in range(FPS * 3):
    a = min(1, k / 15, (FPS * 3 - k) / 15)
    ff.stdin.write(grade(text_frame(credit, [f_small] * 3, a), t).tobytes()); t += 1
ff.stdin.close(); ff.wait()
dur = t / FPS

# audio: low drone + a shutter click on every cut
sr = 48000; a = np.zeros(int(dur * sr))
tt = np.arange(len(a)) / sr
a += 0.05 * np.sin(2 * np.pi * 55 * tt) * np.minimum(1, tt / 2) * np.minimum(1, (dur - tt) / 2)
a += 0.03 * np.sin(2 * np.pi * 82.4 * tt) * np.minimum(1, tt / 2) * np.minimum(1, (dur - tt) / 2)
click = np.random.default_rng(1).normal(0, 1, int(0.035 * sr)) * np.exp(-np.linspace(0, 9, int(0.035 * sr)))
for c in cuts:
    s = int(c * sr); a[s:s + len(click)] += 0.35 * click[:len(a) - s]
a = np.clip(a, -1, 1)
pcm = (a * 32767).astype(np.int16).tobytes()
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(sr), "-ac", "1", "-i", "-",
    "-i", os.path.join(OUT, "video_only.mp4"), "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-shortest",
    os.path.join(OUT, "a_century_of_faces.mp4")], input=pcm, check=True)
os.remove(os.path.join(OUT, "video_only.mp4"))
print("rendered", round(dur, 1), "s,", n, "photos")
