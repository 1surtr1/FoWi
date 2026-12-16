#!/usr/bin/env python3
"""Independent Reacceptance audit: new symbols + unseen Dec-2026 window.

Joins production-detector events to OI metrics, per-price aggressor Footprint
reconstructed from aggTrades, and public bookDepth cumulative bands. Every
context feature is strictly as-of the trigger bar close. No tuning is performed.
"""
from __future__ import annotations
import bisect, csv, json, math, random, statistics, zipfile
from collections import defaultdict
from datetime import datetime, timezone
from decimal import Decimal
from functools import reduce
from math import gcd
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/'data/historical/vwap-dva-independent-dec-2026'
EVENTS_PATH=DATA/'events.json'
OUT_PATH=DATA/'analysis.json'
EVENTS=json.loads(EVENTS_PATH.read_text())['events']
MANIFEST=json.loads((DATA/'manifest.json').read_text())
BUCKET_SECONDS=300
PRICE_SCALE=10**12

by_day=defaultdict(list)
for e in EVENTS: by_day[(e['symbol'],e['session'])].append(e)

def zip_dict_rows(relative_path):
    with zipfile.ZipFile(ROOT/relative_path) as z:
        names=[n for n in z.namelist() if n.lower().endswith('.csv')]
        if len(names)!=1: raise RuntimeError(f'{relative_path}: expected one CSV, found {names[:3]}')
        with z.open(names[0]) as raw:
            for row in csv.DictReader((line.decode('utf-8-sig') for line in raw)):
                yield row

def timestamp_ms(text):
    return int(datetime.strptime(text,'%Y-%m-%d %H:%M:%S').replace(tzinfo=timezone.utc).timestamp()*1000)

def summarize_trade_levels(levels, tick_int):
    if not levels: return {'buyQuote':0.0,'sellQuote':0.0,'totalQuote':0.0,'deltaPct':None,'priceLevels':0,'bullishDiagonalLevels':0,'bearishDiagonalLevels':0,'maxBullishStack':0,'maxBearishStack':0,'top20DeltaPct':None,'bottom20DeltaPct':None,'top20VolumeShare':None,'bottom20VolumeShare':None}
    prices=sorted(levels)
    buy=sum(v[0] for v in levels.values());sell=sum(v[1] for v in levels.values());total=buy+sell
    def delta_for(subset):
        b=sum(levels[p][0] for p in subset);s=sum(levels[p][1] for p in subset);q=b+s
        return (b-s)/q*100 if q>0 else None,q
    full_delta=(buy-sell)/total*100 if total else None
    bull={};bear={};same_buy=0;same_sell=0
    for p in prices:
        b,s=levels[p]
        if s>0 and b>=3*s: same_buy+=1
        if b>0 and s>=3*b: same_sell+=1
        lower=levels.get(p-tick_int) if tick_int else None
        upper=levels.get(p+tick_int) if tick_int else None
        bull[p]=bool(lower and lower[1]>0 and b>=3*lower[1])
        bear[p]=bool(upper and upper[0]>0 and s>=3*upper[0])
    def max_run(flags):
        best=run=0;prev=None
        for p in prices:
            if flags.get(p,False):
                run=run+1 if prev is not None and tick_int and p-prev==tick_int else 1
                best=max(best,run)
            else:run=0
            prev=p
        return best
    lo,hi=prices[0],prices[-1];span=hi-lo
    top=[p for p in prices if span==0 or p>=lo+span*0.8]
    bottom=[p for p in prices if span==0 or p<=lo+span*0.2]
    top_delta,top_q=delta_for(top);bottom_delta,bottom_q=delta_for(bottom)
    return {'buyQuote':buy,'sellQuote':sell,'totalQuote':total,'deltaPct':full_delta,'priceLevels':len(prices),
      'bullishDiagonalLevels':sum(bull.values()),'bearishDiagonalLevels':sum(bear.values()),
      'maxBullishStack':max_run(bull),'maxBearishStack':max_run(bear),
      'samePriceBuy3to1Levels':same_buy,'samePriceSell3to1Levels':same_sell,
      'top20DeltaPct':top_delta,'bottom20DeltaPct':bottom_delta,
      'top20VolumeShare':top_q/total if total else None,'bottom20VolumeShare':bottom_q/total if total else None}

