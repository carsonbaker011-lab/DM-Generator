"""python3 words.py PROJECT -> words.json [{w,s,e}] timed from vo.mp3 (needs faster-whisper, numpy, ffmpeg)."""
import sys, json, subprocess, numpy as np
from faster_whisper import WhisperModel
p = sys.argv[1]
raw = subprocess.run(['ffmpeg','-v','error','-i',f'{p}/vo.mp3','-ac','1','-ar','16000','-f','f32le','-'],capture_output=True,check=True).stdout
segs,_ = WhisperModel('small.en',compute_type='int8').transcribe(np.frombuffer(raw,np.float32),word_timestamps=True,condition_on_previous_text=False)
out = [dict(w=w.word.strip(),s=round(w.start,2),e=round(w.end,2)) for s in segs for w in s.words]
json.dump(out,open(f'{p}/words.json','w'),indent=0)
print(' '.join(f"{i}:{x['w']}@{x['s']}" for i,x in enumerate(out)))

# --- line up with script.txt (keeps punctuation, spelling) and pull starts out of silences ---
import os, re, difflib
if os.path.exists(f'{p}/script.txt'):
    sc = re.sub(r'\[[^\]]*\]','',open(f'{p}/script.txt').read()).split()
    n = lambda w: {'10':'ten'}.get(re.sub(r'\W','',w.lower()),re.sub(r'\W','',w.lower()))
    a,b = [n(w) for w in sc],[n(x['w']) for x in out]
    res=[None]*len(sc)
    for i,j,k in difflib.SequenceMatcher(None,a,b,autojunk=False).get_matching_blocks():
        for q in range(k): res[i+q]=dict(out[j+q],w=sc[i+q])
    for i,r in enumerate(res):
        if r is None:
            s=res[i-1]['e'] if i else 0
            res[i]=dict(w=sc[i],s=s,e=s+.2); print('CHECK unmatched word',i,sc[i])
    x=np.frombuffer(raw,np.float32); h=160
    db=20*np.log10(np.sqrt((x[:len(x)//h*h].reshape(-1,h)**2).mean(1))+1e-6)
    for i,r in enumerate(res):
        k=int(r['s']*100); lim=int((res[i+1]['s'] if i+1<len(res) else len(db)/100)*100)-8
        while k<min(lim,len(db)) and db[k]<-38: k+=1
        r['s']=round(k/100,2); r['e']=max(r['e'],r['s']+.1)
    json.dump(res,open(f'{p}/words.json','w'),indent=0)
    print('ALIGNED',' '.join(f"{i}:{r['w']}@{r['s']}" for i,r in enumerate(res)))
