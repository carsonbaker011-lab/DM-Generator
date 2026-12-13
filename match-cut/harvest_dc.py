"""Digital Commonwealth (Boston Public Library) harvest for a list of
(query, stage, label) tuples; 'no restrictions' photographs only."""
import json, os, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
OUT = sys.argv[1]; per = int(sys.argv[2]); Q = json.load(open(sys.argv[3])); os.makedirs(OUT, exist_ok=True)
UA = {"User-Agent": "HistoryMatchCut/1.0 (educational video project)"}
def get(u, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60) as r: return r.read()
        except Exception: time.sleep(2 * (i + 1))
def search(q):
    query, stage, label = q
    raw = get("https://www.digitalcommonwealth.org/search.json?" + urllib.parse.urlencode(
        [("q", query), ("per_page", per), ("f[reuse_allowed_ssi][]", "no restrictions")]))
    out = []
    for it in (json.loads(raw).get("data", []) if raw else []):
        a = it["attributes"]; img = a.get("exemplary_image_ssi")
        if not img: continue
        out.append({"pk": it["id"].replace(":", "_"), "title": a.get("title_info_primary_tsi", ""), "label": label, "year": stage,
            "date": (a.get("date_tsim") or [""])[0], "img": f"https://iiif.digitalcommonwealth.org/iiif/2/{img}/full/full/0/default.jpg",
            "url": "https://www.digitalcommonwealth.org/search/" + it["id"],
            "credit": (a.get("physical_location_ssim") or ["Digital Commonwealth"])[0], "collection": ["digitalcommonwealth"]})
    print(query, len(out), flush=True); return out
items, seen = [], set()
with ThreadPoolExecutor(6) as ex:
    for res in ex.map(search, Q):
        for i in res:
            if i["pk"] not in seen: seen.add(i["pk"]); items.append(i)
def fetch(i):
    p = os.path.join(OUT, i["pk"] + ".jpg"); i["file"] = p
    if os.path.exists(p): return i
    d = get(i["img"])
    if d and d[:2] == b"\xff\xd8": open(p, "wb").write(d); return i
with ThreadPoolExecutor(12) as ex: items = [i for i in ex.map(fetch, items) if i]
json.dump(items, open(os.path.join(OUT, "manifest.json"), "w"), indent=1); print("downloaded", len(items))
