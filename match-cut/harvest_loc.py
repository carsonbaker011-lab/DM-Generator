"""Harvest photos of historical moments from the Library of Congress Prints &
Photographs Online Catalog. Only collections the Library marks as having no
known restrictions on publication are kept."""
import json, os, re, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
UA = {"User-Agent": "HistoryMatchCut/1.0 (educational video project)"}
# Harris & Ewing, Bain News, National Photo Co., Civil War negatives, FSA/OWI,
# U.S. News & World Report, NYWT&S: all "no known restrictions on publication".
OK = {"hec", "ggbain", "npcc", "cwpb", "cwp", "fsa", "fsac", "ds", "nywts", "owi"}

MOMENTS = [  # (query, approx year, label)
    ("gettysburg", 1863, "Gettysburg"), ("antietam", 1862, "Antietam"),
    ("lincoln", 1864, "Lincoln"), ("civil war cannon", 1864, "Civil War"),
    ("brooklyn bridge construction", 1880, "Brooklyn Bridge"),
    ("statue of liberty", 1886, "Statue of Liberty"),
    ("ellis island immigrants", 1907, "Ellis Island"),
    ("wright brothers", 1909, "Wright Brothers"), ("airplane flight 1910", 1910, "Early flight"),
    ("titanic", 1912, "Titanic"), ("suffrage parade", 1913, "Suffrage"),
    ("suffragists", 1917, "Suffrage"), ("panama canal", 1913, "Panama Canal"),
    ("world war soldiers 1918", 1918, "World War I"), ("armistice", 1918, "Armistice"),
    ("zeppelin", 1915, "Zeppelin"), ("ford assembly", 1923, "Assembly line"),
    ("lindbergh", 1927, "Lindbergh"), ("ku klux klan parade washington", 1925, "1925"),
    ("bonus army", 1932, "Bonus Army"), ("breadline", 1932, "Depression"),
    ("dust storm", 1936, "Dust Bowl"), ("migrant mother", 1936, "Migrant Mother"),
    ("hindenburg", 1937, "Hindenburg"), ("dust bowl farmer", 1937, "Dust Bowl"),
    ("empire state building", 1931, "Empire State"), ("pearl harbor", 1941, "Pearl Harbor"),
    ("aircraft factory women", 1942, "Home front"), ("bomber production", 1942, "Home front"),
    ("tanks world war", 1943, "World War II"), ("v-j day", 1945, "V-J Day"),
    ("atomic bomb", 1945, "Atomic age"), ("jackie robinson", 1947, "Jackie Robinson"),
    ("rocket launch", 1958, "Space race"), ("martin luther king", 1963, "Civil rights"),
    ("march on washington", 1963, "March on Washington"), ("civil rights demonstration", 1963, "Civil rights"),
    ("kennedy", 1961, "Kennedy"), ("astronaut", 1962, "Space race"),
    ("march on washington 1963", 1963, "March on Washington"), ("civil rights march", 1963, "Civil rights"),
    ("gettysburg dead", 1863, "Gettysburg"), ("civil war soldiers", 1863, "Civil War"),
    ("brooklyn bridge", 1883, "Brooklyn Bridge"), ("statue of liberty construction", 1884, "Statue of Liberty"),
    ("golden gate bridge construction", 1936, "Golden Gate"), ("sit-in lunch counter", 1960, "Sit-ins"),
    ("space capsule", 1962, "Space race"), ("john f. kennedy", 1961, "Kennedy"),
    ("roosevelt speech", 1933, "FDR"), ("eisenhower", 1953, "Eisenhower"),
    ("baseball game crowd", 1924, "Baseball"), ("parade crowd", 1919, "Parade"),
]

CHECK = {"cph", "civwar", "stereo", "ppmsca", "pga", "matpc", "ppmsc", "highsm"}   # mixed rights: check each item
FREE = ("no known restrictions", "no copyright restriction known", "no known copyright", "public domain")
RC = os.path.join(OUT, "rights_cache.json")
rcache = json.load(open(RC)) if os.path.exists(RC) else {}
def rights_ok(item_url):
    if item_url in rcache: return rcache[item_url]
    raw = get(item_url + "?fo=json", 2)
    if not raw: return False
    try: txt = json.loads(raw)["item"].get("rights_information", "") or ""
    except Exception: return False
    rcache[item_url] = ok = any(f in txt.lower() for f in FREE)
    if len(rcache) % 20 == 0: json.dump(rcache, open(RC, "w"))
    return ok

if len(sys.argv) > 3: MOMENTS = [tuple(x) for x in json.load(open(sys.argv[3]))]

def get(url, tries=4):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r: return r.read()
        except Exception as e: time.sleep(2 * (i + 1))
    return None

per = int(sys.argv[2]) if len(sys.argv) > 2 else 40
items, seen = [], set()
def search(m):
    q, yr, label = m
    raw = get("https://www.loc.gov/pictures/search/?" + urllib.parse.urlencode({"q": q, "fo": "json", "c": per}))
    out = []
    if not raw: return out
    for r in json.loads(raw).get("results", []):
        cols = set(r.get("collection") or [])
        if not OK & cols:
            if not CHECK & cols or not rights_ok(r["links"]["item"]): continue
        full = (r.get("image") or {}).get("full", "")
        if not full.endswith("r.jpg"): continue
        y = re.search(r"(1[89]\d\d)", r.get("created_published_date", "") or "")
        out.append({"pk": r["pk"], "title": r.get("title", ""), "label": label,
                    "year": int(y.group(1)) if y else yr, "date": r.get("created_published_date", ""),
                    "img": full[:-5] + "v.jpg", "img_small": full, "url": r["links"]["item"],
                    "credit": r.get("creator") or "", "collection": r.get("collection")})
    print(q, len(out), flush=True); return out
with ThreadPoolExecutor(8) as ex:
    for res in ex.map(search, MOMENTS):
        for it in res:
            if it["pk"] not in seen: seen.add(it["pk"]); items.append(it)

def fetch(it):
    p = os.path.join(OUT, it["pk"] + ".jpg"); it["file"] = p
    if os.path.exists(p): return it
    for u in (it["img"], it["img_small"]):
        d = get(u, 2)
        if d and d[:2] == b"\xff\xd8": open(p, "wb").write(d); return it
    return None
with ThreadPoolExecutor(12) as ex: items = [i for i in ex.map(fetch, items) if i]
json.dump(rcache, open(RC, "w"))
json.dump(items, open(os.path.join(OUT, "manifest.json"), "w"), indent=1)
print("downloaded", len(items))
