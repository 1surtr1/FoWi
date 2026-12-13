#!/usr/bin/env python3
"""Describe post-publication price lifecycle for public Digash level-break alerts."""
from __future__ import annotations
import csv, datetime as dt, json
from pathlib import Path
from statistics import median

ROOT = Path("data/historical/binance-um-daily")
INPUTS = [
    ("discovery", Path("docs/research/digash-free-breakout-alerts-2026-12-04-13.json")),
    ("holdout", Path("docs/research/digash-free-breakout-holdout-2026-11-25-to-12-04-early.json")),
]
SECONDS = {"1m":60,"3m":180,"5m":300,"15m":900,"30m":1800,"1h":3600,"2h":7200,"4h":14400}
HORIZONS = {"15m":900,"1h":3600,"4h":14400,"24h":86400}

def read_candles(symbol, interval, cache):
    key=(symbol,interval)
    if key in cache:return cache[key]
    result=[]
    for fp in sorted((ROOT/symbol/interval).glob(f"{symbol}-{interval}-*.csv")):
        with fp.open(newline="") as handle:
            reader=csv.reader(handle); next(reader,None)
            for row in reader:
                if row and row[0].isdigit():
                    result.append({"time":int(row[0]),"open":float(row[1]),"high":float(row[2]),"low":float(row[3]),"close":float(row[4])})
    result.sort(key=lambda x:x["time"])
    deduped=[]
    for c in result:
        if not deduped or c["time"]!=deduped[-1]["time"]:deduped.append(c)
    cache[key]=deduped
    return deduped

def hit(c, level, side):
    return c["high"]>=level if side=="resistance" else c["low"]<=level

def close_beyond(c, level, side):
    return c["close"]>=level if side=="resistance" else c["close"]<=level

