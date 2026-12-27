---
name: poster-reel
description: Make vertical "moving poster" reels about history, political ideologies or ideas - black-and-white archive cutouts, one accent colour, words that blur in on the voiceover, whip and dissolve cuts. Use when the user asks for a poster reel, a history or ideology edit, or "one like the chairs video".
---

# Poster reel

Finished examples: `examples/left-right/` ("Left and right started as chairs", 24.9 s) and `examples/marxism/` ("Twenty-three pages", 37.3 s: 17 archive images, flags, a pamphlet with flipping pages) and `examples/capitalism/` ("Never used the word", 42.95 s: surprise-fact hook, 48,000 counted marks, ending that loops into the opening). Copy a folder to start a new one, then change the hero object, palette and layouts so no two reels look alike.

## The style
- **A new poster every 1.5 to 3 s**, cut to the voiceover. 8 or 9 posters in 12 to 25 s.
- **Real images first.** The owner wants history reels full of actual archive photos, posters, paintings and flags: aim for a different real image on nearly every beat. Use drawn shapes to support them, not replace them. Original posters, paintings and flags can keep their colours.
- **Palette:** cream paper, near-black, and ONE accent. Photos are black and white, so the accent does all the work.
- **Each poster has** one hero cutout, one flat accent shape behind it (disc, square, plinth), one headline, and small print-style details (caption, rule, barcode, corner marks).
- **Headlines** build word by word. Each word blurs in as it is spoken. Small light lines first, then the key word 2 to 3 times bigger and bolder. The block climbs as lines land. Lowercase, very tight tracking.
- **Rhythm:** alternate paper and black. Include one near-empty frame and one frame with type too big for the page.
- **Cuts connect:** the disc stays while the person changes, the disc grows to fill the frame, the camera pans across one wide room, or the frame whips with motion blur.
- **Nothing stops:** cutouts drift and scale 1 to 2% while they hold.

## Finding the idea
Tell the story through one physical object (chairs for left and right). It opens the reel, changes meaning in the middle, and returns at the end. Script 45 to 60 words, short sentences, hook in the first 2 s.

**Hook:** open on the most surprising true fact, not on where the story begins. The hero face and the key word must be readable on frame 0 (it is also the cover). End on a line that runs back into the first one so the reel loops.

## Rules for politics and history
- Describe what each side asked or believed in words its own supporters would accept. Same layout, size and screen time for each.
- Comparing sides: pick an accent that belongs to none of them. One movement on its own: its historical colour is fine.
- Include both the harm and the influence, with specifics. Never let a graphic overstate a number (the Marxism reel does not use its "third of the world" dots for the death toll).
- Say "about" where sources disagree.
- Check every date, place and name, and that people fit the order the script claims. (In the example, Paris became Versailles and Locke became Mill.)
- Do not invent quotes. Put quotation marks only around sourced words.
- Do not alter real people's faces. Cut out, convert to black and white, and crop only.
- Use public-domain or CC0 images and list them in `CREDITS.md`.

## Steps
1. **Script**, then fact-check it.
2. **Voice.** Use ElevenLabs (the owner of this repo said there is no need to ask) or a supplied recording. ElevenLabs returns word timings; otherwise transcribe with faster-whisper. Save `vo.mp3` and `words.js`.
3. **Images:** `python3 kit/find_images.py "..."` (Met Museum), or Wikimedia Commons `Special:FilePath/<file>` (go slowly, it rate-limits; if its search is blocked, read the image names from Wikipedia article pages and fetch `thumb.wikimedia.org/.../1280px-NAME`; allowed widths are 500, 960, 1280, 1920). Then `python3 kit/cutout.py [--fill] PROJECT/img files...`. Use `--fill` for people.
4. **Posters:** write `scenes.js` with `scene`, `headline`, `micro`, `rule`, `disc`, `cut` from `kit/engine.js`. In headlines, `word@7` means "appear on word 7".
5. **Check stills:** `node kit/render.js PROJECT still OUTDIR 0.5 2 3.4 ...`, one or two per poster plus mid-cut. Keep text out of the right 120 px and bottom 350 px where Instagram puts its buttons, small captions too: put them no lower than y=1500.
6. **Sound:** `cues.json`: whoosh on whips, low hit on the big word, soft tick for counting, pop for labels, sub boom on the last word. No noise beds or drones.
7. **Render:** `bash kit/make.sh PROJECT name [music.mp3]`. Needs the ios-glass-ad skill for its sound library, plus Playwright and ffmpeg.
8. Send a phone copy of about 20 MB or less (`-crf 25 -maxrate 4500k`): a 44 MB file gave the owner download trouble.
9. Look at frames from the final file before sending it.

## The fast way (kit/lib.js)

The ten epics in `examples/` (caesar, joan, vikings and so on) are written with `kit/lib.js`, which sits on top of `engine.js`. Start a new reel from one of them.

- `S('spoken phrase', cut, background, (r,s)=>draw)` starts a scene when that phrase is said. Cuts and their sounds are placed for you.
- `T(s, x, y, [[size, weight, 'words as spoken']])` shows words when they are spoken. `21=twenty-one` shows one thing for another. An unmatched word stops with an error.
- `pic` and `card` pan across an image towards a focus point. `cutout`, `disc`, `slam` (years), `tag` (captions) and `layer` (canvas) do the rest. `geo`, `drawLand` and `route` draw real maps from a `land.js` coastline file.
- `node kit/check.js PROJECT OUTDIR [scene numbers]` saves two stills per scene and lists clipped, overlapping or low text. Look at the stills before rendering: faces must stay clear, and text must not cross the edge of a picture band.
- Keep the phone copy under about 20 MB. Write a `CREDITS.md`, and put photographers' names in the post caption.
- Hook pattern: open a question in the first three seconds, answer a small one every few scenes, hold the main answer until the last third, and end on a line that runs into the first.
