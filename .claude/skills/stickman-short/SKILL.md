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

## The bank and the nightly run
`bank/<slug>/` holds recorded videos waiting to be animated: `script.txt`, `vo.mp3`, `words.json`, and `meta.json` (title, title-bar text, `status`). To make one, write `bank/<slug>/scenes.js` and follow steps 5-7. Set `status` to `queued` with the Buffer post id once it is in the queue, then commit and push.

- **New recordings:** save `script.txt` and `meta.json` first, generate one take per script on one ElevenLabs flow, read the run status once it is done, then `python3 kit/fetch_vo.py STATUS.json` and `words.py` on each (4 at a time at most). CHECK lines that are only numbers or names are normal; whole missing phrases are not.
- **Posting:** Buffer `upload_asset` (file), PUT the bytes, then `create_post` on the Stuff Explained channel: automatic, addToQueue, type short, category 27, public, madeForKids false. The free plan holds 10 posts.
- **Do not post** a video with unreadable text, a wrong fact, sound out of sync, or shots reused from another video. Skipping a slot is better.
- **Licence:** only voice recorded while the ElevenLabs paid plan is active may be used on a monetised channel. Free-plan audio may not.