def analyze(ref,sample,cache):
    symbol=ref["market"]["symbol"]; interval=ref["market"]["interval"]
    post=ref["observation"]["firstVisibleAt"]
    post_ms=int(dt.datetime.fromisoformat(post.replace("Z","+00:00")).timestamp()*1000)
    levels=sorted(float(v) for v in ref["observation"]["geometry"]["levels"])
    row={"sample":sample,"postId":ref["observation"]["geometry"]["telegramPostId"],"publishedAt":post,
         "symbol":symbol,"interval":interval,"levels":levels,"series":False,"nextDay":False,
         "side":"unknown","previousClose":None,"near":None,"far":None,"horizons":{},"notes":[]}
    if interval not in SECONDS or len(levels)<2:
        row["notes"].append("Unsupported timeframe or fewer than two levels.");return row
    candles=read_candles(symbol,interval,cache)
    if not candles:
        row["notes"].append("No local historical candles.");return row
    step=SECONDS[interval]*1000
    prior=[c for c in candles if c["time"]+step<=post_ms]
    if not prior:
        row["notes"].append("No completed candle before Telegram publication.");return row
    previous=prior[-1]; row["previousClose"]=previous["close"]
    row["side"]="resistance" if previous["close"]<levels[0] else "support" if previous["close"]>levels[-1] else "ambiguous"
    if row["side"]=="ambiguous":
        row["notes"].append("Previous close was inside the published levels; direction is ambiguous.");return row
    row["near"]=levels[0] if row["side"]=="resistance" else levels[-1]
    row["far"]=levels[-1] if row["side"]=="resistance" else levels[0]
    first_open=((post_ms+step-1)//step)*step
    future=[c for c in candles if first_open<=c["time"]<first_open+86400000]
    if not future:
        row["notes"].append("No post-publication candles.");return row
    row["series"]=True
    next_day_start=((post_ms//86400000)+1)*86400000
    row["nextDay"]=any(c["time"]>=next_day_start for c in future)
    gaps=sum(1 for a,b in zip(future,future[1:]) if b["time"]-a["time"]!=step)
    row["gapCount"]=gaps
    def window(seconds):
        end=first_open+seconds*1000
        required=list(range(first_open,end,step))
        bytime={c["time"]:c for c in future if c["time"]<end}
        if not required or len(required)!=len(bytime) or any(t not in bytime for t in required):return None
        return [bytime[t] for t in required]
    for label,seconds in HORIZONS.items():
        w=window(seconds)
        if w is None:
            row["horizons"][label]={"complete":False};continue
        near_i=next((i for i,c in enumerate(w) if hit(c,row["near"],row["side"])),None)
        far_i=next((i for i,c in enumerate(w) if hit(c,row["far"],row["side"])),None)
        beyond_i=next((i for i,c in enumerate(w) if close_beyond(c,row["far"],row["side"])),None)
        two_i=next((i for i in range(len(w)-1) if close_beyond(w[i],row["far"],row["side"]) and close_beyond(w[i+1],row["far"],row["side"])),None)
        failed_i=None
        if beyond_i is not None:
            for i in range(beyond_i+1,len(w)):
                c=w[i]
                inside=(row["near"]<c["close"]<row["far"]) if row["side"]=="resistance" else (row["far"]<c["close"]<row["near"])
                if inside:failed_i=i;break
        last=w[-1]
        terminal="beyond_far" if close_beyond(last,row["far"],row["side"]) else "inside_range" if close_beyond(last,row["near"],row["side"]) else "before_near"
        row["horizons"][label]={
          "complete":True,"bars":len(w),"nearTouched":near_i is not None,"farTouched":far_i is not None,
          "farClosedBeyond":beyond_i is not None,"twoConsecutiveClosesBeyond":two_i is not None,
          "closedBackInsideAfterBreak":failed_i is not None,"terminalState":terminal,
          "firstNearTouchMinutes":round((w[near_i]["time"]+step-post_ms)/60000,2) if near_i is not None else None,
          "firstFarTouchMinutes":round((w[far_i]["time"]+step-post_ms)/60000,2) if far_i is not None else None,
          "firstFarCloseMinutes":round((w[beyond_i]["time"]+step-post_ms)/60000,2) if beyond_i is not None else None}
    return row

def summarize(rows,sample,interval,horizon):
    chosen=[x for x in rows if x["sample"]==sample and x["interval"]==interval and x["side"] in ("resistance","support")]
    complete=[x for x in chosen if x["horizons"].get(horizon,{}).get("complete")]
    n=len(complete)
    def count(k):return sum(bool(x["horizons"][horizon].get(k)) for x in complete)
    times=[x["horizons"][horizon]["firstNearTouchMinutes"] for x in complete if x["horizons"][horizon].get("firstNearTouchMinutes") is not None]
    return {"sample":sample,"interval":interval,"horizon":horizon,"eligible":len(chosen),"complete":n,
      "nearTouched":count("nearTouched"),"farTouched":count("farTouched"),"farClosedBeyond":count("farClosedBeyond"),
      "twoConsecutiveClosesBeyond":count("twoConsecutiveClosesBeyond"),"closedBackInsideAfterBreak":count("closedBackInsideAfterBreak"),
      "endBeyondFar":sum(x["horizons"][horizon]["terminalState"]=="beyond_far" for x in complete),
      "endInsideRange":sum(x["horizons"][horizon]["terminalState"]=="inside_range" for x in complete),
      "endBeforeNear":sum(x["horizons"][horizon]["terminalState"]=="before_near" for x in complete),
      "medianMinutesToNearTouch":median(times) if times else None}

def main():
    cache={};rows=[]
    for sample,filename in INPUTS:
        for ref in json.loads(filename.read_text()):rows.append(analyze(ref,sample,cache))
    summaries=[summarize(rows,s,t,h) for s in ("discovery","holdout") for t in ("1m","5m","15m","1h") for h in HORIZONS]
    report={"createdAt":dt.datetime.now(dt.timezone.utc).isoformat(),
      "source":"Public Digash_Formations Telegram alerts + Binance Vision historical USD-M klines",
      "totalAlerts":len(rows),"postPublicationSeriesAvailable":sum(x["series"] for x in rows),
      "nextDayArchiveAvailable":sum(x["nextDay"] for x in rows),"ambiguousSide":sum(x["side"]=="ambiguous" for x in rows),
      "unavailableSeries":sum(not x["series"] for x in rows),
      "limitation":"Telegram post time is a publication timestamp, not the exact private detector trigger time. Outcomes describe price after public posting and do not prove the detector's internal lifecycle or trade profitability. A horizon is counted only if every expected candle through the horizon exists with no gap.",
      "summaries":summaries,"events":rows}
    out="docs/research/digash-public-breakout-lifecycle-2026-12-14"
    Path(out+".json").write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n")
    lines=["# Digash public level-break alert lifecycle — historical price follow-up","",
      f"- Alerts in source sets: {len(rows)}.",
      f"- Post-publication candle series available: {report['postPublicationSeriesAvailable']}.",
      f"- Next-day archive available: {report['nextDayArchiveAvailable']}.",
      f"- Ambiguous-side alerts: {report['ambiguousSide']}; no post-publication series: {report['unavailableSeries']}.","",
      report["limitation"],"",
      "| Sample | TF | Horizon | Complete | Near touched | Far touched | Far close beyond | 2 closes beyond | Back inside after break | End beyond | End inside | End before near | Median min to near touch |",
      "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|"]
    for x in summaries:
      lines.append(f"| {x['sample']} | {x['interval']} | {x['horizon']} | {x['complete']}/{x['eligible']} | {x['nearTouched']} | {x['farTouched']} | {x['farClosedBeyond']} | {x['twoConsecutiveClosesBeyond']} | {x['closedBackInsideAfterBreak']} | {x['endBeyondFar']} | {x['endInsideRange']} | {x['endBeforeNear']} | {x['medianMinutesToNearTouch'] if x['medianMinutesToNearTouch'] is not None else '—'} |")
    lines += ["","## Definitions","",
      "- Near touched: first published level on the expected breakout side was traded through after the Telegram post.",
      "- Far touched: price also traded through the outer published level.",
      "- Far close beyond: a candle closed through the outer level; two consecutive closes is a stricter continuation proxy.",
      "- Back inside after break: a later candle closed back between published levels after a close beyond the far level. This is a rough failed-break/reclaim proxy, not the private Digash invalidation rule.",
      "- A horizon is included only when every expected candle from the first fully post-publication bar through that horizon is present and continuous. Missing next-day archives are not treated as no-touch.",
      "- Outcomes are descriptive after public posting; they do not reconstruct the exact private signal trigger or indicate a filled trade.",""]
    Path(out+".md").write_text("\n".join(lines))
    print("DIGASH_LIFECYCLE_ANALYSIS_COMPLETE "+json.dumps({"alerts":len(rows),"withPostSeries":report["postPublicationSeriesAvailable"],"nextDayArchive":report["nextDayArchiveAvailable"],"ambiguous":report["ambiguousSide"],"output":out+".md","summaryRows":len(summaries)}))

if __name__=="__main__":main()
