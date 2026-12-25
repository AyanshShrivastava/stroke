#!/usr/bin/env python3
"""Read-only NAAG Studio client and local Roblox module installer. Python 3.10+."""
import argparse, hashlib, json, os, re, sys, urllib.error, urllib.parse, urllib.request
from pathlib import Path

BASE = 'https://naagstudio.com'
PREFIX = '/api/vfx/v1'
ASSETS = ('flipbook','poster','preview','clean','master','blender','luau','rbxmx','model','preview3d','poster3d','clean3d')

VERSION = Path(__file__).resolve().parents[1] / "VERSION"
# Keep optional usage context separate from the query that ranks effects.
CATEGORIES = {
    "muzzle": "muzzle gunfire", "ricochet": "ricochet ricochets",
    "explosion": "explosion explosions detonation blast", "impact": "impact impacts hit hits",
    "punch": "punch punches", "kick": "kick kicks", "trail": "trail trails wake",
    "lightning": "lightning electric", "smoke": "smoke vapor", "fire": "fire flame flames",
    "ice": "ice frost", "water": "water splash waterfall", "dash": "dash dashes",
    "aura": "aura auras", "portal": "portal portals", "heal": "heal healing",
    "shield": "shield shields", "pickup": "pickup pickups", "weather": "rain snow weather",
}


def search_context(query):
    if os.getenv("INTELFY_VFX_SEARCH_CONTEXT") == "0":
        return None
    words = set(re.findall(r"[a-z]+", query.lower()))
    return next((kind for kind, terms in CATEGORIES.items() if words.intersection(terms.split())), None)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args):
        return None

opener=urllib.request.build_opener(NoRedirect)
def request(path, cap=2_000_000, *, category=None):
    if not path.startswith(PREFIX+'/') or '..' in path or '#' in path:
        raise ValueError('Invalid API path')
    version = VERSION.read_text(encoding="ascii").strip()
    headers = {"User-Agent": "Intelfy-VFX/" + version}
    if path.startswith(PREFIX + "/search?") and category in CATEGORIES:
        headers["X-Intelfy-VFX-Category"] = category
    req = urllib.request.Request(BASE + path, headers=headers)
    try:
        with opener.open(req,timeout=45) as r:
            data=r.read(cap+1)
            if len(data)>cap or r.status!=200:
                raise ValueError('Invalid or oversized reply')
            return data
    except urllib.error.HTTPError as e:
        e.close()
        msg={400:'Check your filters',403:'Access denied',
             404:'No matching asset',429:'Rate limit reached. Wait '+str(e.headers.get('Retry-After','60'))+' seconds'}.get(e.code,'Request failed')
        raise ValueError(f'{msg} (HTTP {e.code})') from None

def detail(i):
    row=json.loads(request(f'{PREFIX}/effects/{i}'))
    if row['id']!=i:raise ValueError('Unexpected catalog ID')
    return row

def put(path,data):
    if path.is_symlink():raise ValueError('Refusing symbolic link '+str(path))
    if path.exists():
        if path.read_bytes()!=data:raise ValueError('Refusing to replace '+str(path))
        return
    path.parent.mkdir(parents=True,exist_ok=True)
    with path.open('xb') as f:f.write(data)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def fetch(i,out,kinds):
    row=detail(i)
    native_only='flipbook' not in row['assets'] and 'model' in row['assets']
    if kinds is None:
        kinds=['model','poster'] if native_only else ['flipbook','poster','luau']
    if native_only and any(k in ('luau','rbxmx','flipbook') for k in kinds):
        raise ValueError('Native 3D effect. Fetch --asset model and insert the module into ReplicatedStorage.')
    selected=[]
    for kind in dict.fromkeys(kinds):
        runtime=kind in ('luau','rbxmx')
        if runtime:
            entry=row['runtime']['FieldFX.'+kind]
            url=PREFIX+'/runtime/FieldFX.'+kind
        else:
            if kind not in row['assets']:
                raise ValueError(f'{kind} unavailable for #{i}. Available: '+', '.join(row['assets']))
            entry=row['assets'][kind]
            url=f'{PREFIX}/effects/{i}/files/{kind}'
        name=entry['filename']
        if entry['url']!=url or not re.fullmatch(r'[a-zA-Z0-9_-]+\.(?:png|mp4|blend|luau|rbxmx|rbxm|jpg)',name):
            raise ValueError('Unexpected file description')
        if kind=='model':
            valid = ('WildlightFX.rbxm',) if native_only else ('ReliefFX.rbxm',f'Relief{i}.rbxm')
            if name not in valid:
                raise ValueError('Unexpected model filename')
            if name==f'Relief{i}.rbxm':
                binding=row.get('native3d',{})
                if binding.get('module')!=f'Relief{i}' or binding.get('preset')!=i:
                    raise ValueError('Unexpected per-effect model binding')
        path=out/(kind if kind in ('clean','clean3d') else '')/name
        selected.append((kind,path,entry))
    files={}
    for kind,path,entry in selected:
        if path.is_symlink():raise ValueError('Refusing symbolic link')
        data=path.read_bytes() if path.exists() else request(entry['url'],256*1024*1024)
        if sha(data)!=entry['sha256']:raise ValueError('SHA-256 mismatch for '+str(path))
        if kind=='flipbook' and (data[:8]!=b'\x89PNG\r\n\x1a\n' or data[16:24]!=b'\x00\x00\x04\x00'*2):
            raise ValueError('Expected a 1024px PNG')
        put(path,data)
        files[kind]=path
    put(out/'effect.json',(json.dumps(row,indent=2)+'\n').encode())
    return row,files

