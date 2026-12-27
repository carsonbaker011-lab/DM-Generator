import OpenEXR, numpy as np
def read(p):
    """premultiplied linear BGRA float32"""
    with OpenEXR.File(str(p)) as f:
        ch=f.channels(); k=next(iter(ch)); a=ch[k].pixels if k in('RGBA','RGB') else np.stack([ch[c].pixels for c in 'RGBA' if c in ch],-1)
        a=a.astype('f'); 
        if a.shape[2]==3: a=np.dstack([a,np.ones(a.shape[:2],'f')])
        return a[...,[2,1,0,3]].copy()
