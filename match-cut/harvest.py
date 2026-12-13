"""Harvest public-domain historical portraits from Digital Commonwealth
(Boston Public Library's statewide digital library) — items flagged
'No known copyright restrictions' only."""
import json, os, sys, time, urllib.parse, urllib.request

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
UA = {"User-Agent": "HistoryMatchCut/1.0 (educational video project)"}
BASE = "https://www.digitalcommonwealth.org/search.json"
IIIF = "https://iiif.digitalcommonwealth.org/iiif/2/{}/full/full/0/default.jpg"

def get(url, tries=4):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                return r.read()
        except Exception as e:
            print("  retry", i, e, file=sys.stderr); time.sleep(2 * (i + 1))
    return None

manifest = []
decades = list(range(1840, 1970, 10))
per = int(sys.argv[2]) if len(sys.argv) > 2 else 24
QUERIES = ["portrait", "portrait woman", "portrait man", "tintype", "carte de visite", "cabinet card", "daguerreotype", "ambrotype", "studio portrait", "head and shoulders"]
for d in decades:
    for q in QUERIES:
        params = [("q", q), ("per_page", str(per)),
                  ("f[reuse_allowed_ssi][]", "no restrictions"),
                  ("f[genre_basic_ssim][]", "Photographs"),
                  ("range[date_facet_yearly_itim][begin]", str(d)),
                  ("range[date_facet_yearly_itim][end]", str(d + 9))]
        raw = get(BASE + "?" + urllib.parse.urlencode(params))
        if not raw: continue
        for item in json.loads(raw).get("data", []):
            a = item["attributes"]; img = a.get("exemplary_image_ssi")
            if not img or any(m["id"] == item["id"] for m in manifest): continue
            path = os.path.join(OUT, img.replace(":", "_") + ".jpg")
            years = a.get("date_facet_yearly_itim") or [d]
            manifest.append({"id": item["id"], "file": path,
                "title": a.get("title_info_primary_tsi", ""),
                "date": (a.get("date_tsim") or [str(years[0])])[0],
                "year": years[0], "years": years,
                "institution": (a.get("physical_location_ssim") or [""])[0],
                "rights": a.get("rights_ss", ""),
                "url": "https://www.digitalcommonwealth.org/search/" + item["id"]})
        print(d, q, len(manifest), flush=True)
from concurrent.futures import ThreadPoolExecutor
def fetch(m):
    if os.path.exists(m["file"]): return m
    img = os.path.basename(m["file"])[:-4].replace("_", ":", 1)
    data = get(IIIF.format(img))
    if not data or data[:2] != b"\xff\xd8": return None
    open(m["file"], "wb").write(data); return m
with ThreadPoolExecutor(12) as ex:
    manifest = [m for m in ex.map(fetch, manifest) if m]
print("downloaded", len(manifest))
json.dump(manifest, open(os.path.join(OUT, "manifest.json"), "w"), indent=1)
