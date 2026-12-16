#!/usr/bin/env python3
"""Join fixed Reacceptance events to Binance USD-M daily metrics and aggTrades.

All joins are strictly as-of the trigger bar close. aggTrades is aggressor-side
executed volume, not a full order book or a native per-price Footprint.
"""
from __future__ import annotations
import bisect, csv, datetime as dt, json, math, statistics, zipfile
from collections import defaultdict
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
EVENTS_PATH=ROOT/'data/historical/vwap-dva-reacceptance-events-2026.json'
MANIFEST_PATH=ROOT/'data/historical/vwap-dva-flow-context/manifest.json'
OUT_PATH=ROOT/'data/historical/vwap-dva-reacceptance-flow-analysis.json'
BUCKET_MS=300_000

E=json.loads(EVENTS_PATH.read_text())['events']
M=json.loads(MANIFEST_PATH.read_text())

def pct_delta(buy,sell):
    total=buy+sell
    return (buy-sell)/total*100 if total>0 else None

def as_num(x):
    try:
        v=float(x)
        return v if math.isfinite(v) else None
    except (TypeError,ValueError): return None

def dt_ms(x):
    return int(dt.datetime.strptime(x,'%Y-%m-%d %H:%M:%S').replace(tzinfo=dt.timezone.utc).timestamp()*1000)

def read_single_csv_zip(relpath):
    with zipfile.ZipFile(ROOT/relpath) as z:
        names=[n for n in z.namelist() if n.lower().endswith('.csv')]
        if len(names)!=1: raise RuntimeError(f'{relpath}: expected one CSV, found {names[:3]}')
        return z.open(names[0])

# Only fixed sample dates (2/8/14/20/26 monthly) are included in manifest.
sample_events=[e for e in E if int(e['session'][-2:]) in {2,8,14,20,26}]
by_day=defaultdict(list)
for e in sample_events: by_day[(e['symbol'],e['session'])].append(e)

# Load the small 288-row/day metrics tables first.
metrics_by_day={}; metrics_manifest=[x for x in M['files'] if x['kind']=='metrics' and x['status'] in ('downloaded','cached')]
for i,row in enumerate(metrics_manifest,1):
    key=(row['symbol'],row['date'])
    values=[]
    raw=read_single_csv_zip(row['path'])
    with raw:
        reader=csv.DictReader((line.decode('utf-8-sig') for line in raw))
        for r in reader:
            t=dt_ms(r['create_time'])
            v={k:as_num(r.get(k)) for k in ('sum_open_interest','sum_open_interest_value','count_toptrader_long_short_ratio','sum_toptrader_long_short_ratio','count_long_short_ratio','sum_taker_long_short_vol_ratio')}
            v['timeMs']=t; values.append(v)
    values.sort(key=lambda x:x['timeMs'])
    metrics_by_day[key]=values
    if i%50==0 or i==len(metrics_manifest): print(f'METRICS {i}/{len(metrics_manifest)}',flush=True)

# Build only time buckets that will be used by sampled events.
wanted_by_day={}; buckets={}
for key,events in by_day.items():
    wanted=set()
    for e in events:
        t=int(e['triggerTime']*1000)
        for n in range(6): wanted.add(t-n*BUCKET_MS)
    wanted_by_day[key]=wanted