def combine_levels(bucket_maps):
    result={}
    for levels in bucket_maps:
        for p,(b,s) in levels.items():
            v=result.setdefault(p,[0.0,0.0]);v[0]+=b;v[1]+=s
    return result

def oi_asof(rows, close_ms):
    if not rows:return None
    times=[x['timeMs'] for x in rows];idx=bisect.bisect_right(times,close_ms)-1
    if idx<0:return None
    cur=rows[idx];age=(close_ms-cur['timeMs'])/60000
    if age>12:return None
    out={'ageMin':age,'sumOpenInterest':cur['sum_open_interest']}
    for mins,minimum,maximum in ((5,3,12),(15,12,25)):
        pi=bisect.bisect_right(times,close_ms-mins*60000)-1
        if pi<0:out[f'change{mins}mPct']=None;out[f'interval{mins}m']=None;continue
        prev=rows[pi];gap=(cur['timeMs']-prev['timeMs'])/60000
        old,new=prev['sum_open_interest'],cur['sum_open_interest']
        if minimum<=gap<=maximum and old and new is not None:
            out[f'change{mins}mPct']=(new/old-1)*100;out[f'interval{mins}m']=gap
        else:out[f'change{mins}mPct']=None;out[f'interval{mins}m']=gap
    return out

def read_metrics(symbol,day,path):
    rows=[]
    for r in zip_dict_rows(path):
        t=timestamp_ms(r['create_time'])
        try:oi=float(r['sum_open_interest'])
        except (ValueError,TypeError):oi=None
        if oi is not None and math.isfinite(oi):rows.append({'timeMs':t,'sum_open_interest':oi})
    return sorted(rows,key=lambda x:x['timeMs'])

def read_bookdepth(path):
    snaps=[];current=None;values={}
    for r in zip_dict_rows(path):
        t=timestamp_ms(r['timestamp'])
        if current is not None and t!=current:
            snaps.append((current,values));values={}
        current=t
        try:p=round(float(r['percentage']),2);v=float(r['notional'])
        except (ValueError,TypeError):continue
        values[p]=v
    if current is not None:snaps.append((current,values))
    times=[x[0] for x in snaps]
    return times,[x[1] for x in snaps]

def depth_snapshot(times,snaps,target_ms):
    i=bisect.bisect_right(times,target_ms)-1
    if i<0:return None
    t,v=times[i],snaps[i];age=(target_ms-t)/1000
    def get(x):return v.get(x)
    out={'ageSeconds':age}
    for band in (0.2,1.0,2.0):
        bid=get(-band);ask=get(band)
        out[f'bidNotional{band}Pct']=bid;out[f'askNotional{band}Pct']=ask
        out[f'skew{band}Pct']=(bid-ask)/(bid+ask) if bid is not None and ask is not None and bid+ask>0 else None
    return out

def pct_change(now,old):
    return (now/old-1)*100 if now is not None and old is not None and old>0 else None

def depth_context(times,snaps,e):
    close=int(e['barCloseTime']*1000);now=depth_snapshot(times,snaps,close)
    p5=depth_snapshot(times,snaps,close-5*60000);p15=depth_snapshot(times,snaps,close-15*60000)
    if now is None:return None
    for band in (0.2,1.0,2.0):
        for side in ('bid','ask'):
            key=f'{side}Notional{band}Pct'
            now[f'{side}Change5mPct']=pct_change(now.get(key),p5.get(key) if p5 else None)
            now[f'{side}Change15mPct']=pct_change(now.get(key),p15.get(key) if p15 else None)
    # Positive means relatively more displayed depth on the side supporting the signal direction.
    skew=now.get('skew1.0Pct')
    now['directionAdjustedSkew1Pct']=(skew if e['direction']=='long' else -skew) if skew is not None else None
    if e['direction']=='long':
        now['supportingDepthNotional1Pct']=now.get('bidNotional1.0Pct');now['opposingDepthNotional1Pct']=now.get('askNotional1.0Pct')
    else:
        now['supportingDepthNotional1Pct']=now.get('askNotional1.0Pct');now['opposingDepthNotional1Pct']=now.get('bidNotional1.0Pct')
    return now

