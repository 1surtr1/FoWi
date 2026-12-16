#!/usr/bin/env python3
"""Descriptive, predeclared market-regime audit for the fixed Reacceptance detector."""
import json, math, statistics
from pathlib import Path
D=json.loads(Path('data/historical/vwap-dva-reacceptance-events-2026.json').read_text())
E=D['events']
def qtile(xs,q):
    xs=sorted(x for x in xs if x is not None and math.isfinite(x))
    if not xs:return None
    p=(len(xs)-1)*q; a=math.floor(p); b=math.ceil(p)
    return xs[a]+(xs[b]-xs[a])*(p-a)
def summarize(rows):
    resolved=[e for e in rows if e.get('outcome') in ('target','stop')]
    wins=[e for e in resolved if e['outcome']=='target']
    losses=[e for e in resolved if e['outcome']=='stop']
    if not resolved:return {'n':len(rows),'resolved':0}
    net=[e['netR'] for e in resolved]
    gross=[e['grossR'] for e in resolved]
    pos=sum(x for x in net if x>0); neg=-sum(x for x in net if x<0)
    vals=lambda k:[e[k] for e in rows if e.get(k) is not None and math.isfinite(e[k])]
    def med(k):
        x=vals(k);return round(statistics.median(x),5) if x else None
    return {'n':len(rows),'resolved':len(resolved),'wins':len(wins),'winRate':round(len(wins)/len(resolved),4),
      'grossExpR':round(sum(gross)/len(resolved),5),'netExpR':round(sum(net)/len(resolved),5),
      'PF':round(pos/neg,4) if neg else None,'medianCostR':med('costR'),'medianRiskPct':med('riskPercent'),
      'medianRR':med('rewardRisk'),'avgHoldBars':round(statistics.mean(e['holdBars'] for e in resolved),3),
      'unresolved':len(rows)-len(resolved)}
def group_stats(field, make_key, min_n=50):
    g={}
    for e in E:
      k=make_key(e)
      if k is None:continue
      g.setdefault((e['split'],k),[]).append(e)
    out={}
    for (sp,k),rows in sorted(g.items(), key=lambda x:(x[0][0],str(x[0][1]))):
      if len(rows)>=min_n:out.setdefault(sp,{})[str(k)]=summarize(rows)
    return out
# Training-only tercile cuts for descriptive volatility; not for changing any detector setting.
train_atr=[e['atrPercent'] for e in E if e['split']=='train']
vol_lo,vol_hi=qtile(train_atr,1/3),qtile(train_atr,2/3)
# Training-only trend/efficiency cut. Fixed 0.35 directional efficiency convention.
def trend(e):
    r=e.get('return4hPercent');eff=e.get('efficiency4h')
    if r is None or eff is None:return None
    if eff>=0.35 and r>=0.20:return '4h-up-efficient'
    if eff>=0.35 and r<=-0.20:return '4h-down-efficient'
    return '4h-range-or-choppy'
def vol(e):
    x=e.get('atrPercent')
    if x is None:return None
    return 'low-vol(train-tercile)' if x<=vol_lo else 'high-vol(train-tercile)' if x>=vol_hi else 'mid-vol(train-tercile)'
def age(e):
    x=e['priorAcceptedMinutes']
    return '<=10m' if x<=10 else '15-30m' if x<=30 else '35-60m' if x<=60 else '>60m'
def stretch(e):
    x=e['priorMaxExcursionAtr']
    return '<=0.5ATR' if x<=0.5 else '0.5-1ATR' if x<=1 else '>1ATR'
def depth(e):
    x=e['reentrySigma']
    return 'outer-half(0.5-1sigma)' if x>0.5 else 'inner-half(<=0.5sigma)'
def hour(e):
    h=e['utcHour']
    return 'Asia-00-07' if h<7 else 'Europe-07-13' if h<13 else 'US-13-21' if h<21 else 'late-21-24'
def ret4h(e):
    x=e.get('return4hPercent')
    if x is None:return None
    return '<=-1%' if x<=-1 else '-1% to -0.2%' if x<=-.2 else '-0.2% to +0.2%' if x<.2 else '+0.2% to +1%' if x<1 else '>=+1%'
def eff4h(e):
    x=e.get('efficiency4h')
    return None if x is None else 'low-eff<0.35' if x<.35 else 'high-eff>=0.35'
def reentry_direction_alignment(e):
    # Was the broader 4h drift opposed to the mean-reversion position?
    r=e.get('return4hPercent')
    if r is None:return None
    # For long DVA reacceptance from below, positive broader drift aligns; for shorts, negative aligns.
    aligned=(r>0) if e['direction']=='long' else (r<0)
    return 'with-4h-drift' if aligned else 'against-4h-drift'
def price_delta(e):
    x=e.get('triggerDeltaKline')
    if x is None:return None
    aligned=x>0 if e['direction']=='long' else x<0
    return 'kline-delta-aligned' if aligned else 'kline-delta-opposed'
def avg(vals):
    vals=[x for x in vals if x is not None and math.isfinite(x)]
    return round(statistics.mean(vals),5) if vals else None

out={
 'source':'Fixed production Reacceptance detector; existing 2026 Jan-Nov 1m Binance Vision archives aggregated to 5m; one position per symbol/session, next-bar open, stop-first, 180 bars, 14bps round trip.',
 'count':{'train':sum(e['split']=='train' for e in E),'holdout':sum(e['split']=='holdout' for e in E)},
 'volatilityCutsFromTrainOnly':{'atrPercent33':vol_lo,'atrPercent67':vol_hi},
 'overall':{s:summarize([e for e in E if e['split']==s]) for s in ('train','holdout')},
 'bySymbol':{s:{sym:summarize([e for e in E if e['split']==s and e['symbol']==sym]) for sym in sorted(set(e['symbol'] for e in E))} for s in ('train','holdout')},
 'regimes':{
   '4hTrendAndEfficiency':group_stats('trend',trend),
   '4hReturn':group_stats('ret4h',ret4h),
   '4hEfficiency':group_stats('eff4h',eff4h),
   'atrVolatilityTerciles':group_stats('volatility',vol),
   'hourBlock':group_stats('hour',hour),
   'priorAcceptedDuration':group_stats('acceptanceDuration',age),
   'priorStretch':group_stats('priorMaxExcursion',stretch),
   'reentryDepth':group_stats('reentryDepth',depth),
   'directionVs4hDrift':group_stats('driftAlignment',reentry_direction_alignment),
   'candleDeltaAlignment':group_stats('deltaAlignment',price_delta),
 },
 'rawFeatureMeans':{s:{k:avg([e[k] for e in E if e['split']==s]) for k in ['riskPercent','rewardRisk','costR','atrPercent','return4hPercent','efficiency4h','rv4hPercent','return24hPercent','efficiency24h','priorMaxExcursionAtr','priorAcceptedMinutes','reentrySigma','bandWidthPercent','volumeVs12hAverage','bodyToRange','upperWickToRange','lowerWickToRange']} for s in ('train','holdout')},
 'dataQuality':{'eventsWithEntryOutcome':sum(e.get('outcome') is not None for e in E),'missingRiskReward':sum(e.get('rewardRisk') is None for e in E),'sessions':len(set((e['symbol'],e['session']) for e in E))}
}
Path('data/historical/vwap-dva-reacceptance-price-analysis.json').write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps(out,indent=2))
