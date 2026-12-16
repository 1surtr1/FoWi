#!/usr/bin/env python3
"""Fetch a fixed, stratified sample of Binance USD-M daily metrics and aggTrades.

The sample days are the 2nd, 8th, 14th, 20th and 26th of each month. This rule
is fixed before inspecting flow/OI results. Only dates with reacceptance events
in the event manifest are fetched. Raw archives are retained under data/.
"""
from __future__ import annotations
import concurrent.futures as cf
import hashlib, json, os, subprocess, sys, tempfile, time, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EVENTS = ROOT / "data/historical/vwap-dva-reacceptance-events-2026.json"
OUT = ROOT / "data/historical/vwap-dva-flow-context"
SAMPLE_DAYS = {2, 8, 14, 20, 26}
BASE = "https://data.binance.vision/data/futures/um/daily"
MAX_WORKERS = 4

def sha256(path: Path) -> str:
    h=hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda:f.read(1024*1024),b""): h.update(chunk)
    return h.hexdigest()

def fetch_one(kind: str, symbol: str, day: str, event_count: int):
    if kind == "metrics":
        filename=f"{symbol}-metrics-{day}.zip"
        url=f"{BASE}/metrics/{symbol}/{filename}"
    else:
        filename=f"{symbol}-aggTrades-{day}.zip"
        url=f"{BASE}/aggTrades/{symbol}/{filename}"
    target=OUT/kind/symbol/filename
    target.parent.mkdir(parents=True,exist_ok=True)
    if target.exists() and zipfile.is_zipfile(target):
        return {"kind":kind,"symbol":symbol,"date":day,"url":url,"path":str(target.relative_to(ROOT)),"bytes":target.stat().st_size,"sha256":sha256(target),"events":event_count,"status":"cached"}
    with tempfile.NamedTemporaryFile(prefix="fowi-bv-",suffix=".zip",dir=target.parent,delete=False) as tmp:
        temp=Path(tmp.name)
    try:
        p=subprocess.run(["curl","--fail","--location","--silent","--show-error","--retry","2","--max-time","240",url,"--output",str(temp)],capture_output=True,text=True)
        if p.returncode:
            return {"kind":kind,"symbol":symbol,"date":day,"url":url,"events":event_count,"status":"missing_or_failed","error":p.stderr[-350:]}
        if not zipfile.is_zipfile(temp):
            return {"kind":kind,"symbol":symbol,"date":day,"url":url,"events":event_count,"status":"invalid_zip"}
        with zipfile.ZipFile(temp) as z:
            members=[n for n in z.namelist() if n.lower().endswith('.csv')]
            if len(members)!=1:
                return {"kind":kind,"symbol":symbol,"date":day,"url":url,"events":event_count,"status":"unexpected_members","members":members[:5]}
            info=z.getinfo(members[0])
            with z.open(members[0]) as f: header=f.readline().decode('utf-8-sig','replace').strip()
        digest=sha256(temp)
        os.replace(temp,target)
        return {"kind":kind,"symbol":symbol,"date":day,"url":url,"path":str(target.relative_to(ROOT)),"bytes":target.stat().st_size,"uncompressedBytes":info.file_size,"sha256":digest,"header":header,"events":event_count,"status":"downloaded"}
    except Exception as e:
        return {"kind":kind,"symbol":symbol,"date":day,"url":url,"events":event_count,"status":"error","error":repr(e)}
    finally:
        try: temp.unlink(missing_ok=True)
        except Exception: pass

def main():
    d=json.loads(EVENTS.read_text())
    grouped={}
    for e in d["events"]:
        dt=e["session"]
        if int(dt[-2:]) not in SAMPLE_DAYS: continue
        key=(e["symbol"],dt)
        grouped[key]=grouped.get(key,0)+1
    jobs=[(kind,symbol,day,count) for (symbol,day),count in sorted(grouped.items()) for kind in ("metrics","aggTrades")]
    print(f"Fixed sample days={sorted(SAMPLE_DAYS)}; symbol-days={len(grouped)}; events={sum(grouped.values())}; archives={len(jobs)}; workers={MAX_WORKERS}",flush=True)
    results=[]; done=0; started=time.time()
    with cf.ThreadPoolExecutor(max_workers=MAX_WORKERS) as pool:
        futures=[pool.submit(fetch_one,*job) for job in jobs]
        for fut in cf.as_completed(futures):
            row=fut.result();results.append(row);done+=1
            if done%25==0 or done==len(jobs):
                ok=sum(x['status'] in ('downloaded','cached') for x in results)
                failed=done-ok
                bytes_now=sum(x.get('bytes',0) for x in results)
                print(f"PROGRESS {done}/{len(jobs)} ok={ok} failed={failed} downloaded={bytes_now/1024/1024:.1f}MiB elapsed={time.time()-started:.1f}s",flush=True)
    results.sort(key=lambda x:(x['kind'],x['symbol'],x['date']))
    manifest={"source":"Binance Vision USD-M daily metrics and aggTrades","sampling":{"daysOfMonth":sorted(SAMPLE_DAYS),"reason":"fixed calendar-stratified sample, selected before reading flow/OI outcomes","eventCount":sum(grouped.values()),"symbolDays":len(grouped)},"files":results}
    OUT.mkdir(parents=True,exist_ok=True)
    (OUT/"manifest.json").write_text(json.dumps(manifest,indent=2)+"\n")
    summary={}
    for kind in ('metrics','aggTrades'):
        rows=[x for x in results if x['kind']==kind]
        summary[kind]={"ok":sum(x['status'] in ('downloaded','cached') for x in rows),"missing_or_failed":sum(x['status'] not in ('downloaded','cached') for x in rows),"bytes":sum(x.get('bytes',0) for x in rows)}
    print("FETCH_DONE",json.dumps({"summary":summary,"manifest":str(OUT/"manifest.json"),"elapsedSeconds":round(time.time()-started,1)},ensure_ascii=False),flush=True)
    bad=[x for x in results if x['status'] not in ('downloaded','cached')]
    if bad:
        print("FAILED_SAMPLE_FILES",json.dumps(bad[:30],ensure_ascii=False),flush=True)
        return 2
    return 0

if __name__=="__main__": raise SystemExit(main())