def stats(rows):
    resolved=[e for e in rows if e.get('outcome') in ('target','stop')]
    if not resolved:return {'events':len(rows),'resolved':0}
    wins=sum(e['outcome']=='target' for e in resolved);net=[e['netR'] for e in resolved];gross=[e['grossR'] for e in resolved]
    gains=sum(x for x in net if x>0);losses=-sum(x for x in net if x<0)
    return {'events':len(rows),'resolved':len(resolved),'wins':wins,'winRate':wins/len(resolved),
      'grossExpR':statistics.mean(gross),'netExpR':statistics.mean(net),'profitFactor':gains/losses if losses else None,
      'medianCostR':statistics.median(e['costR'] for e in resolved),'avgHoldBars':statistics.mean(e['holdBars'] for e in resolved),
      'unresolved':len(rows)-len(resolved)}

def corr(xs,ys):
    pairs=[(x,y) for x,y in zip(xs,ys) if x is not None and y is not None]
    if len(pairs)<3:return None
    mx=statistics.mean(x for x,y in pairs);my=statistics.mean(y for x,y in pairs)
    a=sum((x-mx)*(y-my) for x,y in pairs);b=sum((x-mx)**2 for x,y in pairs);c=sum((y-my)**2 for x,y in pairs)
    return a/math.sqrt(b*c) if b*c else None

def group_stats(events,key_fn,min_n=1):
    grouped=defaultdict(list)
    for e in events:
        k=key_fn(e)
        if k is not None:grouped[str(k)].append(e)
    return {k:stats(v) for k,v in sorted(grouped.items()) if len(v)>=min_n}

# 1) OI metrics: use only snapshots available no later than the closed signal bar.
metric_files={(x['symbol'],x['date']):x for x in MANIFEST['files'] if x['kind']=='metrics'}
metrics_cache={}
for i,key in enumerate(sorted(by_day),1):
    row=metric_files.get(key)
    metrics_cache[key]=read_metrics(key[0],key[1],row['path']) if row else []
    if i%20==0 or i==len(by_day):print(f'INDEPENDENT OI {i}/{len(by_day)}',flush=True)

# 2) Trades: reconstruct bid/ask executed volume by exact traded price for event bars.
#    A true footprint is executed volume by price and aggressor side, not order-book depth.
wanted=defaultdict(set)
for e in EVENTS:
    key=(e['symbol'],e['session'])
    wanted[key].add(e['triggerTime'])
    wanted[key].update(e.get('priorAcceptedBarTimes',[]))
