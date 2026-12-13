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
