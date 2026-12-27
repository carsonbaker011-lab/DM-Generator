"""Cut the subject out of archive images and turn it black-and-white.
   python3 cutout.py [--fill] OUTDIR image1.jpg image2.png ...      (pip install rembg onnxruntime pillow scipy)
   --fill: close holes inside the subject. Use it for people (white shirts get punched out), not for chairs or railings."""
import os, sys
from PIL import Image, ImageOps
from rembg import new_session, remove
Image.MAX_IMAGE_PIXELS = None
FILL = '--fill' in sys.argv; sys.argv = [x for x in sys.argv if x != '--fill']
out = sys.argv[1]; os.makedirs(out, exist_ok=True); s = new_session('isnet-general-use')
for f in sys.argv[2:]:
    im = ImageOps.exif_transpose(Image.open(f)).convert('RGB'); im.thumbnail((1500, 1500))
    o = remove(im, session=s)
    a = o.getchannel('A').point(lambda v: max(0, min(255, int((v - 60) * 255 / 150))))   # tighten soft halos, fill half-see-through areas
    if FILL:
        import numpy as np; from scipy.ndimage import binary_closing, binary_fill_holes
        m = np.array(a); solid = np.pad(m > 128, 40); solid = binary_fill_holes(binary_closing(solid, iterations=12))[40:-40, 40:-40]
        a = Image.fromarray(np.where(solid & (m < 255) & binary_fill_holes(solid), np.maximum(m, 255 * solid), m).astype('uint8'))
    g = ImageOps.autocontrast(ImageOps.grayscale(o.convert('RGB')), cutoff=.5)
    r = Image.merge('RGBA', (g, g, g, a)).crop(a.point(lambda v: 255 if v > 40 else 0).getbbox())
    p = f"{out}/{os.path.splitext(os.path.basename(f))[0]}.webp"; r.save(p, quality=88); print(p, r.size)
