# Match-cut video: "A Century of Faces"

68 public-domain portraits (1841–1962) from Digital Commonwealth / Boston Public Library.
Every face is automatically aligned so the eyes land in the same spot on screen, which turns each cut into a match cut.

    pip install "opencv-python-headless<5" numpy pillow
    python3 harvest.py raw 40        # search + download (no-known-restrictions photos only)
    python3 align.py raw frames      # face/eye detection, alignment, chronological order
    python3 render.py frames out     # grain, push-in, year stamps, shutter clicks -> out/a_century_of_faces.mp4

Output: `out/a_century_of_faces.mp4` (1080x1350, 35 s). Sources: `CREDITS.md`.

## v2: "A Century in a Breath" (cinematic, shape-matched)

200 Library of Congress photos of historical moments (Civil War → March on Washington), 16:9 with 2.39:1 scope bars, every shot 2–3 frames at 24 fps.
Each next shot is chosen *and framed* so its shapes and tones overlay the previous one.

    python3 harvest_loc.py loc 60            # LoC search by moment, rights-filtered
    python3 shapecut.py loc frames 200       # shape-matched ordering + framing
    python3 render_cine.py frames out && python3 score.py out

Output: `out/a_century_in_a_breath.mp4`. Sources: `CREDITS_LOC.md`.

## v3: "Circles of Progress" (5 s, circle-locked match cut)

26 public-domain photos of circles in human development (spinning wheel → cartwheel → water wheel → sundial → clocks → compass → ship's wheel → moon/telescope → gears/flywheels → Ferris wheel → record → car → engine → radar).
`circles2.py` (strict: front-on only, ellipse-fit to the outer rim) finds the dominant circle in each photo (Hough + edge-support check) and scales/positions it to the same centre and radius.

    python3 harvest_loc.py circ 50 queries.json; python3 harvest_dc.py circdc 30 queries.json
    python3 circles2.py circdc,circloc frames   # then curate against frames/qc guide rings
    SHORT=5 python3 render_cine.py frames out && SHORT=5 NAME=circles_of_progress python3 score.py out

## v4: "Circles of Progress" 8 s (boulder → supercar)

58 shots: boulder → rock → moon → millstone → grindstone → … → 1940s/50s car wheels → radar → NASA → Indy race wheel → modern Corvette race-car wheel, which locks on the ring and then pulls back to reveal the car.
`circle_pick.py` draws numbered circle proposals for hard photos (rough stone, glossy rims); `assemble.py` builds the curated sequence, rhythm (slow stone-age open → 3-frame body → 2-frame rush → reveal) and the final pull-back.

    python3 assemble.py && SHORT=8 python3 render_cine.py frames out && SHORT=8 NAME=circles_of_progress_8s python3 score.py out

## v5: "TIME" — full cinematic film (35 s)

`film.py` edits the whole piece: "Time." → clocks match cut → "Development." → Circles of Progress (boulder → race-car reveal) → boulder / "…to this" wheel → slow clocks → pocket watch "About four thousand weeks." → "The wheel took ten thousand years." → "What are you going to build… with yours?"
Voice: ElevenLabs (eleven_v4, voice "Alan Ace – Deep Cinematic Narrator"), one take split into lines (`out/TIME_voiceover.mp3`). Sound is voice + one click per cut only. Script: `SCRIPT_time.md`.

    python3 film.py clocks_dir circles_dir vo_dir out/TIME.mp4
