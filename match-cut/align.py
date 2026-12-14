"""Detect one clear frontal face per photo, lock its eyes to fixed screen
positions (the match cut), and write aligned frames in chronological order."""
import json, os, sys, cv2, numpy as np

RAW, OUT = sys.argv[1], sys.argv[2]
W, H = int(os.environ.get("FW", 1080)), int(os.environ.get("FH", 1350))
IOD = float(os.environ.get("IOD", 0.20)) * W / 2         # half the eye distance on screen
EYE_L, EYE_R = (W / 2 - IOD, H * float(os.environ.get("EYEY", 0.42))), (W / 2 + IOD, H * float(os.environ.get("EYEY", 0.42)))
os.makedirs(OUT, exist_ok=True)
face_c = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
eye_c = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_eye.xml")

def eyes_for(gray):
    h0, w0 = gray.shape
    s = 1600 / max(h0, w0); g = cv2.resize(gray, None, fx=s, fy=s) if s < 1 else gray; s = min(s, 1)
    g = cv2.equalizeHist(g)
    faces = face_c.detectMultiScale(g, 1.08, 6, minSize=(int(0.12 * min(g.shape)),) * 2)
    if len(faces) != 1: return None
    x, y, w, h = faces[0]
    roi = g[y:y + int(h * 0.55), x:x + w]
    eyes = eye_c.detectMultiScale(roi, 1.05, 6, minSize=(w // 8, w // 8), maxSize=(w // 3, w // 3))
    if len(eyes) < 2: return None
    eyes = sorted(eyes, key=lambda e: -e[2])[:2]
    pts = sorted([(x + ex + ew / 2, y + ey + eh / 2) for ex, ey, ew, eh in eyes])
    (lx, ly), (rx, ry) = pts
    d = rx - lx
    if not (0.25 * w < d < 0.6 * w) or abs(ry - ly) > 0.15 * d: return None
    return np.array([(lx, ly), (rx, ry)]) / s, (w / s) / min(h0, w0)

man = json.load(open(os.path.join(RAW, "manifest.json")))
keep = []
for m in man:
    ys = m.get("years") or [m["year"]]
    if max(ys) - min(ys) > int(os.environ.get("MAXRANGE", 30)): continue           # skip vaguely dated photos
    m["year"] = round((min(ys) + max(ys)) / 2); m["approx"] = max(ys) != min(ys)
    img = cv2.imread(m["file"])
    if img is None: continue
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    r = eyes_for(gray)
    if not r: continue
    src, rel = r
    M, _ = cv2.estimateAffinePartial2D(src.astype(np.float32), np.float32([EYE_L, EYE_R]))
    scale = np.hypot(M[0, 0], M[0, 1])
    if scale > float(os.environ.get("MAXSCALE", 4)): continue                        # too tiny / would be mush
    out = cv2.warpAffine(gray, M, (W, H), flags=cv2.INTER_CUBIC, borderValue=0)
    mask = cv2.warpAffine(np.full(gray.shape, 255, np.uint8), M, (W, H))
    if mask.mean() / 255 < float(os.environ.get("COVER", 0.85)): continue          # face too close to edge of photo
    m["score"] = float(rel); keep.append((m, out))
print("faces found", len(keep), "of", len(man))
# one per year at most, chronological
keep.sort(key=lambda t: (t[0]["year"], -t[0]["score"]))
seen, final, thumbs = [], [], []
for m, out in keep:
    if sum(1 for y in seen if y == m["year"]) >= 3: continue
    th = cv2.resize(out, (54, 68)).astype(np.float32).ravel(); th = (th - th.mean()) / (th.std() + 1e-6)
    if any(float(np.dot(th, p)) / th.size > 0.85 for p in thumbs): continue   # near-duplicate sitter/shot
    thumbs.append(th)
    seen.append(m["year"]); final.append((m, out))
for i, (m, out) in enumerate(final):
    cv2.imwrite(os.path.join(OUT, f"{i:03d}.png"), out); m["frame"] = i
json.dump([m for m, _ in final], open(os.path.join(OUT, "used.json"), "w"), indent=1)
print("frames", len(final), [m["year"] for m, _ in final])
