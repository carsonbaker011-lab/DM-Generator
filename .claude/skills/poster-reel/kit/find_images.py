"""Search the Met Museum for public-domain images.   python3 find_images.py "Louis XVI armchair" "Phrygian cap" ..."""
import sys,json,urllib.request,urllib.parse
from concurrent.futures import ThreadPoolExecutor as T
B="https://collectionapi.metmuseum.org/public/collection/"
def g(u):
    try: return json.load(urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":"poster-reel/1.0"}),timeout=12))
    except Exception as e: return {"err":str(e)}
def q(s):
    d=g(B+"v1.1/search?"+urllib.parse.urlencode(dict(q=s,hasImages="true",limit=12)))
    ids=(d.get("objectIDs") or [])[:12]; out=["== "+s+" "+str(d.get("err",""))]
    for i in ids:
        o=g(B+f"v1/objects/{i}")
        if o.get("isPublicDomain") and o.get("primaryImage"): out.append(f"  {i} {o['title'][:60]} | {o['objectDate']} | {o['primaryImage']}")
    return "\n".join(out)
with T(4) as ex: print("\n".join(ex.map(q,sys.argv[1:])))
