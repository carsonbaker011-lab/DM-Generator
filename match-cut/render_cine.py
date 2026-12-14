"""Cinematic render: 1920x1080 with 2.39:1 scope bars, 24 fps, every shot 2-4
frames on a 120 BPM grid, split-tone grade, grain, gate weave, flicker,
light flashes on the downbeats, year counter in the bar, synthesized score."""
import json, os, subprocess, sys, numpy as np
from PIL import Image, ImageDraw, ImageFont

FR, OUT = sys.argv[1], sys.argv[2]
FPS, W, H, PH = 24, 1920, 1080, 804
BAR = (H - PH) // 2
order = json.load(open(os.path.join(FR, "order.json")))
rng = np.random.default_rng(3)
F_SANS = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
F_SERIF = "/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf"
f_year = ImageFont.truetype(F_SANS, 26); f_title = ImageFont.truetype(F_SERIF, 64); f_sub = ImageFont.truetype(F_SANS, 22)

# rhythm: 3 frames per shot (16th notes at 120 BPM); every 4th bar do a 2-2 double-time burst
# one bar = 2 s = 48 frames: normally 16 shots x 3 frames; every 4th bar doubles to 24 shots x 2 frames
pattern, bar = [], 0
while len(pattern) < len(order):
    pattern += [2] * 24 if bar % 4 == 3 else [3] * 16; bar += 1
durs = pattern[:len(order)]
SHORT = float(os.environ.get("SHORT", 0))          # SHORT=<seconds>: no cards, fixed 3-frame cuts, final hold
if SHORT:
    total = int(SHORT * FPS); hold = 18
    per = max(2, (total - hold) // max(1, len(order) - 1))
    order = order[:(total - hold) // per + 1]
    durs = [per] * (len(order) - 1) + [total - per * (len(order) - 1)]
    if all("dur" in m for m in order): durs = [m["dur"] for m in order]

yy, xx = np.mgrid[0:PH, 0:W].astype(np.float32)
vig = np.clip(1 - 0.42 * (((xx - W / 2) / (W / 2)) ** 2 + ((yy - PH / 2) / (PH / 1.15)) ** 2), 0.35, 1)
def tone(gray):
    """B&W -> split tone: cool shadows, warm highlights, lifted blacks, soft roll-off."""
    x = gray / 255.0
    x = 0.04 + 0.92 * (x ** 1.05)
    r = x + 0.045 * x * (1 - x) * 4 * (x > 0.5) + 0.02 * x
    g = x + 0.01 * x
    b = x - 0.03 * x + 0.035 * (1 - x) * (x < 0.5)
    return np.clip(np.stack([r, g, b], -1) * 255, 0, 255)

ffmpeg = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
    "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-crf", "25", "-preset", "slow",
    "-tune", "grain", "-pix_fmt", "yuv420p", os.path.join(OUT, "_v.mp4")], stdin=subprocess.PIPE)
canvas = np.zeros((H, W, 3), np.uint8)
def emit(pic_rgb, year=None, label=None):
    canvas[:] = 0; canvas[BAR:BAR + PH] = pic_rgb
    if year is not None:
        im = Image.fromarray(canvas); d = ImageDraw.Draw(im)
        t = " ".join(str(year)); d.text((W - 80 - d.textlength(t, font=f_year), H - BAR + 52), t, fill=(200, 192, 178), font=f_year)
        ffmpeg.stdin.write(im.tobytes())
    else: ffmpeg.stdin.write(canvas.tobytes())

def text_card(lines, alpha):
    im = Image.new("L", (W, PH), 0); d = ImageDraw.Draw(im); y = PH / 2 - 45 * len(lines)
    for t, f in lines:
        d.text(((W - d.textlength(t, font=f)) / 2, y), t, fill=int(230 * alpha), font=f); y += 95
    return np.asarray(im, np.float32)

def finish(gray, t, flash=0.0):
    a = gray * vig * (1 + rng.normal(0, 0.02)) + flash * 90
    a = a + rng.normal(0, 8, a.shape).astype(np.float32)          # grain
    dx, dy = rng.integers(-2, 3), rng.integers(-1, 2)              # gate weave
    a = np.roll(np.roll(a, dy, 0), dx, 1)
    return tone(np.clip(a, 0, 255)).astype(np.uint8)

t = 0; cut_times = []
OPEN = 0 if SHORT else int(FPS * 2.0)                              # cold open = 1 bar
for k in range(OPEN):
    al = min(1, k / 8) * min(1, (OPEN - k) / 6)
    emit(finish(text_card([(f"{' '.join(str(order[0]['year']))}   —   {' '.join(str(order[-1]['year']))}", f_title)], al), t)); t += 1
for n, m in enumerate(order):
    pic = np.asarray(Image.open(os.path.join(FR, f"{m['frame']:03d}.png")).convert("L"), np.float32)
    cut_times.append(t / FPS)
    for k in range(durs[n]):
        if m.get("seq"): pic = np.asarray(Image.open(m["seq"][min(k, len(m["seq"]) - 1)]).convert("L"), np.float32)
        z = (1 + 0.10 * t / (SHORT * FPS)) if SHORT else 1 + 0.015 * k   # SHORT: one continuous push so circles stay locked
        if z > 1:
            im = Image.fromarray(pic.astype(np.uint8)); cw, ch = W / z, PH / z
            pf = np.asarray(im.resize((W, PH), Image.BILINEAR, box=((W - cw) / 2, (PH - ch) / 2, (W + cw) / 2, (PH + ch) / 2)), np.float32)
        else: pf = pic
        flash = 0.35 if (n % 8 == 0 and k == 0) else 0.0
        if SHORT and n == len(order) - 1: pf = pf * min(1, max(0, (durs[n] - k) / 8))
        emit(finish(pf, t, flash), year=None if SHORT else m["year"]); t += 1
END_HOLD = 0 if SHORT else int(FPS * 0.5)
for k in range(END_HOLD): emit(np.zeros((PH, W, 3), np.uint8)); t += 1
CARD = 0 if SHORT else int(FPS * 3)
for k in range(CARD):
    al = min(1, k / 10) * min(1, (CARD - k) / 10)
    emit(finish(text_card([("A  CENTURY  IN  A  BREATH", f_title), ("photographs: Library of Congress, Prints & Photographs Division", f_sub)], al), t)); t += 1
ffmpeg.stdin.close(); ffmpeg.wait()
dur = t / FPS
json.dump({"cuts": cut_times, "seq_start": OPEN / FPS, "seq_end": cut_times[-1] if SHORT else cut_times[-1] + durs[-1] / FPS, "dur": dur}, open(os.path.join(OUT, "_timing.json"), "w"))
print("video", round(dur, 2), "s", len(order), "shots")
