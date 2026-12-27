---
name: poster-reel
description: Make vertical "moving poster" reels about history, political ideologies or ideas - black-and-white archive cutouts, one accent colour, words that blur in on the voiceover, whip and dissolve cuts. Use when the user asks for a poster reel, a history or ideology edit, or "one like the chairs video".
---

# Poster reel

Finished example: `examples/left-right/` ("Left and right started as chairs", 24.9 s). Copy that folder to start a new one.

## The style
- **A new poster every 1.5 to 3 s**, cut to the voiceover. 8 or 9 posters in 12 to 25 s.
- **Palette:** cream paper, near-black, and ONE accent. Photos are black and white, so the accent does all the work.
- **Each poster has** one hero cutout, one flat accent shape behind it (disc, square, plinth), one headline, and small print-style details (caption, rule, barcode, corner marks).
- **Headlines** build word by word. Each word blurs in as it is spoken. Small light lines first, then the key word 2 to 3 times bigger and bolder. The block climbs as lines land. Lowercase, very tight tracking.
- **Rhythm:** alternate paper and black. Include one near-empty frame and one frame with type too big for the page.
- **Cuts connect:** the disc stays while the person changes, the disc grows to fill the frame, the camera pans across one wide room, or the frame whips with motion blur.
- **Nothing stops:** cutouts drift and scale 1 to 2% while they hold.

## Finding the idea
Tell the story through one physical object (chairs for left and right). It opens the reel, changes meaning in the middle, and returns at the end. Script 45 to 60 words, short sentences, hook in the first 2 s.

## Rules for politics and history
- Describe what each side asked or believed in words its own supporters would accept. Same layout, size and screen time for each.
- Pick an accent that is not the colour of any side shown.
- Check every date, place and name, and that people fit the order the script claims. (In the example, Paris became Versailles and Locke became Mill.)
- Do not invent quotes. Put quotation marks only around sourced words.
- Do not alter real people's faces. Cut out, convert to black and white, and crop only.
- Use public-domain or CC0 images and list them in `CREDITS.md`.

## Steps
1. **Script**, then fact-check it.
2. **Voice.** Ask before spending ElevenLabs credits, or use the user's own recording. ElevenLabs returns word timings; otherwise transcribe with faster-whisper. Save `vo.mp3` and `words.js`.
3. **Images:** `python3 kit/find_images.py "..."` (Met Museum), or Wikimedia Commons `Special:FilePath/<file>` (go slowly, it rate-limits). Then `python3 kit/cutout.py [--fill] PROJECT/img files...`. Use `--fill` for people.
4. **Posters:** write `scenes.js` with `scene`, `headline`, `micro`, `rule`, `disc`, `cut` from `kit/engine.js`. In headlines, `word@7` means "appear on word 7".
5. **Check stills:** `node kit/render.js PROJECT still OUTDIR 0.5 2 3.4 ...`, one or two per poster plus mid-cut. Keep text out of the right 120 px and bottom 350 px where Instagram puts its buttons, small captions excepted.
6. **Sound:** `cues.json`: whoosh on whips, low hit on the big word, soft tick for counting, pop for labels, sub boom on the last word. No noise beds or drones.
7. **Render:** `bash kit/make.sh PROJECT name [music.mp3]`. Needs the ios-glass-ad skill for its sound library, plus Playwright and ffmpeg.
8. Look at frames from the final file before sending it.
