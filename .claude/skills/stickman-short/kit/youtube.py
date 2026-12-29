"""Upload straight to YouTube. Needs env YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN (never print them).
  python3 youtube.py check                                    -> which channel, last uploads and their views
  python3 youtube.py upload FILE.mp4 META.json [--at 2026-12-29T06:56:00-06:00] [--thumb T.jpg]
META.json: {"title": "...", "description": "...", "tags": []}. With --at the video stays private until that time, then goes public.
Without --at it is private for good: the saved access can upload and read, but cannot edit or delete."""
import sys,os,json,argparse,urllib.request as U,urllib.parse as P,urllib.error,datetime as D
API='https://www.googleapis.com/';CHANNEL='Stuff Explained'
def call(url,data=None,head=None,method=None):
    try:
        r=U.urlopen(U.Request(url,data=data,headers=head or {},method=method),timeout=300);b=r.read();return (json.loads(b) if b else {}),r.headers
    except urllib.error.HTTPError as e:
        try:j=json.loads(e.read());m=j.get('error_description') or (j['error'] if isinstance(j['error'],str) else j['error']['message'])
        except Exception:m='no detail'
        sys.exit(f'FAILED {e.code} at {url.split("?")[0]}: {m}')
def token():
    miss=[v for v in('YT_CLIENT_ID','YT_CLIENT_SECRET','YT_REFRESH_TOKEN') if not os.environ.get(v)]
    if miss:sys.exit('MISSING '+', '.join(miss))
    e=lambda k:os.environ[k].strip().strip('"\'')
    return call('https://oauth2.googleapis.com/token',P.urlencode(dict(client_id=e('YT_CLIENT_ID'),client_secret=e('YT_CLIENT_SECRET'),refresh_token=e('YT_REFRESH_TOKEN'),grant_type='refresh_token')).encode())[0]['access_token']
def state(h):
    it=call(API+'youtube/v3/channels?part=snippet,contentDetails,statistics&mine=true',head=h)[0].get('items') or sys.exit('No channel on this sign-in')
    ch=it[0];print('channel:',ch['snippet']['title'],'| subs',ch['statistics'].get('subscriberCount'))
    if ch['snippet']['title'].strip().lower()!=CHANNEL.lower():sys.exit('WRONG CHANNEL, stopping. The sign-in must pick '+CHANNEL)
    pl=call(API+'youtube/v3/playlistItems?part=contentDetails&maxResults=50&playlistId='+ch['contentDetails']['relatedPlaylists']['uploads'],head=h)[0]['items']
    ids=','.join(x['contentDetails']['videoId'] for x in pl)
    return call(API+'youtube/v3/videos?part=snippet,status,statistics&id='+ids,head=h)[0]['items'] if ids else []
a=argparse.ArgumentParser();a.add_argument('cmd',choices=['check','upload']);a.add_argument('file',nargs='?');a.add_argument('meta',nargs='?');a.add_argument('--at');a.add_argument('--thumb');o=a.parse_args()
h={'Authorization':'Bearer '+token()};vids=state(h)
if o.cmd=='check':
    for v in vids:print(v['id'],v['status']['privacyStatus'],v['status'].get('publishAt',''),v['statistics'].get('viewCount','0'),'views |',v['snippet']['title'])
    sys.exit()
m=json.load(open(o.meta))
for v in vids:
    if v['snippet']['title'].strip()==m['title'].strip():sys.exit(f'ALREADY UPLOADED as {v["id"]}, stopping')
st=dict(privacyStatus='private',selfDeclaredMadeForKids=False)
if o.at:
    t=D.datetime.fromisoformat(o.at)
    if t.tzinfo is None or t<=D.datetime.now(D.timezone.utc):sys.exit('--at must be in the future and have a UTC offset')
    st['publishAt']=t.astimezone(D.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
body=json.dumps(dict(snippet=dict(title=m['title'],description=m['description'],tags=m.get('tags',[]),categoryId='27'),status=st)).encode();data=open(o.file,'rb').read()
_,rh=call(API+'upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',body,{**h,'Content-Type':'application/json; charset=UTF-8','X-Upload-Content-Type':'video/mp4','X-Upload-Content-Length':str(len(data))})
v=call(rh['Location'],data,{**h,'Content-Type':'video/mp4'},'PUT')[0]
print('UPLOADED https://youtu.be/'+v['id'],json.dumps(v['status']))
if o.thumb:call(API+'upload/youtube/v3/thumbnails/set?videoId='+v['id'],open(o.thumb,'rb').read(),{**h,'Content-Type':'image/jpeg'});print('thumbnail set')
