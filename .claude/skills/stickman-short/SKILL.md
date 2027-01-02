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
`bank/<slug>/` holds recorded videos waiting to be animated: `script.txt`, `vo.mp3`, `words.json`, and `meta.json` (title, title-bar text, `status`). To make one, write `bank/<slug>/scenes.js` and follow steps 5-7. Set `status` to `queued` with the YouTube video id (or Buffer post id) once it is scheduled, then commit and push.

- **New recordings:** save `script.txt` and `meta.json` first, generate one take per script on one ElevenLabs flow, read the run status once it is done, then `python3 kit/fetch_vo.py STATUS.json` and `words.py` on each (4 at a time at most). CHECK lines that are only numbers or names are normal; whole missing phrases are not.
- **Posting straight to YouTube (preferred once `python3 kit/youtube.py check` works):** render, write title and description to `meta.json`, then `kit/youtube.py upload FILE META --at TIME`. It checks the channel and refuses repeats. Never print the `YT_*` codes. Do not also queue the same video in Buffer.
- **Posting with Metricool (what works, since Dec 30, 2026):** brand id 9428532. Host the file with Buffer `upload_asset` (max 100 MB; PUT the bytes), then `createScheduledPost` with `media` = `https://buffer-media-uploads.s3.amazonaws.com/6b3308e2b51509394187b1fa/<asset id>`, autoPublish true, `youtubeData` type `short` or `video`, category EDUCATION, madeForKids false. `videoThumbnailUrl` takes a JPG the same way (long video). The owner said never to ask before posting.
  - Free plan: 20 scheduled posts a month, so budget 1 long video a week plus about 15 Shorts.
  - Metricool's YouTube upload quota is shared by all its users and resets at midnight Pacific (2 AM Edmonton). An 11:14 PM post failed with "Quota exceeded"; 2:20 AM, 8:00 AM and 12:30 PM (Dec 31) worked. Use 8:00 AM first and 12:30 PM as the second slot; nothing later has proved itself.
  - Always confirm on the channel's public page. Move a failed post with `updateScheduledPost`; never repost one that is live.
- **Buffer's free plan cannot auto-publish to YouTube** since Dec 29, 2026 (phone reminders only, and only if the owner asks). Use it for file hosting.
- **Posting with Buffer (backup):** `upload_asset` (file), PUT the bytes, then `create_post` on the Stuff Explained channel: automatic, addToQueue, type short, category 27, public, madeForKids false. The free plan holds 10 posts.
- **Do not post** a video with unreadable text, a wrong fact, sound out of sync, or shots reused from another video. Skipping a slot is better.
- **Licence:** only voice recorded while the ElevenLabs paid plan is active may be used on a monetised channel. Free-plan audio may not.

## Weekly long video (6-8 min, landscape)
One per week, folder `long/<slug>/`. One continuous story with new scenes, not Shorts joined together. Record it in chapters. `stick.js` is laid out for vertical, so any project under `long/` renders on a 1920x1080 stage (same ground line, no title bar); `long/<slug>/common.js` is shared by its parts. Render each part, then join them with ffmpeg. Buffer: type regularVideo, up to 15 min and 100 MB.

**Thumbnails (the owner wants yellow and wants them very good):** write `long/<slug>/thumbs.js` with 3 different concepts, run `node kit/thumb.js long/<slug> OUTDIR`, and look at `check.png`. Buffer's YouTube post has no thumbnail field, so send the JPGs to the owner to add in YouTube Studio.
- Yellow `#FFD60A` works through brightness contrast: black 13:1, navy 11:1, purple 6.6:1 and blue 5:1 are strong. Red 3.4:1 is for big shapes only. Never put white (1.4), orange (1.8) or pink (1.3) straight on yellow: use a black outline or a white disc with a black edge.
- Purple and blue sit opposite yellow, so use one of them as the second colour. Yellow plus one partner plus black and white, then at most one small red accent.
- Yellow should own the subject or the background, not both equally everywhere. Rotate the layout (yellow field, yellow glow on navy, yellow/purple split) so the channel page does not look templated.
- One big face with a clear emotion, one object, 2-3 words that add to the title instead of repeating it. `big(..., {max})` keeps text inside the frame. Keep the bottom right clear for the time badge.
- It must read at 168x94 and in greyscale, and must show something that is really in the video.
- Brows: a negative tilt looks worried, a positive tilt looks angry.
- **Owner's favourite so far: `c_who` ("WHO WROTE IT?")** in `long/seven-paradoxes/thumbs.js`. What it does: two characters in conflict, one object between them, yellow/purple split, a short question. Lead with that kind of idea, but change the characters, object, question and layout each week. It is the chosen thumbnail for "7 Paradoxes That Break Your Brain", so the fight over the book must be a main thread of that video.

## Benchmarks from YouTube Studio (owner's screenshots, Dec 30, 2026)
- "Never Reach the Door" (63K views, 64 days, about 60 s long): average view 0:51, 67.4% stayed, 32.6% swiped.
- "Two Pizzas" (1.6K views, 6 hours, 50 s long): average view 0:41, 74.4% stayed, 25.6% swiped. At 18 hours: 78.4% stayed, and 6.2K views by the next night.
- Most of the other Shorts stop at 1.3-1.6K views. Both hits (Door, Heap) are everyday things that stop making sense, so lean that way, but this is a small sample. Open on the strange part with something already moving.
- Jan 1, 2027, three Shorts of 48-50 s compared. Views are from the night of Dec 31, watch stats from about a day after posting:
  - Two Pizzas: 79.1% stayed, average 0:41 (82% of the video), 6.2K views. Opens on the outcome: "This guy starved to death between two pizzas."
  - Potato: 64.8% stayed, average 0:42 (86%), 1.3K views. Opens on setup: "You have a hundred pounds of potatoes." Those who stayed watched as well as on pizza, so the opening is the weak part.
  - Crocodile: 56.0% stayed, average 0:35 (73%), 1.4K views. Opens as a story, then a logic puzzle in quotes. Weak opening and weak middle.
- **So, as a working rule (three videos, not proof):** the first sentence states the strange result, the first frame shows it without sound, and both use an object everyone knows. No "you have", no scene setting, no word puzzles. Aim for 75%+ stayed.
- **Animate next, in this order:** slow-line, headphones, mirror-eyes, full-glass, run-in-rain, paper-moon, heavy-phone, new-road, missing-socks, rope-earth, coin-rotation. Leave word-logic ones (raven, surprise-quiz, barber, toxin) for last. Rewrite a weak first line and record it again only while the ElevenLabs plan is active.
- Likes (owner's numbers, Jan 1, 2027): Door about 4 per 100 views (2.5K on 63K), Pizza about 1 per 100 (70 on 6.3K), even though Pizza had fewer swipes. The owner thinks likes decide how far a Short goes after the first test. Unproven with two videos, but worth testing: make it about the viewer, end on a real payoff, and ask for a like in a few Shorts, not all.
- Lamp: 1.8K views about 14 hours after posting (Jan 1, 2027, 8:00 AM slot). Posting slots so far: 8:00 AM and 12:30 PM both worked.
