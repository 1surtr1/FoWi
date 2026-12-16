#!/usr/bin/env python3
"""Download a fully independent Binance USD-M window for new contracts.

Fixed ex-ante design: Dec 1-15, 2026; symbols DOGE/XRP/ADA/LINK/AVAX/LTC/DOT/SEI;
datasets: 1m klines, OI metrics, aggTrades and public bookDepth bands.
Raw zips are checksum-verified against Binance Vision sidecars.
"""
from __future__ import annotations
import concurrent.futures as cf, hashlib, json, os, re, subprocess, tempfile, time, zipfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'data/historical/vwap-dva-independent-dec-2026'
SYMBOLS=['DOGEUSDT','XRPUSDT','ADAUSDT','LINKUSDT','AVAXUSDT','LTCUSDT','DOTUSDT','SEIUSDT']
DATES=[f'2026-12-{day:02d}' for day in range(1,16)]
KINDS=['klines','metrics','aggTrades','bookDepth']
BASE='https://data.binance.vision/data/futures/um/daily'
WORKERS=4

def sha256(p):
 h=hashlib.sha256()
 with p.open('rb') as f:
  for b in iter(lambda:f.read(1024*1024),b''):h.update(b)
 return h.hexdigest()
def get_url(kind,symbol,day):
 if kind=='klines':name=f'{symbol}-1m-{day}.zip';url=f'{BASE}/klines/{symbol}/1m/{name}'
 else:name=f'{symbol}-{kind}-{day}.zip';url=f'{BASE}/{kind}/{symbol}/{name}'
 return name,url
def fetch(job):
 kind,symbol,day=job;name,url=get_url(kind,symbol,day)
 target=OUT/kind/symbol/name;target.parent.mkdir(parents=True,exist_ok=True)
 if target.exists() and zipfile.is_zipfile(target):
  return {'kind':kind,'symbol':symbol,'date':day,'url':url,'path':str(target.relative_to(ROOT)),'bytes':target.stat().st_size,'sha256':sha256(target),'status':'cached'}
 fd,tmpname=tempfile.mkstemp(prefix='fowi-independent-',suffix='.zip',dir=target.parent);os.close(fd);tmp=Path(tmpname)
 try:
  p=subprocess.run(['curl','--fail','--location','--silent','--show-error','--retry','2','--max-time','180',url,'--output',str(tmp)],capture_output=True,text=True)
  if p.returncode:return {'kind':kind,'symbol':symbol,'date':day,'url':url,'status':'download_failed','error':p.stderr[-300:]}
  if not zipfile.is_zipfile(tmp):return {'kind':kind,'symbol':symbol,'date':day,'url':url,'status':'invalid_zip'}
  with zipfile.ZipFile(tmp) as z:
   names=[n for n in z.namelist() if n.lower().endswith('.csv')]
   if len(names)!=1:return {'kind':kind,'symbol':symbol,'date':day,'url':url,'status':'unexpected_csv_members','members':names}
   info=z.getinfo(names[0])
   with z.open(names[0]) as f:header=f.readline().decode('utf-8-sig','replace').strip()
  digest=sha256(tmp);os.replace(tmp,target)
  return {'kind':kind,'symbol':symbol,'date':day,'url':url,'path':str(target.relative_to(ROOT)),'bytes':target.stat().st_size,'uncompressedBytes':info.file_size,'sha256':digest,'header':header,'status':'downloaded'}
 except Exception as e:return {'kind':kind,'symbol':symbol,'date':day,'url':url,'status':'error','error':repr(e)}
 finally:tmp.unlink(missing_ok=True)
def verify(row):
 url=row['url']+'.CHECKSUM'
 p=subprocess.run(['curl','--fail','--location','--silent','--show-error','--max-time','30',url],capture_output=True,text=True)
 if p.returncode:return {'url':url,'status':'checksum_fetch_failed','error':p.stderr[-200:]}
 m=re.search(r'([0-9a-fA-F]{64})\s+\*?([^\s]+)',p.stdout)
 if not m:return {'url':url,'status':'checksum_parse_failed','body':p.stdout[:200]}
 expected=m.group(1).lower();actual=row['sha256'].lower()
 return {'url':url,'status':'match' if expected==actual else 'mismatch','expected':expected,'actual':actual,'filename':m.group(2),'archive':row['path']}
def main():
 jobs=[(kind,symbol,day) for symbol in SYMBOLS for day in DATES for kind in KINDS]
 print(f'FIXED DESIGN symbols={len(SYMBOLS)} dates={DATES[0]}..{DATES[-1]} kinds={KINDS} archives={len(jobs)} workers={WORKERS}',flush=True)
 started=time.time();rows=[]
 with cf.ThreadPoolExecutor(max_workers=WORKERS) as pool:
  fs=[pool.submit(fetch,j) for j in jobs]
  for i,f in enumerate(cf.as_completed(fs),1):
   row=f.result();rows.append(row)
   if i%20==0 or i==len(fs):
    good=sum(x['status'] in ('downloaded','cached') for x in rows)
    print(f'DOWNLOAD {i}/{len(fs)} ok={good} errors={i-good} bytes={sum(x.get("bytes",0) for x in rows)/1048576:.1f}MiB elapsed={time.time()-started:.1f}s',flush=True)
 rows.sort(key=lambda x:(x['kind'],x['symbol'],x['date']))
 failures=[x for x in rows if x['status'] not in ('downloaded','cached')]
 if failures:
  (OUT/'download-failures.json').write_text(json.dumps(failures,indent=2)+'\n')
  print('DOWNLOAD_FAILURES',json.dumps(failures[:30]),flush=True);return 2
 print('VERIFYING CHECKSUMS',len(rows),flush=True);checks=[]
 with cf.ThreadPoolExecutor(max_workers=16) as pool:
  fs=[pool.submit(verify,x) for x in rows]
  for i,f in enumerate(cf.as_completed(fs),1):
   checks.append(f.result())
   if i%100==0 or i==len(fs):print(f'CHECKSUM {i}/{len(fs)} match={sum(x["status"]=="match" for x in checks)}',flush=True)
 checks.sort(key=lambda x:x['archive'])
 manifest={'source':'Binance Vision USD-M daily archives','design':{'symbols':SYMBOLS,'dates':DATES,'datasetTypes':KINDS,'window':'2026-12-01 through 2026-12-15 inclusive','selection':'fixed before result analysis; none of these symbols overlap with the original six-symbol Jan-Nov study'},'files':rows,'checksumVerification':{'total':len(checks),'verified':sum(x['status']=='match' for x in checks),'errors':sum(x['status']!='match' for x in checks),'results':checks}}
 OUT.mkdir(parents=True,exist_ok=True);(OUT/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
 summary={'archives':len(rows),'verified':manifest['checksumVerification']['verified'],'checksumErrors':manifest['checksumVerification']['errors'],'bytes':sum(x.get('bytes',0) for x in rows),'elapsedSeconds':round(time.time()-started,1)}
 print('FETCH_AND_VERIFY_DONE',json.dumps(summary),flush=True)
 if summary['checksumErrors']:
  print('CHECKSUM_FAILURES',json.dumps([x for x in checks if x['status']!='match'][:30]),flush=True);return 3
 return 0
if __name__=='__main__':raise SystemExit(main())
