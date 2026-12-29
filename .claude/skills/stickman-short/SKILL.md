---
name: stickman-short
description: Make code-drawn stickman YouTube Shorts for the Stuff Explained channel (paradoxes, thought experiments, "X explained"). Use when the user asks for a stickman video, a paradox short, or a new Stuff Explained upload.
---

# Stickman Short

Finished example: `examples/bootstrap/` (48 s, 22 shots). Every image is canvas code; the voice is ElevenLabs.

## Look
Black frame, title bar (orange topic + white EXPLAINED), 1080x1160 stage at y=380, flat colour per shot, big-headed stickman, bold word-by-word captions. One **orange object** is the star of each video (door, book) and stays orange. Dark limbs vanish on dark backgrounds: use mid-tones or a bright spotlight.

## What has worked (YouTube Studio, Dec 2026)
- Best: Zeno's door, 63.8k views, 1:07 long, 67.4% stayed, 76.8% average viewed. Next: Heap Paradox, 29k. Both turn the idea into an everyday object.
- On the Zeno video viewers left fastest in roughly the first 10 seconds and again near the end. So start inside the paradox, aim for 40-50 s, and have no outro.
- The last line runs into the first line so the Short loops.

## Each video must be its own thing
YouTube does not monetise channels whose videos feel interchangeable. Change the story, setting, star object, shot list and ending every time. Never re-skin an old `scenes.js`. Check the channel's past uploads for repeats, and fact-check every claim.

## Steps
1. `script.txt`: about 140-150 words, one sentence per idea. No quotes that nobody said.
2. Voice: ElevenLabs `eleven_v4`, voice Liam (`TX3LPaxmHKxFdv7VOQHJ`), one take. Save `vo.mp3`.
3. `python3 kit/words.py PROJECT` prints each word with its index and start time (needs `pip install faster-whisper`). Fix any CHECK line.
4. `scenes.js`: `scene(start, background, (t,l)=>{...}, {cam,punch})`, timed with `w(index)`; a new shot every 1.5-3 s. Sounds: `cue(time, name)`, names are in `kit/sound.py`. Characters: `man({x,y,s,pose,face,old,flip,held})`; poses are in `POSE`, `track()` moves between them.
5. `node kit/render.js PROJECT still OUT.jpg t1 t2 ...` and look at every shot before rendering.
6. `python3 kit/sound.py PROJECT`, then `node kit/render.js PROJECT video OUT.mp4` (about 30 s). The still or video step writes `cues.json`, so run one of them before the sound step.
7. Look at frames from the finished file.