trade_files={(x['symbol'],x['date']):x for x in MANIFEST['files'] if x['kind']=='aggTrades'}
bucket_levels={};symbol_base={};symbol_tick_gcd={}
for i,key in enumerate(sorted(by_day),1):
    row=trade_files[key];need=wanted[key];levels_for_day={}
    for r in zip_dict_rows(row['path']):
        try:
            price_text=r['price'];price_int=int(Decimal(price_text)*PRICE_SCALE)
            qty=float(r['quantity']);price=float(price_text);ms=int(r['transact_time']);quote=price*qty
            maker=r['is_buyer_maker'].strip().lower()=='true'
        except (ValueError,TypeError,KeyError):continue
        base=symbol_base.setdefault(key[0],price_int)
        diff=abs(price_int-base)
        if diff:symbol_tick_gcd[key[0]]=gcd(symbol_tick_gcd.get(key[0],0),diff)
        bucket=(ms//(BUCKET_SECONDS*1000))*BUCKET_SECONDS
        if bucket not in need:continue
        mp=levels_for_day.setdefault(bucket,{})
        v=mp.setdefault(price_int,[0.0,0.0])
        if maker:v[1]+=quote
        else:v[0]+=quote
    for bucket,levels in levels_for_day.items():bucket_levels[(key[0],key[1],bucket)]=levels
    if i%20==0 or i==len(by_day):print(f'INDEPENDENT AGGTRADES {i}/{len(by_day)} wantedBuckets={len(bucket_levels)}',flush=True)

tick_int_by_symbol={sym:g for sym,g in symbol_tick_gcd.items()}
tick_size={sym:(g/PRICE_SCALE if g else None) for sym,g in symbol_tick_gcd.items()}

# 3) Public depth bands: cumulative resting notional at fixed percentage offsets.
#    This is coarse sampled depth context, not a reconstructable level-by-level L2 stream.
depth_files={(x['symbol'],x['date']):x for x in MANIFEST['files'] if x['kind']=='bookDepth'}
enriched=[];depth_cache={};missing={'oiFile':0,'oi5m':0,'oi15m':0,'aggTriggerBar':0,'acceptedFootprintBars':0,'bookDepthFile':0,'bookDepthSnapshot':0,'tickSize':0}
for i,e in enumerate(EVENTS,1):
    key=(e['symbol'],e['session']);close_ms=int(e['barCloseTime']*1000)
    metrics=metrics_cache.get(key,[]);oi=oi_asof(metrics,close_ms) if metrics else None
    if not metrics:missing['oiFile']+=1
    if oi is None or oi.get('change5mPct') is None:missing['oi5m']+=1
    if oi is None or oi.get('change15mPct') is None:missing['oi15m']+=1
    tick=tick_size.get(e['symbol'])
    if tick is None:missing['tickSize']+=1
    trigger_levels=bucket_levels.get((e['symbol'],e['session'],e['triggerTime']),{})
    if not trigger_levels:missing['aggTriggerBar']+=1
    accepted_maps=[]
    for t in e.get('priorAcceptedBarTimes',[]):
        m=bucket_levels.get((e['symbol'],e['session'],t),{})
        if m:accepted_maps.append(m)
        else:missing['acceptedFootprintBars']+=1
    trigger_fp=summarize_trade_levels(trigger_levels,tick_int_by_symbol.get(e['symbol']) or 0)
    accepted_fp=summarize_trade_levels(combine_levels(accepted_maps),tick_int_by_symbol.get(e['symbol']) or 0)
    accepted_bar_footprints=[summarize_trade_levels(m,tick_int_by_symbol.get(e['symbol']) or 0) for m in accepted_maps]
    # Previous accepted extension direction is opposite to the Reacceptance trade direction.
    extension_sign=1 if e['direction']=='short' else -1
    setup_sign=1 if e['direction']=='long' else -1
    ext_delta=accepted_fp.get('deltaPct')
    extreme_delta=accepted_fp.get('top20DeltaPct') if extension_sign>0 else accepted_fp.get('bottom20DeltaPct')
    extension_fp={
      'deltaAlignedToPriorExtensionPct':ext_delta*extension_sign if ext_delta is not None else None,
      'extremeDeltaAlignedToPriorExtensionPct':extreme_delta*extension_sign if extreme_delta is not None else None,
      'extremeVolumeShare':accepted_fp.get('top20VolumeShare') if extension_sign>0 else accepted_fp.get('bottom20VolumeShare'),
      'maxStackedExtensionImbalance':max((fp.get('maxBullishStack') if extension_sign>0 else fp.get('maxBearishStack') for fp in accepted_bar_footprints),default=0),
      'maxStackedOppositeImbalance':max((fp.get('maxBearishStack') if extension_sign>0 else fp.get('maxBullishStack') for fp in accepted_bar_footprints),default=0),
      'perBarMaxStackedExtensionImbalance':[fp.get('maxBullishStack') if extension_sign>0 else fp.get('maxBearishStack') for fp in accepted_bar_footprints],
    }
    trigger_delta=trigger_fp.get('deltaPct')
    trigger_setup_stack=trigger_fp.get('maxBullishStack') if setup_sign>0 else trigger_fp.get('maxBearishStack')
    depth_row=next((x for x in MANIFEST['files'] if x['kind']=='bookDepth' and x['symbol']==e['symbol'] and x['date']==e['session']),None)
    depth=None
    if depth_row:
        depth_key=key
        if depth_key not in depth_cache:
            depth_cache.clear()
            times,snaps=read_bookdepth(depth_row['path']);depth_cache[depth_key]=(times,snaps)
        depth=depth_context(*depth_cache[depth_key],e)
    else:missing['bookDepthFile']+=1
    if depth is None:missing['bookDepthSnapshot']+=1
    row=dict(e)
    row['oi']=oi;row['oiRegime']='incomplete' if not oi or oi.get('change5mPct') is None or oi.get('change15mPct') is None else 'both-down' if oi['change5mPct']<0 and oi['change15mPct']<0 else 'both-up' if oi['change5mPct']>0 and oi['change15mPct']>0 else 'mixed'
    row['footprint']={'tickSizeInferred':tick,'triggerBar':trigger_fp,'priorAcceptedBars':accepted_fp,'priorExtension':extension_fp,
      'triggerDeltaAlignedToSetupPct':trigger_delta*setup_sign if trigger_delta is not None else None,
      'triggerStackedSetupImbalance':trigger_setup_stack}
    row['bookDepth']=depth
    enriched.append(row)
    if i%100==0 or i==len(EVENTS):print(f'INDEPENDENT JOIN {i}/{len(EVENTS)}',flush=True)

# Cache depth per symbol-day, filled lazily above.

# Summaries are fixed descriptive cuts, not selected or optimized against this window.
def oi_regime(e):return e.get('oiRegime')
def ext_delta_group(e):
    x=e.get('footprint',{}).get('priorExtension',{}).get('deltaAlignedToPriorExtensionPct')
    return None if x is None else 'extension-delta-aligned' if x>0 else 'extension-delta-opposed-or-flat'
def extreme_delta_group(e):
    x=e.get('footprint',{}).get('priorExtension',{}).get('extremeDeltaAlignedToPriorExtensionPct')
    return None if x is None else 'extreme-flow-aligned' if x>0 else 'extreme-flow-opposed-or-flat'
def stack_group(e):
    x=e.get('footprint',{}).get('priorExtension',{}).get('maxStackedExtensionImbalance')
    return None if x is None else 'stacked-3plus' if x>=3 else 'stacked-1to2' if x>=1 else 'no-stack'
def trigger_delta_group(e):
    x=e.get('footprint',{}).get('triggerDeltaAlignedToSetupPct')
    return None if x is None else 'trigger-delta-aligned' if x>0 else 'trigger-delta-opposed-or-flat'
def depth_group(e):
    x=e.get('bookDepth',{}).get('directionAdjustedSkew1Pct') if e.get('bookDepth') else None
    return None if x is None else 'depth-skew-aligned' if x>0 else 'depth-skew-opposed-or-flat'
def cross_oi_extension(e):
    regime=e.get('oiRegime');flow=ext_delta_group(e)
    return f'{regime} + {flow}' if regime not in (None,'incomplete') and flow else None

def bootstrap_group_difference(rows, key_fn, group_a, group_b, iterations=4000, seed=20261217):
    clusters=defaultdict(list)
    for e in rows:
        clusters[(e['symbol'],e['session'])].append(e)
    keys=sorted(clusters);rng=random.Random(seed);diffs=[]
    if len(keys)<10:return {'clusters':len(keys),'iterations':0,'differenceNetR':None,'ci95':None}
    for _ in range(iterations):
        draw=[keys[rng.randrange(len(keys))] for _ in keys]
        a=[];b=[]
        for k in draw:
            for e in clusters[k]:
                if e.get('outcome') not in ('target','stop'):continue
                label=key_fn(e)
                if label==group_a:a.append(e['netR'])
                elif label==group_b:b.append(e['netR'])
        if a and b:diffs.append(statistics.mean(a)-statistics.mean(b))
    diffs.sort()
    if not diffs:return {'clusters':len(keys),'iterations':0,'differenceNetR':None,'ci95':None}
    lo=diffs[int(0.025*(len(diffs)-1))];hi=diffs[int(0.975*(len(diffs)-1))]
    return {'clusters':len(keys),'iterations':len(diffs),'differenceNetR':statistics.mean(diffs),'ci95':[lo,hi],
      'comparison':f'{group_a} minus {group_b}; cluster bootstrap by symbol-day'}

def bootstrap_oi_difference(rows, iterations=4000, seed=20261217):
    clusters=defaultdict(list)
    for e in rows:clusters[(e['symbol'],e['session'])].append(e)
    keys=sorted(clusters);rng=random.Random(seed);diffs=[]
    if len(keys)<10:return {'clusters':len(keys),'iterations':0,'differenceDownMinusUpNetR':None,'ci95':None}
    for _ in range(iterations):
        draw=[keys[rng.randrange(len(keys))] for _ in keys]
        down=[];up=[]
        for k in draw:
            for e in clusters[k]:
                if e.get('outcome') not in ('target','stop'):continue
                if e.get('oiRegime')=='both-down':down.append(e['netR'])
                elif e.get('oiRegime')=='both-up':up.append(e['netR'])
        if down and up:diffs.append(statistics.mean(down)-statistics.mean(up))
    diffs.sort()
    if not diffs:return {'clusters':len(keys),'iterations':0,'differenceDownMinusUpNetR':None,'ci95':None}
    lo=diffs[int(0.025*(len(diffs)-1))];hi=diffs[int(0.975*(len(diffs)-1))]
    return {'clusters':len(keys),'iterations':len(diffs),'differenceDownMinusUpNetR':statistics.mean(diffs),'ci95':[lo,hi],
      'interpretation':'cluster bootstrap over symbol-day blocks; positive means OI-down performs better'}

# Independent window covers eight contracts and 15 days; no parameter tuning.
all_stats=stats(enriched)
by_symbol={s:stats([e for e in enriched if e['symbol']==s]) for s in sorted({e['symbol'] for e in enriched})}
resolved=[e for e in enriched if e.get('outcome') in ('target','stop')]
OI_groups=group_stats(enriched,oi_regime)
missing_pct={k:{'count':v,'percent':v/len(enriched)*100 if enriched else None} for k,v in missing.items()}

# Check that the independently reconstructed aggressor delta is consistent with kline taker delta.
fp_delta=[e['footprint']['triggerBar'].get('deltaPct') for e in enriched]
kline_delta=[e.get('triggerDeltaKline') for e in enriched]
mean_abs_delta_error=statistics.mean(abs(a-b) for a,b in zip(fp_delta,kline_delta) if a is not None and b is not None) if any(a is not None and b is not None for a,b in zip(fp_delta,kline_delta)) else None

analysis={
 'source':'Binance Vision USD-M independent December 2026 window; same production detector and execution rules as the original replay.',
 'design':{'window':'2026-12-01..2026-12-15 inclusive UTC','symbols':sorted({e['symbol'] for e in enriched}),'events':len(enriched),'symbolDays':len(by_day),'archiveCount':len(MANIFEST['files']),'archiveChecksumsVerified':MANIFEST['checksumVerification']['verified'],'archiveChecksumErrors':MANIFEST['checksumVerification']['errors'],
  'fixedOIHypothesis':'OI change is negative on both 5m and 15m; comparison groups are both-up and mixed/incomplete. No magnitude thresholds were tuned.',
  'footprint':'Executed aggTrades grouped by exact price and aggressor side. 3:1 diagonal imbalance uses adjacent inferred price tick; it is a trade footprint, not resting L2.',
  'depth':'Public bookDepth cumulative notional bands at ±0.2%, ±1%, ±2%; sampled snapshots, not full level-by-level L2.'},
 'dataQuality':{'missing':missing_pct,'priceDeltaMeanAbsoluteDifferencePctPoints':mean_abs_delta_error,'inferredTickSize':tick_size},
 'overall':all_stats,'bySymbol':by_symbol,
 'OI':{'regime':OI_groups,'bootstrapDifferenceDownMinusUp':bootstrap_oi_difference(enriched)},
 'footprint':{
   'priorExtensionDelta':group_stats(enriched,ext_delta_group),
   'priorExtremeDelta':group_stats(enriched,extreme_delta_group),
   'priorStackedImbalance':group_stats(enriched,stack_group),
   'bootstrapStack3plusVs1to2':bootstrap_group_difference(enriched,stack_group,'stacked-3plus','stacked-1to2'),
   'bootstrapBothDownStack3plusVsOtherBothDown':bootstrap_group_difference(enriched,lambda e:('down-stack3' if e.get('oiRegime')=='both-down' and e.get('footprint',{}).get('priorExtension',{}).get('maxStackedExtensionImbalance',0)>=3 else 'down-other' if e.get('oiRegime')=='both-down' else 'other'),'down-stack3','down-other'),
   'triggerDeltaAlignedToSetup':group_stats(enriched,trigger_delta_group),
   'OIRegimeXPriorExtensionDelta':group_stats(enriched,cross_oi_extension, min_n=10),
 },
 'bookDepth':{'directionAdjustedDepthSkew1Pct':group_stats(enriched,depth_group),
  'medianDepthFeatures':{name:statistics.median(v) for name in ('skew0.2Pct','skew1.0Pct','skew2.0Pct','directionAdjustedSkew1Pct') if (v:=[e['bookDepth'][name] for e in enriched if e.get('bookDepth') and e['bookDepth'].get(name) is not None])}},
 'events':enriched,
}
OUT_PATH.write_text(json.dumps(analysis,indent=2)+'\n')
print('INDEPENDENT_DEC2026_ANALYSIS_DONE')
print(json.dumps({k:v for k,v in analysis.items() if k!='events'},indent=2))
print('OUTPUT',OUT_PATH,'sizeMB',OUT_PATH.stat().st_size/1048576)
