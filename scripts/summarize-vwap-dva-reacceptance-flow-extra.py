#!/usr/bin/env python3
"""Reproducible grouped summaries from the enriched sampled Reacceptance events."""
import json, statistics
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
IN=ROOT/'data/historical/vwap-dva-reacceptance-flow-analysis.json'
OUT=ROOT/'data/historical/vwap-dva-reacceptance-flow-extra.json'
E=json.loads(IN.read_text())['events']
def stats(rows):
 r=[x for x in rows if x.get('outcome') in ('target','stop')]
 if not r:return {'n':len(rows),'resolved':0}
 w=sum(x['outcome']=='target' for x in r);net=[x['netR'] for x in r];gross=[x['grossR'] for x in r];pos=sum(x for x in net if x>0);neg=-sum(x for x in net if x<0)
 return {'n':len(rows),'resolved':len(r),'winRate':round(w/len(r),4),'grossExpR':round(statistics.mean(gross),5),'netExpR':round(statistics.mean(net),5),'PF':round(pos/neg,4) if neg else None}
def group(keyfn,min_n=25):
 out={}
 for split in ('train','holdout'):
  buckets={}
  for e in E:
   if e['split']!=split:continue
   k=keyfn(e)
   if k is not None:buckets.setdefault(k,[]).append(e)
  out[split]={k:stats(v) for k,v in sorted(buckets.items()) if len(v)>=min_n}
 return out
def oi5sign(e):
 x=e.get('oi',{}).get('change5mPct') if e.get('oi') else None
 return None if x is None else 'OI5 down' if x<0 else 'OI5 up' if x>0 else 'OI5 flat'
def oi15sign(e):
 x=e.get('oi',{}).get('change15mPct') if e.get('oi') else None
 return None if x is None else 'OI15 down' if x<0 else 'OI15 up' if x>0 else 'OI15 flat'
def both(e):
 a=e.get('oi',{}).get('change5mPct') if e.get('oi') else None;b=e.get('oi',{}).get('change15mPct') if e.get('oi') else None
 if a is None or b is None:return None
 if a<0 and b<0:return 'OI5+OI15 both down'
 if a>0 and b>0:return 'OI5+OI15 both up'
 return 'OI5/OI15 mixed'
def oi15delta15(e):
 o=e.get('oi',{}).get('change15mPct') if e.get('oi') else None;d=e.get('aggTrade15m',{}).get('deltaPct');side=1 if e['direction']=='long' else -1
 if o is None or d is None:return None
 return ('OI15 down' if o<0 else 'OI15 up')+' / '+('Delta15 aligned' if d*side>0 else 'Delta15 opposed')
def oi5delta5(e):
 o=e.get('oi',{}).get('change5mPct') if e.get('oi') else None;d=e.get('aggTrade5m',{}).get('deltaPct');side=1 if e['direction']=='long' else -1
 if o is None or d is None:return None
 return ('OI5 down' if o<0 else 'OI5 up')+' / '+('Delta5 aligned' if d*side>0 else 'Delta5 opposed')
result={'source':'Group summaries derived from the as-of enriched sampled event file; no parameter selection or tuning.',
 'groups':{
  'OI15Sign':group(oi15sign),
  'OI5AndOI15Direction':group(both),
  'OI15AndDelta15':group(oi15delta15),
  'OI5AndDelta5':group(oi5delta5),
 }}
OUT.write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps(result,indent=2));print('OUTPUT',OUT)
