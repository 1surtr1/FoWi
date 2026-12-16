#!/usr/bin/env python3
import concurrent.futures as cf, hashlib, json, re, subprocess, time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
M=ROOT/'data/historical/vwap-dva-flow-context/manifest.json'
m=json.loads(M.read_text())
def run(row):
    url=row['url']+'.CHECKSUM'
    p=subprocess.run(['curl','--fail','--location','--silent','--show-error','--max-time','35',url],capture_output=True,text=True)
    if p.returncode:return {'url':url,'status':'checksum_fetch_failed','error':p.stderr[-200:]}
    match=re.search(r'([0-9a-fA-F]{64})\s+\*?([^\s]+)',p.stdout)
    if not match:return {'url':url,'status':'checksum_parse_failed','body':p.stdout[:200]}
    expected=match.group(1).lower(); name=match.group(2)
    actual=row['sha256'].lower()
    return {'url':url,'status':'match' if expected==actual else 'mismatch','expected':expected,'actual':actual,'filename':name,'archive':row['path']}
rows=[x for x in m['files'] if x.get('status') in ('downloaded','cached')]
print('VERIFYING',len(rows),'archive sidecar checksums',flush=True)
t=time.time();done=[]
with cf.ThreadPoolExecutor(max_workers=20) as pool:
    fs=[pool.submit(run,x) for x in rows]
    for i,f in enumerate(cf.as_completed(fs),1):
      v=f.result();done.append(v)
      if i%100==0 or i==len(fs):print('PROGRESS',i,'ok',sum(x['status']=='match' for x in done),'errors',sum(x['status']!='match' for x in done),flush=True)
summary={'total':len(done),'verified':sum(x['status']=='match' for x in done),'errors':sum(x['status']!='match' for x in done),'failures':[x for x in done if x['status']!='match'],'elapsed':round(time.time()-t,1)}
Path(ROOT/'data/historical/vwap-dva-flow-context/checksum-verification.json').write_text(json.dumps({'summary':summary,'results':done},indent=2)+'\n')
print('CHECKSUM_SUMMARY',json.dumps(summary),flush=True)
raise SystemExit(0 if summary['errors']==0 else 2)