agg_manifest=[x for x in M['files'] if x['kind']=='aggTrades' and x['status'] in ('downloaded','cached')]
for i,row in enumerate(agg_manifest,1):
    key=(row['symbol'],row['date']); wanted=wanted_by_day.get(key)
    if not wanted: continue
    raw=read_single_csv_zip(row['path'])
    with raw:
        reader=csv.reader((line.decode('utf-8') for line in raw))
        header=next(reader,None)
        if not header: continue
        idx={name:n for n,name in enumerate(header)}
        need=('price','quantity','transact_time','is_buyer_maker')
        if any(name not in idx for name in need): raise RuntimeError(f'Bad aggTrades header {header}')
        pidx,qidx,tidx,bidx=(idx[n] for n in need)
        for rec in reader:
            try:
                ms=int(rec[tidx]); bucket=(ms//BUCKET_MS)*BUCKET_MS
                if bucket not in wanted: continue
                quote=float(rec[pidx])*float(rec[qidx])
                if quote<=0 or not math.isfinite(quote): continue
                maker=rec[bidx].strip().lower()=='true'
            except (ValueError,IndexError): continue
            k=(row['symbol'],row['date'],bucket)
            b=buckets.get(k)
            if b is None: b={'buy':0.0,'sell':0.0,'buyCount':0,'sellCount':0,'largestQuote':0.0};buckets[k]=b
            if maker: b['sell']+=quote;b['sellCount']+=1
            else: b['buy']+=quote;b['buyCount']+=1
            if quote>b['largestQuote']:b['largestQuote']=quote
    if i%25==0 or i==len(agg_manifest): print(f'AGGTRADES {i}/{len(agg_manifest)} buckets={len(buckets)}',flush=True)

def oi_asof(rows, close_ms):
    if not rows:return None
    times=[x['timeMs'] for x in rows]
    ci=bisect.bisect_right(times,close_ms)-1
    if ci<0:return None
    cur=rows[ci]; age=(close_ms-cur['timeMs'])/60_000
    # Stale OI is explicitly missing; never carry it across a long data gap.
    if age>12:return None
    out={'ageMin':round(age,3),'timeMs':cur['timeMs']}
    for k in ('sum_open_interest','sum_open_interest_value','count_toptrader_long_short_ratio','sum_toptrader_long_short_ratio','count_long_short_ratio','sum_taker_long_short_vol_ratio'):
        out[k]=cur[k]
    for mins,low,high in ((5,3,12),(15,12,25),(60,50,80)):
        pi=bisect.bisect_right(times,close_ms-mins*60_000)-1
        if pi<0: out[f'change{mins}mPct']=None;out[f'interval{mins}m']=None;continue
        prev=rows[pi];gap=(cur['timeMs']-prev['timeMs'])/60_000; old=prev['sum_open_interest']; new=cur['sum_open_interest']
        if low<=gap<=high and old and new is not None:
            out[f'change{mins}mPct']=(new/old-1)*100;out[f'interval{mins}m']=gap
        else: out[f'change{mins}mPct']=None;out[f'interval{mins}m']=gap
    return out

def agg_for(symbol,day,bucket):
    return buckets.get((symbol,day,bucket),{'buy':0.0,'sell':0.0,'buyCount':0,'sellCount':0,'largestQuote':0.0})

def flow_window(symbol,day,bucket,count):
    buy=sell=0.0;bc=sc=0;largest=0.0
    for n in range(count):
        x=agg_for(symbol,day,bucket-n*BUCKET_MS)
        buy+=x['buy'];sell+=x['sell'];bc+=x['buyCount'];sc+=x['sellCount'];largest=max(largest,x['largestQuote'])
    total=buy+sell
    return {'buyQuote':buy,'sellQuote':sell,'totalQuote':total,'deltaPct':pct_delta(buy,sell),'buyAggTrades':bc,'sellAggTrades':sc,'largestTradePct':largest/total*100 if total else None}

def corr(xs,ys):
    pairs=[(x,y) for x,y in zip(xs,ys) if x is not None and y is not None]
    if len(pairs)<3:return None
    mx=statistics.mean(x for x,y in pairs);my=statistics.mean(y for x,y in pairs)
    a=sum((x-mx)*(y-my) for x,y in pairs);b=sum((x-mx)**2 for x,y in pairs);c=sum((y-my)**2 for x,y in pairs)
    return a/math.sqrt(b*c) if b*c else None

enriched=[]; missing={'metricsFile':0,'metricsAsOf':0,'oi5m':0,'oi15m':0,'aggTradeFile':0,'agg5m':0,'agg15m':0,'agg30m':0}
for e in sample_events:
    sym,day=e['symbol'],e['session'];bucket=int(e['triggerTime']*1000);close_ms=int(e['barCloseTime']*1000)
    mrows=metrics_by_day.get((sym,day));oi=oi_asof(mrows,close_ms) if mrows else None
    if mrows is None:missing['metricsFile']+=1
    if oi is None:missing['metricsAsOf']+=1
    f5=flow_window(sym,day,bucket,1);p5=flow_window(sym,day,bucket-BUCKET_MS,1);f15=flow_window(sym,day,bucket,3);f30=flow_window(sym,day,bucket,6)
    if (sym,day) not in wanted_by_day:missing['aggTradeFile']+=1
    for name,val in [('agg5m',f5['deltaPct']),('agg15m',f15['deltaPct']),('agg30m',f30['deltaPct'])]:
        if val is None:missing[name]+=1
    side=1 if e['direction']=='long' else -1
    delta5=f5['deltaPct'];delta15=f15['deltaPct'];oi5=oi.get('change5mPct') if oi else None;oi15=oi.get('change15mPct') if oi else None
    aligned5=(delta5 is not None and delta5*side>0)
    aligned15=(delta15 is not None and delta15*side>0)
    change5=(oi5 is not None and abs(oi5)>1e-12)
    if change5:
        if oi5>0 and delta5 is not None:
            oi_flow='new-position-flow-aligned' if delta5*side>0 else 'new-position-flow-opposed'
        elif oi5<0 and delta5 is not None:
            oi_flow='oi-falling-flow-aligned' if delta5*side>0 else 'oi-falling-flow-opposed'
        else:oi_flow='mixed-or-flat'
    else:oi_flow='OI5m-unavailable'
    barret=(e['triggerClose']/e['triggerOpen']-1)*100 if e['triggerOpen'] else None
    # Price goes in setup direction while aggressive delta points the other way:
    # this can be consistent with passive absorption, but is not proof of resting liquidity.
    absorption_proxy=(barret is not None and delta5 is not None and barret*side>0 and delta5*side<0)
    row=dict(e)
    row['aggTrade5m']=f5;row['aggTradePrev5m']=p5;row['aggTrade15m']=f15;row['aggTrade30m']=f30
    row['oi']=oi;row['aggressorDelta5mAligned']=aligned5 if delta5 is not None else None
    row['aggressorDelta15mAligned']=aligned15 if delta15 is not None else None
    row['oiFlow5mClass']=oi_flow
    row['aggressorDeltaPriceDisagreement']=absorption_proxy if delta5 is not None and barret is not None else None
    row['klineVsAggDeltaDifference']=delta5-e['triggerDeltaKline'] if delta5 is not None and e.get('triggerDeltaKline') is not None else None
    enriched.append(row)

# Fixed group statistics. No filters/thresholds are optimized against holdout.
def stats(rows):
    resolved=[x for x in rows if x.get('outcome') in ('target','stop')]
    wins=[x for x in resolved if x['outcome']=='target'];net=[x['netR'] for x in resolved];gross=[x['grossR'] for x in resolved]
    gp=sum(x for x in net if x>0);gl=-sum(x for x in net if x<0)
    return {'events':len(rows),'resolved':len(resolved),'wins':len(wins),'winRate':len(wins)/len(resolved) if resolved else None,
      'grossExpR':statistics.mean(gross) if gross else None,'netExpR':statistics.mean(net) if net else None,
      'profitFactor':gp/gl if gl else None,'medianCostR':statistics.median(x['costR'] for x in resolved) if resolved else None,
      'unresolved':len(rows)-len(resolved)}
def group(field, keyfn, min_n=25):
    out={}
    for split in ('train','holdout'):
        g=defaultdict(list)
        for e in enriched:
            if e['split']!=split:continue
            k=keyfn(e)
            if k is not None:g[str(k)].append(e)
        out[split]={k:stats(v) for k,v in sorted(g.items()) if len(v)>=min_n}
    return out

def flow_align(e):return 'delta-aligned' if e['aggressorDelta5mAligned'] else 'delta-opposed' if e['aggressorDelta5mAligned'] is not None else None
def flow_align15(e):return 'delta15-aligned' if e['aggressorDelta15mAligned'] else 'delta15-opposed' if e['aggressorDelta15mAligned'] is not None else None
def oi_class(e):return e['oiFlow5mClass'] if e['oiFlow5mClass']!='OI5m-unavailable' else None
def abs_class(e):return 'counter-aggression-absorbed-proxy' if e['aggressorDeltaPriceDisagreement'] else 'no-price-delta-disagreement' if e['aggressorDeltaPriceDisagreement'] is not None else None
def oi_sign(e):
    x=e.get('oi',{}).get('change5mPct') if e.get('oi') else None
    if x is None:return None
    return 'OI-up' if x>0 else 'OI-down' if x<0 else 'OI-flat'
def both(e):
    d=flow_align(e);o=oi_class(e)
    return f'{o} + {d}' if d and o else None

train=[x for x in enriched if x['split']=='train'];hold=[x for x in enriched if x['split']=='holdout']
all_d=[x['aggTrade5m']['deltaPct'] for x in enriched];all_k=[x.get('triggerDeltaKline') for x in enriched]
out={
 'source':'Binance Vision USD-M daily aggTrades and daily metrics. Fixed calendar-stratified days 2/8/14/20/26; as-of trigger bar close only.',
 'sampling':{'daysOfMonth':[2,8,14,20,26],'sampleEvents':len(enriched),'trainEvents':len(train),'holdoutEvents':len(hold),'symbolDays':len(by_day),'aggArchives':len(agg_manifest),'metricsArchives':len(metrics_manifest)},
 'missing':missing,
 'overall':{'train':stats(train),'holdout':stats(hold)},
 'groups':{
   'aggressorDelta5mDirection':group('delta5',flow_align),
   'aggressorDelta15mDirection':group('delta15',flow_align15),
   'OI5mSign':group('oi5',oi_sign),
   'OI5mFlowClass':group('oiFlow',oi_class),
   'OI5mXDelta5m':group('oiDelta',both),
   'aggressiveDeltaAgainstPrice':group('absorption',abs_class),
 },
 'deltaAgreement':{'n':sum(x is not None and y is not None for x,y in zip(all_d,all_k)),'pearsonAggTradesVsKlineDelta':corr(all_d,all_k),
   'sameSign':sum(1 for x,y in zip(all_d,all_k) if x is not None and y is not None and x*y>0),
   'oppositeSign':sum(1 for x,y in zip(all_d,all_k) if x is not None and y is not None and x*y<0)},
 'events':enriched,
}
OUT_PATH.write_text(json.dumps(out,indent=2)+'\n')
print('FLOW_ANALYSIS_DONE')
print(json.dumps({k:v for k,v in out.items() if k!='events'},indent=2))
print('OUTPUT',OUT_PATH,'eventRows',len(enriched),'sizeMB',OUT_PATH.stat().st_size/1024/1024)
