"""Synthesized score locked to the cut grid: sub drone, kick on the beat,
ticks on every cut, noise riser, final impact. Muxes onto the video."""
import json, os, subprocess, sys, numpy as np
OUT = sys.argv[1]; T = json.load(open(os.path.join(OUT, "_timing.json")))
CLICKS_ONLY = bool(os.environ.get("CLICKS_ONLY"))
sr = 48000; n = int(T["dur"] * sr); t = np.arange(n) / sr; a = np.zeros((n, 2))
rng = np.random.default_rng(5)
def env(x, k): return np.exp(-x * k)
s0, s1 = T["seq_start"], T["seq_end"]
# drone: two detuned saws filtered by a moving average, swelling over the sequence
sw = np.clip((t - 0.2) / (s1 - 0.2), 0, 1) ** 1.5
drone = sum(np.sin(2 * np.pi * f * t + p) for f, p in [(41.2, 0), (41.6, 1), (61.7, 2), (82.4, .5)]) / 4
on = (t < s1 + 0.05).astype(float)
a += (0.10 + 0.18 * sw)[:, None] * drone[:, None] * on[:, None]
# kick on every beat (0.5 s) from the start of the sequence
def kick(at, amp):
    i = int(at * sr); L = int(0.45 * sr); x = np.arange(L) / sr
    f = 45 + 110 * env(x, 30); ph = 2 * np.pi * np.cumsum(f) / sr
    s = np.sin(ph) * env(x, 7) * amp
    j = min(n, i + L); a[i:j] += s[:j - i, None]
b = s0
while b < s1 - 0.01: kick(b, 0.55); b += 0.5
# ticks on each cut, panned slightly alternating
tick = rng.normal(0, 1, int(0.02 * sr)) * env(np.arange(int(0.02 * sr)) / sr, 260)
for k, c in enumerate(T["cuts"]):
    i = int(c * sr); j = min(n, i + len(tick)); pan = 0.35 if k % 2 else -0.35
    a[i:j, 0] += 0.22 * (1 - pan) * tick[:j - i]; a[i:j, 1] += 0.22 * (1 + pan) * tick[:j - i]
# riser: filtered noise over the final 4 s of the sequence
RL = min(4, s1 - s0 if s1 > s0 else 4)
rs = (t > s1 - RL) & (t < s1)
noise = rng.normal(0, 1, n); noise = np.convolve(noise, np.ones(8) / 8, "same")
a += (0.25 * np.clip((t - (s1 - RL)) / RL, 0, 1) ** 2 * rs * noise)[:, None]
# open hit + final impact with long tail
hits = [(0.0, 0.7, 2.2), (s1, 1.0, 1.1)] + ([] if os.environ.get("SHORT") else [(T["dur"] - 3.0, 0.35, 1.6)])
for at, amp, dec in hits:
    i = int(at * sr); L = min(n - i, int(4 * sr)); x = np.arange(L) / sr
    s = (np.sin(2 * np.pi * (32 + 40 * env(x, 12)) * x) * 0.9 + 0.3 * rng.normal(0, 1, L) * env(x, 9)) * env(x, dec) * amp
    a[i:i + L] += s[:, None]
if CLICKS_ONLY:                                   # only the per-cut ticks, nothing else
    a = np.zeros((n, 2))
    for k, c in enumerate(T["cuts"]):
        i = int(c * sr); j = min(n, i + len(tick)); pan = 0.35 if k % 2 else -0.35
        a[i:j, 0] += 0.5 * (1 - pan) * tick[:j - i]; a[i:j, 1] += 0.5 * (1 + pan) * tick[:j - i]
a = np.tanh(a * 1.3) * 0.85
pcm = (a * 32767).astype(np.int16).tobytes()
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(sr), "-ac", "2", "-i", "-",
    "-i", os.path.join(OUT, "_v.mp4"), "-map", "1:v", "-map", "0:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
    "-shortest", "-movflags", "+faststart", os.path.join(OUT, os.environ.get("NAME", "a_century_in_a_breath") + ".mp4")], input=pcm, check=True)
os.remove(os.path.join(OUT, "_v.mp4")); os.remove(os.path.join(OUT, "_timing.json"))
print("done")