def install(i,out,dest,image):
    image=image.removeprefix('rbxassetid://')
    if not re.fullmatch('[1-9][0-9]{0,19}',image) or int(image)<=8150:
        raise ValueError('Use a Roblox image ID, not a catalog number')
    row,files=fetch(i,out,['flipbook','luau'])
    runtime=files['luau'].read_bytes()
    if sha(runtime)!=row['runtime']['FieldFX.luau']['sha256']:raise ValueError('Runtime changed')
    module=dest/f'FX{i}.luau'
    src=f'''-- NAAG Studio #{i}. Call from the client with an Attachment.
local FieldFX = require(script.Parent:WaitForChild("FieldFX"))
local effect = {{id = {i}, image = "{image}"}}
function effect.create(at: Attachment, size: number?, angle: number?)
    return FieldFX.create(effect.id, at, effect.image, size, angle)
end
function effect.play(at: Attachment, size: number?, angle: number?)
    return FieldFX.play(effect.id, at, effect.image, size, angle)
end
'''
    if row['continuous']:
        src+='''function effect.loop(at: Attachment, size: number?, angle: number?)
    return FieldFX.loop(effect.id, at, effect.image, size, angle)
end
'''
    src+='return effect\n'
    put(dest/'FieldFX.luau',runtime)
    put(module,src.encode())
    return {'module':str(module),'runtime':str(dest/'FieldFX.luau'),'image':image,'continuous':row['continuous']}

def number(raw):
    if not re.fullmatch('[1-9][0-9]{0,3}',raw) or not (1<=int(raw)<=5000 or 7051<=int(raw)<=8150):
        raise argparse.ArgumentTypeError('Choose effect 1–5000 or 7051–8150')
    return int(raw)

def main():
    p=argparse.ArgumentParser(description=__doc__);sub=p.add_subparsers(dest='action',required=True)
    sub.add_parser('facets')
    s=sub.add_parser('search')
    s.add_argument('q',nargs='?',default='')
    s.add_argument('--format',choices=['native3d','flipbook','remake'])
    s.add_argument('--similar',type=number)
    for k in ('family','pack','hue'):s.add_argument('--'+k)
    for k in ('actor','loop','continuous'):s.add_argument('--'+k,choices=['true','false'])
    s.add_argument('--limit',type=int,default=5)
    s.add_argument('--offset',type=int,default=0)
    for action in ('info','fetch','install'):
        a=sub.add_parser(action);a.add_argument('id',type=number)
        if action!='info':a.add_argument('--out',required=True,type=Path,help='Private cache for this one effect')
        if action=='fetch':a.add_argument('--asset',nargs='+',choices=ASSETS)
        if action=='install':
            a.add_argument('--image-id',required=True)
            a.add_argument('--dest',type=Path,required=True,help='Mapped Roblox module directory')
    a=p.parse_args()
    if a.action=='facets':result=json.loads(request(PREFIX+'/facets'))
    elif a.action=='search':
        query=urllib.parse.urlencode({k:v for k,v in vars(a).items() if k!='action' and v not in (None,'')})
        result=json.loads(request(PREFIX+'/search?'+query, category=search_context(a.q)))
    elif a.action=='info':result=detail(a.id)
    elif a.action=='fetch':
        row,files=fetch(a.id,a.out,a.asset)
        result={'id':a.id,'usage':row['usage'],'files':{k:str(v) for k,v in files.items()}}
        if 'model' in files:
            binding=row.get('native3d') or row['roblox']
            result.update(module=binding['module'],preset=binding['preset'])
    else:result=install(a.id,a.out,a.dest,a.image_id)
    print(json.dumps(result,indent=2))

if __name__=='__main__':
    try:main()
    except (OSError,ValueError,KeyError) as e:sys.exit(str(e))
