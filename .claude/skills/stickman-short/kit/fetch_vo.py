"""python3 fetch_vo.py STATUS.json -> downloads finished ElevenLabs takes into bank/<slug>/vo.mp3, matched by each script's opening words."""
import sys,json,re,subprocess,glob,os
t=open(sys.argv[1]).read(); d=json.loads(t[t.index('{'):t.rindex('}')+1]); print(d['status_counts'])
S={re.sub(r'\s+',' ',open(f).read())[:60]:os.path.dirname(f) for f in glob.glob('bank/*/script.txt')+glob.glob('long/*/*/script.txt')}
for g in d['generations']:
    k=re.sub(r'\s+',' ',re.sub(r'\[[^\]]*\] ?','',g['prompt']))[:60]; p=S.get(k)
    if not p: print('NO SCRIPT FOR',k); continue
    if os.path.exists(p+'/vo.mp3') or 'content_url' not in g: continue
    subprocess.run(['curl','-sSf','-o',p+'/vo.mp3',g['content_url']],check=True); print(p,g['duration_secs'])
