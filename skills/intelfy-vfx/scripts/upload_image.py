#!/usr/bin/env python3
"""Explicit, single-image Open Cloud upload with resumable operation polling."""
import argparse,json,os,re,secrets,sys,time,urllib.request,urllib.error
from pathlib import Path
from vfx import opener,fetch,number,put,sha

def cloud(route,body=None,boundary=None):
    key=os.environ.get('ROBLOX_OPEN_CLOUD_API_KEY','').strip()
    if not key:raise ValueError('Missing ROBLOX_OPEN_CLOUD_API_KEY')
    headers={'x-api-key':key}
    if body:headers['Content-Type']='multipart/form-data; boundary='+boundary
    req=urllib.request.Request('https://apis.roblox.com/assets/v1/'+route,body,headers)
    try:
        with opener.open(req,timeout=45) as r:return json.loads(r.read(1000000))
    except urllib.error.HTTPError as e:
        raise ValueError(f'Roblox HTTP {e.code}. Check creator permissions and limits. No automatic retry.') from None

def publish(i,out,owner,creator):
    if not re.fullmatch('[1-9][0-9]{0,19}',creator):raise ValueError('Invalid creator ID')
    row,files=fetch(i,out,['flipbook'])
    data=files['flipbook'].read_bytes()
    if sha(data)!=row['assets']['flipbook']['sha256']:raise ValueError('File changed')
    state=out/f'roblox-{owner}-{creator}'
    done=state/'image.json'
    if done.exists():return json.loads(done.read_text())
    operation=state/'operation.json'
    if not operation.exists():
        state.mkdir(exist_ok=True,parents=True)
        marker=state/'submitted'
        if marker.exists():raise ValueError('Submission uncertain. Check Roblox before retrying to avoid duplicate uploads.')
        if not os.environ.get('ROBLOX_OPEN_CLOUD_API_KEY'):raise ValueError('Missing ROBLOX_OPEN_CLOUD_API_KEY')
        meta={'assetType':'Image','displayName':f'FX {i} '+row['name'][:35],'description':row['usage'],
              'creationContext':{'creator':{owner:creator},'expectedPrice':0}}
        b=secrets.token_hex(20)
        body=(f'--{b}\r\nContent-Disposition: form-data; name="request"\r\nContent-Type: application/json\r\n\r\n'+json.dumps(meta)+
              f'\r\n--{b}\r\nContent-Disposition: form-data; name="fileContent"; filename="fx-{i}.png"\r\nContent-Type: image/png\r\n\r\n').encode()+data+f'\r\n--{b}--\r\n'.encode()
        with marker.open('x') as f:f.write(sha(data))
        op=cloud('assets',body,b)
        put(operation,json.dumps({'path':op['path']}).encode())
    path=json.loads(operation.read_text())['path']
    if not re.fullmatch('operations/[a-zA-Z0-9_-]+',path):raise ValueError('Invalid operation')
    for _ in range(20):
        reply=cloud(path)
        if reply.get('error'):raise ValueError('Roblox rejected the operation. Check the creator dashboard.')
        if reply.get('done'):
            asset=reply.get('response',{})
            image=str(asset.get('assetId',''))
            if asset.get('assetType','Image')!='Image' or not image.isdigit():raise ValueError('Check the result in Roblox Creator Dashboard')
            record={'id':i,'imageId':image,owner:creator,'moderation':asset.get('moderationResult',{}).get('moderationState','unknown')}
            put(done,json.dumps(record).encode());return record
        time.sleep(3)
    raise ValueError('Upload pending. Run the same command to resume checking the saved operation.')

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('id',type=number);p.add_argument('--out',type=Path,required=True)
    g=p.add_mutually_exclusive_group(required=True);g.add_argument('--group');g.add_argument('--user')
    a=p.parse_args()
    try:print(json.dumps(publish(a.id,a.out,'groupId' if a.group else 'userId',a.group or a.user),indent=2))
    except (ValueError,OSError,KeyError) as e:sys.exit(str(e))
