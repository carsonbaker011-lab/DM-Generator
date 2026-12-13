# Match-cut video: "A Century of Faces"

68 public-domain portraits (1841–1962) from Digital Commonwealth / Boston Public Library.
Every face is automatically aligned so the eyes land in the same spot on screen, which turns each cut into a match cut.

    pip install "opencv-python-headless<5" numpy pillow
    python3 harvest.py raw 40        # search + download (no-known-restrictions photos only)
    python3 align.py raw frames      # face/eye detection, alignment, chronological order
    python3 render.py frames out     # grain, push-in, year stamps, shutter clicks -> out/a_century_of_faces.mp4

Output: `out/a_century_of_faces.mp4` (1080x1350, 35 s). Sources: `CREDITS.md`.
