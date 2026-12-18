#!/usr/bin/env python3
"""Compare Digash LevelBreak positives with pre-notification matched pseudo-controls."""
from __future__ import annotations
import argparse, csv, json, math, statistics
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

HISTORY, RADIUS, MIN_AGE = 400, 20, 60
TF_MIN = {"1m": 1, "5m": 5}
SAMPLE_INDICES = (399, 799, 1199)
FEATURES = ("nearDistanceAtr", "farDistanceAtr", "levelGapAtr",
            "approachSpeed5AtrPerHour", "approachSpeed15AtrPerHour",
            "approachSpeed30AtrPerHour", "rvol20", "tradesRvol20",
            "directionalDeltaRatio", "rangeAtr", "bodyAtr")

def to_ms(s):
    return int(datetime.fromisoformat(s.replace("Z","+00:00")).timestamp()*1000)

def group_key(symbol, tf, day):
    return f"{symbol}|{tf}|{day}"

def read_rows(path):
    with Path(path).open(newline="",encoding="utf-8") as f:
        return list(csv.DictReader(f))

def atr(rows, period=14):
    if len(rows)<period+1: return None
    tr=[]; prev=None
    for r in rows:
        h,l,c=float(r["high"]),float(r["low"]),float(r["close"])
        ref=c if prev is None else prev
        tr.append(max(h-l,abs(h-ref),abs(l-ref))); prev=c
    v=sum(tr[:period])/period
    for x in tr[period:]: v=(v*(period-1)+x)/period
    return v if v>0 else None

def pivots(history, snapshot_ms, side):
    highs=[]; lows=[]
    for i in range(RADIUS,len(history)-1):
        c=history[i]; left=history[i-RADIUS:i]; right=history[i+1:i+RADIUS+1]; later=history[i+1:]
        hi,lo=float(c["high"]),float(c["low"])
        if all(hi>=float(x["high"]) for x in left) and all(hi>=float(x["high"]) for x in right) and not any(float(x["high"])>hi for x in later):
            highs.append({"price":hi,"side":"resistance","openTime":int(c["open_time"])})
        if all(lo<=float(x["low"]) for x in left) and all(lo<=float(x["low"]) for x in right) and not any(float(x["low"])<lo for x in later):
            lows.append({"price":lo,"side":"support","openTime":int(c["open_time"])})
    out=[]; seen=set()
    for p in reversed(highs+lows):
        k=str(p["price"])
        if k in seen: continue
        seen.add(k)
        age=math.floor((snapshot_ms-p["openTime"])/60000)
        if age>=MIN_AGE and p["side"]==side: out.append({**p,"ageMinutes":age})
    return out

def signed_distance(price,level,side):
    return level-price if side=="resistance" else price-level

def make_features(history,near,far,side,tf):
    h=history[-HISTORY:]; cur=h[-1]; close=float(cur["close"]); a=atr(h)
    if not a: return {}
    dn,df=signed_distance(close,near,side),signed_distance(close,far,side)
    out={"nearDistanceAtr":dn/a,"farDistanceAtr":df/a,"levelGapAtr":abs(far-near)/a}
    for n in (5,15,30):
        old=float(h[-n-1]["close"])
        out[f"approachSpeed{n}AtrPerHour"]=(signed_distance(old,near,side)-dn)/a/(n*TF_MIN[tf]/60)
    qvs=[float(x.get("quote_volume") or 0) for x in h[-21:-1]]
    trs=[float(x.get("trades") or 0) for x in h[-21:-1]]
    qv=float(cur.get("quote_volume") or 0); nt=float(cur.get("trades") or 0)
    tb=float(cur.get("taker_buy_quote_volume") or 0)
    mq=statistics.median(qvs) if qvs else 0; mt=statistics.median(trs) if trs else 0
    delta=(2*tb-qv)/qv if qv>0 else None
    out["rvol20"]=qv/mq if mq>0 else None
    out["tradesRvol20"]=nt/mt if mt>0 else None
    out["directionalDeltaRatio"]=(delta if side=="resistance" else -delta) if delta is not None else None
    out["rangeAtr"]=(float(cur["high"])-float(cur["low"]))/a
    out["bodyAtr"]=(float(cur["close"])-float(cur["open"]))/a
    return out

def contiguous(rows,step):
    return all(int(rows[i]["open_time"])-int(rows[i-1]["open_time"])==step for i in range(1,len(rows)))

def feature_stats(rows):
    out={}
    for f in FEATURES:
        v=[float(x[f]) for x in rows if x.get(f) is not None and math.isfinite(float(x[f]))]
        out[f]={"n":len(v),"median":statistics.median(v) if v else None,
                "p25":statistics.quantiles(v,n=4)[0] if len(v)>=4 else None,
                "p75":statistics.quantiles(v,n=4)[2] if len(v)>=4 else None}
    return out

def threshold_rates(pos,ctrl,feature,op,thresholds):
    out={}
    for t in thresholds:
        hit=lambda x: x is not None and (x<=t if op=="le" else x>=t)
        p=[x.get(feature) for x in pos]; c=[x.get(feature) for x in ctrl]
        pv=[x for x in p if x is not None]; cv=[x for x in c if x is not None]
        out[str(t)]={"positiveHits":sum(hit(x) for x in pv),"positiveN":len(pv),
          "positiveRate":round(100*sum(hit(x) for x in pv)/len(pv),2) if pv else None,
          "controlHits":sum(hit(x) for x in cv),"controlN":len(cv),
          "controlRate":round(100*sum(hit(x) for x in cv)/len(cv),2) if cv else None}
    return out

def grouped_paired(positives,controls,feature,positive_high):
    ctrl=defaultdict(list)
    for c in controls: ctrl[c["groupKey"]].append(c)
    group_rates=[]; comparisons=wins=ties=0
    for p in positives:
        vals=[c.get(feature) for c in ctrl.get(p["groupKey"],[]) if c.get(feature) is not None]
        x=p.get(feature)
        if x is None or not vals: continue
        local_w=local_t=0; local_n=0
        for y in vals:
            local_n+=1; comparisons+=1
            if math.isclose(float(x),float(y),rel_tol=1e-12,abs_tol=1e-12):
                ties+=1; local_t+=1
            elif (float(x)>float(y))==positive_high:
                wins+=1; local_w+=1
        if local_n>local_t: group_rates.append(local_w/(local_n-local_t))
    return {"pairComparisons":comparisons,"positiveWins":wins,"ties":ties,
            "winRatePooledExTies":round(100*wins/(comparisons-ties),2) if comparisons>ties else None,
            "matchedGroups":len(group_rates),
            "meanGroupWinRate":round(100*statistics.mean(group_rates),2) if group_rates else None}

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--input",type=Path,required=True)
    ap.add_argument("--context-dir",type=Path,required=True)
    ap.add_argument("--output-json",type=Path,required=True)
    ap.add_argument("--output-md",type=Path,required=True)
    ap.add_argument("--sample-indices",type=int,nargs="+",default=list(SAMPLE_INDICES),
                    help="Control snapshot bar indices in each 1500-bar context")
    args=ap.parse_args()
    sample_indices=tuple(args.sample_indices)
    if not sample_indices or any(i < HISTORY-1 or i >= 1500 for i in sample_indices):
        raise SystemExit("sample-indices must be between 399 and 1499")
    source=json.loads(args.input.read_text(encoding="utf-8"))
    alerts=source["alerts"]
    excluded_by_tf=Counter(a["market"]["interval"] for a in alerts if a["market"]["interval"] not in TF_MIN)
    all_alert_times=defaultdict(list); alerts_by_group=defaultdict(list)
    for a in alerts:
        tf=a["market"]["interval"]
        if tf not in TF_MIN: continue
        sym=a["market"]["symbol"]; stamp=a["observation"]["firstVisibleAt"]; day=stamp[:10]
        gk=group_key(sym,tf,day); ms=to_ms(stamp)
        all_alert_times[(sym,tf)].append(ms); alerts_by_group[gk].append(a)

    positives=[]
    counters=Counter()
    for gk,items in alerts_by_group.items():
        sides=set()
        for a in items:
            tf=a["market"]["interval"]; sym=a["market"]["symbol"]
            post=to_ms(a["observation"]["firstVisibleAt"])
            levels=sorted(float(x) for x in a["observation"]["geometry"]["levels"])
            rows=sorted(read_rows(a["evidence"]["ohlcvFile"]),key=lambda x:int(x["open_time"]))
            closed=[r for r in rows if int(r["close_time"])<post]
            step=TF_MIN[tf]*60000
            if len(closed)<HISTORY or not contiguous(closed[-HISTORY:],step):
                counters["positive_history_invalid"]+=1; continue
            pc=float(closed[-1]["close"])
            side="resistance" if pc<levels[0] else "support" if pc>levels[-1] else "ambiguous"
            if side=="ambiguous":
                counters["positive_ambiguous"]+=1; continue
            near=levels[0] if side=="resistance" else levels[-1]
            far=levels[-1] if side=="resistance" else levels[0]
            fs=make_features(closed[-HISTORY:],near,far,side,tf)
            if not fs: counters["positive_no_atr"]+=1; continue

            # Independently validate the level selector against the published pair
            # at the exact same pre-post snapshot used for the positive features.
            selector_candidates=pivots(closed[-HISTORY:],post,side)
            selector_candidates=[p for p in selector_candidates if
                (float(p["price"])>pc if side=="resistance" else float(p["price"])<pc)]
            selector_candidates.sort(key=lambda p:abs(float(p["price"])-pc))
            selector_pair=[float(p["price"]) for p in selector_candidates[:2]]
            selector_error=None
            if len(selector_pair)==2:
                published_pair=sorted(levels)[:2]
                direct=sum(abs(selector_pair[i]-published_pair[i])/published_pair[i]*10000 for i in range(2))/2
                reverse=sum(abs(selector_pair[1-i]-published_pair[i])/published_pair[i]*10000 for i in range(2))/2
                selector_error=min(direct,reverse)
            positives.append({"postId":a["observation"]["geometry"]["telegramPostId"],
              "publishedAt":a["observation"]["firstVisibleAt"],"groupKey":gk,
              "symbol":sym,"interval":tf,"side":side,"nearLevel":near,"farLevel":far,
              "selectorPair":selector_pair if len(selector_pair)==2 else None,
              "selectorPairErrorBps":selector_error,**fs})
    positives.sort(key=lambda x:x["publishedAt"])
    first_by_group={}
    for p in positives: first_by_group.setdefault(p["groupKey"],p)
    # The control side is fixed from the earliest public post in that group;
    # later same-day posts cannot retroactively change the control definition.
    group_sides={gk:{p["side"]} for gk,p in first_by_group.items()}

    # Load 257x1500 downloaded context rows. Each context is keyed to the earliest
    # alert in the same symbol/timeframe/day group.
    contexts=defaultdict(list)
    for path in sorted(args.context_dir.glob("batch-*.csv")):
        for row in read_rows(path):
            k=(row["symbol"],row["interval"],row["dayUtc"],str(row["anchorPostId"]))
            contexts[k].append(row)
    controls_by_key={}
    seen_control=set()
    for (sym,tf,day,anchor_id),rows in contexts.items():
        gk=group_key(sym,tf,day)
        group_alerts=alerts_by_group.get(gk,[])
        if not group_alerts or tf not in TF_MIN: counters["context_without_positive"]+=1; continue
        rows.sort(key=lambda x:int(x["open_time"]))
        if len(rows)<HISTORY: counters["context_short"]+=1; continue
        step=TF_MIN[tf]*60000
        if not contiguous(rows,step): counters["context_not_contiguous"]+=1; continue
        sides=group_sides.get(gk,set())
        if not sides: counters["group_no_valid_side"]+=1; continue
        for idx in sample_indices:
            if idx>=len(rows): continue
            hist=rows[idx-HISTORY+1:idx+1]
            if len(hist)<HISTORY or not contiguous(hist,step): continue
            snap=int(rows[idx]["close_time"])+1
            if any(abs(snap-t)<=60*60000 for t in all_alert_times[(sym,tf)]):
                counters["control_excluded_near_post"]+=1; continue
            for side in sides:
                key=(sym,tf,snap,side)
                if key in seen_control:
                    counters["control_duplicate_snapshot"]+=1
                    continue
                close=float(hist[-1]["close"])
                ps=pivots(hist,snap,side)
                ps=[p for p in ps if (float(p["price"])>close if side=="resistance" else float(p["price"])<close)]
                ps.sort(key=lambda p:abs(float(p["price"])-close))
                if len(ps)<2:
                    counters["control_insufficient_levels"]+=1; continue
                near,far=float(ps[0]["price"]),float(ps[1]["price"])
                cf=make_features(hist,near,far,side,tf)
                if not cf: counters["control_no_atr"]+=1; continue
                seen_control.add(key)
                next_posts=[t for t in all_alert_times[(sym,tf)] if t>snap]
                lead=(min(next_posts)-snap)/60000 if next_posts else None
                first_group_post=min(to_ms(a["observation"]["firstVisibleAt"]) for a in group_alerts)
                control={"controlId":f"{sym}-{tf}-{snap}-{side}","groupKey":gk,
                  "originAnchorPostId":int(anchor_id),"snapshotTime":snap,
                  "snapshotUtc":datetime.fromtimestamp(snap/1000,timezone.utc).isoformat(),
                  "minutesBeforeFirstGroupPost":(first_group_post-snap)/60000,
                  "minutesToNextPublicPost":lead,"symbol":sym,"interval":tf,"side":side,
                  "nearLevel":near,"farLevel":far,"nearPivotAgeMinutes":ps[0]["ageMinutes"],
                  "farPivotAgeMinutes":ps[1]["ageMinutes"],**cf}
                controls_by_key[key]=control
    controls=list(controls_by_key.values())
    controls.sort(key=lambda x:(x["symbol"],x["interval"],x["snapshotTime"]))
    positives.sort(key=lambda x:x["publishedAt"])
    # Primary paired test: one first positive per symbol/TF/day group.
    first_positives=list(first_by_group.values())
    groups_with_controls={x["groupKey"] for x in controls}
    matched_positives=[x for x in first_positives if x["groupKey"] in groups_with_controls]

    # Collapse several control snapshots within a group to one median control
    # per group for threshold rates and distribution summaries. This prevents
    # groups with more snapshots from receiving extra weight in the threshold scan.
    grouped_controls=defaultdict(list)
    for c in controls: grouped_controls[c["groupKey"]].append(c)
    control_group_medians=[]
    for gk,items in grouped_controls.items():
        base={"groupKey":gk,"symbol":items[0]["symbol"],"interval":items[0]["interval"],"side":items[0]["side"]}
        for f in FEATURES:
            vals=[float(x[f]) for x in items if x.get(f) is not None]
            base[f]=statistics.median(vals) if vals else None
        control_group_medians.append(base)

    # To match controls only against the side of their corresponding group,
    # preserve the control's groupKey and compare first positive for that group.
    rates={}
    expected_high={"nearDistanceAtr":False,"farDistanceAtr":False,
      "approachSpeed5AtrPerHour":True,"approachSpeed15AtrPerHour":True,
      "approachSpeed30AtrPerHour":True,"rvol20":True,"tradesRvol20":True,
      "directionalDeltaRatio":True,"rangeAtr":True}
    for f,high in expected_high.items():
        rates[f]=grouped_paired(matched_positives,controls,f,high)

    # Robustness subset: retain only matched positive groups where the local
    # selector independently returns a pair within 25 bps of the published pair.
    selector_confirmed_positives=[x for x in matched_positives
        if x.get("selectorPairErrorBps") is not None and x["selectorPairErrorBps"]<=25]
    selector_confirmed_keys={x["groupKey"] for x in selector_confirmed_positives}
    selector_confirmed_controls=[x for x in control_group_medians
        if x["groupKey"] in selector_confirmed_keys]
    selector_confirmed_tests={}
    for feature,op,threshold in (
        ("nearDistanceAtr","le",2.5),
        ("approachSpeed5AtrPerHour","ge",1.0),
        ("rvol20","ge",1.5),
        ("directionalDeltaRatio","ge",0.1),
    ):
        selector_confirmed_tests[feature]={
            "threshold":threshold,
            "positive":threshold_rates(selector_confirmed_positives,selector_confirmed_controls,feature,op,(threshold,))[str(threshold)],
            "control":None,
        }
        selector_confirmed_tests[feature]["control"]={
            "rate":selector_confirmed_tests[feature]["positive"]["controlRate"],
            "n":selector_confirmed_tests[feature]["positive"]["controlN"],
        }

    by_tf={}
    for tf in ("1m","5m"):
        p=[x for x in matched_positives if x["interval"]==tf]
        c=[x for x in control_group_medians if x["interval"]==tf]
        raw_c=[x for x in controls if x["interval"]==tf]
        by_tf[tf]={"matchedPositiveGroups":len(p),"controlGroups":len(c),"controlRows":len(raw_c),
                   "positiveFeatures":feature_stats(p),"controlGroupMedianFeatures":feature_stats(c)}
    thresholds_by_tf={}
    for tf in ("1m","5m"):
        p_tf=[x for x in matched_positives if x["interval"]==tf]
        c_tf=[x for x in control_group_medians if x["interval"]==tf]
        thresholds_by_tf[tf]={
          "nearDistanceAtr_le":threshold_rates(p_tf,c_tf,"nearDistanceAtr","le",(1,1.5,2,2.5,3)),
          "approachSpeed5AtrPerHour_ge":threshold_rates(p_tf,c_tf,"approachSpeed5AtrPerHour","ge",(0,0.5,1,2)),
          "rvol20_ge":threshold_rates(p_tf,c_tf,"rvol20","ge",(1,1.5,2,3))
        }
    selector_summary={}
    for tf in ("1m","5m"):
        tf_rows=[x for x in positives if x["interval"]==tf]
        returned=[x for x in tf_rows if x.get("selectorPairErrorBps") is not None]
        selector_summary[tf]={
          "eligiblePosts":len(tf_rows),"pairsReturned":len(returned),
          "within25Bps":sum(x["selectorPairErrorBps"]<=25 for x in returned),
          "within5Bps":sum(x["selectorPairErrorBps"]<=5 for x in returned),
          "within25BpsRateOfReturned":round(100*sum(x["selectorPairErrorBps"]<=25 for x in returned)/len(returned),2) if returned else None,
          "returnedPairRate":round(100*len(returned)/len(tf_rows),2) if tf_rows else None
        }
    selector_returned=[x for x in positives if x.get("selectorPairErrorBps") is not None]
    selector_parity={
      "eligiblePosts":len(positives),"pairsReturned":len(selector_returned),
      "within25Bps":sum(x["selectorPairErrorBps"]<=25 for x in selector_returned),
      "within5Bps":sum(x["selectorPairErrorBps"]<=5 for x in selector_returned),
      "within25BpsRateOfReturned":round(100*sum(x["selectorPairErrorBps"]<=25 for x in selector_returned)/len(selector_returned),2) if selector_returned else None,
      "returnedPairRate":round(100*len(selector_returned)/len(positives),2) if positives else None,
      "byTimeframe":selector_summary
    }
    lead_all=[x["minutesBeforeFirstGroupPost"] for x in controls]
    lead_by_tf={tf:statistics.median([x["minutesBeforeFirstGroupPost"] for x in controls if x["interval"]==tf]) for tf in ("1m","5m") if any(x["interval"]==tf for x in controls)}
    lead_by_tf_text=", ".join(f"{tf}: {mins:.0f} min" for tf,mins in lead_by_tf.items())
    excluded_by_tf_text=", ".join(f"{n} {tf}" for tf,n in sorted(excluded_by_tf.items()))
    positive_range={
      "firstPublishedAt":positives[0]["publishedAt"] if positives else None,
      "lastPublishedAt":positives[-1]["publishedAt"] if positives else None,
    }
    summary={
      "positivePosts":len(positives),"positivePublishedRangeUtc":positive_range,"positiveGroups":len(first_positives),
      "matchedPositiveGroups":len(matched_positives),"unmatchedPositiveGroups":len(first_positives)-len(matched_positives),
      "controlRows":len(controls),"controlGroups":len(control_group_medians),
      "uniqueControlSnapshots":len(set((x["symbol"],x["interval"],x["snapshotTime"]) for x in controls)),
      "uniqueControlSymbols":len(set(x["symbol"] for x in controls)),
      "positiveByTimeframe":dict(Counter(x["interval"] for x in positives)),
      "excludedByTimeframe":dict(excluded_by_tf),
      "controlByTimeframe":dict(Counter(x["interval"] for x in controls)),
      "groupsWithControls":len(set(x["groupKey"] for x in controls)),
      "controlsPerGroup":dict(Counter(str(v) for v in Counter(x["groupKey"] for x in controls).values())),
      "counters":dict(counters),"paired":rates,
      "selectorPairParity":selector_parity,
      "selectorConfirmedMatchedGroups":len(selector_confirmed_positives),
      "selectorConfirmedThresholds":selector_confirmed_tests,
      "medianMinutesBeforeFirstGroupPost":statistics.median(lead_all) if lead_all else None,
      "medianMinutesBeforeFirstGroupPostByTimeframe":lead_by_tf,
      "thresholdsByTimeframe":thresholds_by_tf,
      "thresholdsMatchedGroups":{
        "nearDistanceAtr_le":threshold_rates(matched_positives,control_group_medians,"nearDistanceAtr","le",(0.5,1,1.5,2,2.5,3)),
        "approachSpeed5AtrPerHour_ge":threshold_rates(matched_positives,control_group_medians,"approachSpeed5AtrPerHour","ge",(0,0.25,0.5,1,2)),
        "rvol20_ge":threshold_rates(matched_positives,control_group_medians,"rvol20","ge",(1,1.5,2,3)),
        "directionalDeltaRatio_ge":threshold_rates(matched_positives,control_group_medians,"directionalDeltaRatio","ge",(0,0.1,0.2,0.3))
      },
      "limitations":[
        "Each control is sampled from a pre-notification historical context within a symbol/timeframe/UTC-date-of-event stratum that later has at least one public LevelBreak post. The control snapshot may lie on an earlier UTC date. This is an event-conditioned risk set, not a random sample of all Binance symbols or all no-alert days.",
        "A control is a candle snapshot with no public Telegram LevelBreak post for the same symbol/timeframe within +/-60 minutes. It cannot prove the private Digash backend had no candidate or suppressed no alert.",
        ("Control snapshots are spaced at least 400 bars apart; their 400-bar lookback windows do not overlap." if all((sample_indices[i]-sample_indices[i-1])>=HISTORY for i in range(1,len(sample_indices))) else "This sensitivity sample uses control snapshots closer than 400 bars apart; their 400-bar lookback windows overlap and observations are correlated."),
        "Control levels are reconstructed with the local 400-bar / radius-20 / pivot-age >=60m hypothesis, not verified private backend parity.",
        "Only 1m and 5m are included because the selector hypothesis is not validated on higher timeframes.",
        "Taker delta is approximated from candle taker_buy_quote_volume; it is not tick-level aggTrades delta and cannot reveal the exchange order book."
      ]
    }
    result={"capturedAt":datetime.now(timezone.utc).isoformat(timespec="seconds"),
      "method":{"historyBars":HISTORY,"pivotRadius":RADIUS,"minimumPivotAgeMinutes":MIN_AGE,
        "sampleIndices":list(sample_indices),"publicAlertExclusionMinutes":60,
        "overlappingLookbackWindows":any((sample_indices[i]-sample_indices[i-1])<HISTORY for i in range(1,len(sample_indices))),
        "controlDefinition":"Pre-notification same-symbol/timeframe/day snapshots; same-side nearest two surviving pivots >=60m old; no public post within +/-60m; 400-bar lookback ending at the listed indices.","overlappingLookbackWindows":any((sample_indices[i]-sample_indices[i-1])<HISTORY for i in range(1,len(sample_indices)))},
      "summary":summary,"positives":positives,"controls":controls}
    args.output_json.parent.mkdir(parents=True,exist_ok=True)
    args.output_json.write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")

    pstats,cstats=feature_stats(matched_positives),feature_stats(control_group_medians)
    lines=["# Digash pre-notification matched pseudo-controls — 1m/5m","",
      f"- Positive notifications: **{len(positives)}**; unique symbol/TF/day groups: **{len(first_positives)}**; groups with controls: **{len(matched_positives)}**.",
      f"- Positive publication range (UTC): **{positive_range['firstPublishedAt']}** to **{positive_range['lastPublishedAt']}**.",
      f"- Pre-notification pseudo-controls: **{len(controls)}** snapshots across **{summary['controlGroups']}** groups and **{summary['uniqueControlSymbols']}** symbols. Threshold distributions use one median control per group.",
      f"- Excluded from the 307-post source because the pivot selector is only validated on 1m/5m: **{sum(excluded_by_tf.values())}** posts ({excluded_by_tf_text}).",
      f"- Median control lead time before the first public post: **{summary['medianMinutesBeforeFirstGroupPost']:.0f} minutes**; by TF: {lead_by_tf_text}.",
      f"- Control bar indices within each 1,500-bar pre-post context: **{list(sample_indices)}**.",
      "- Matching stratum is symbol × timeframe × UTC date of the eventual first public post. Control timestamps themselves may fall on an earlier UTC date; median lead times above make this explicit.",
      "- Each control is from a historical 400-bar block before the first post in its matched stratum; no public post for the symbol/timeframe within ±60 minutes of the control snapshot.",
      "- These remain public-channel pseudo-controls, not verified detector backend non-events.","",
      "## Sample counts","","| TF | Positive groups | Controls |","|---|---:|---:|"]
    for tf in ("1m","5m"):
        lines.append(f"| {tf} | {by_tf[tf]['matchedPositiveGroups']} | {by_tf[tf]['controlGroups']} groups ({by_tf[tf]['controlRows']} snapshots) |")
    lines += ["","## Candidate pivot-pair selector parity","",
      "At each positive post's pre-notification snapshot, the 400-bar / radius-20 / pivot-age >=60m candidate selector chooses the nearest two same-side surviving pivots. Pair error is the best of direct/reversed ordering against the published pair.",
      "| TF | Eligible posts | Pair returned | Within 25 bps | Within 5 bps | Pair match rate among returned |","|---|---:|---:|---:|---:|---:|"]
    for tf,v in selector_summary.items():
        lines.append(f"| {tf} | {v['eligiblePosts']} | {v['pairsReturned']} | {v['within25Bps']} | {v['within5Bps']} | {v['within25BpsRateOfReturned']}% |")
    lines.append(f"| Total | {selector_parity['eligiblePosts']} | {selector_parity['pairsReturned']} | {selector_parity['within25Bps']} | {selector_parity['within5Bps']} | {selector_parity['within25BpsRateOfReturned']}% |")
    lines += ["","## Threshold robustness on selector-confirmed groups","",
      f"Restricting to **{len(selector_confirmed_positives)}** matched groups where the local positive pair selector is within 25 bps of the actual published levels:",
      "| Feature | Threshold | Positive rate | Control rate |",
      "|---|---:|---:|---:|"]
    for feature,v in selector_confirmed_tests.items():
        z=v["positive"]
        lines.append(f"| {feature} | {v['threshold']} | {z['positiveRate']}% (n={z['positiveN']}) | {z['controlRate']}% (n={z['controlN']}) |")
    lines += ["","## Paired feature comparisons","","Each first positive per symbol/TF/UTC-date-of-alert group is compared only with controls from that same matched stratum.",
      "| Feature | Pair comparisons | Positive wins | Pooled win rate | Mean group win rate |","|---|---:|---:|---:|---:|"]
    for f,v in rates.items():
        pooled=(str(v["winRatePooledExTies"])+"%") if v["winRatePooledExTies"] is not None else "—"
        group=(str(v["meanGroupWinRate"])+"%") if v["meanGroupWinRate"] is not None else "—"
        lines.append(f"| {f} | {v['pairComparisons']} | {v['positiveWins']} | {pooled} | {group} |")
    lines += ["","## Threshold scan","","| Test | Threshold | Positive rate | Control rate |","|---|---:|---:|---:|"]
    for label,table in summary["thresholdsMatchedGroups"].items():
        for threshold,v in table.items():
            lines.append(f"| {label} | {threshold} | {v['positiveRate']}% (n={v['positiveN']}) | {v['controlRate']}% (n={v['controlN']}) |")
    lines += ["","## Threshold scan by timeframe","", "Each rate uses matched groups only; a single median is taken over each group's control snapshots."]
    for tf, tables in summary["thresholdsByTimeframe"].items():
        lines += ["",f"### {tf}","","| Test | Threshold | Positive rate | Control rate |","|---|---:|---:|---:|"]
        for label,table in tables.items():
            for threshold,v in table.items():
                lines.append(f"| {label} | {threshold} | {v['positiveRate']}% (n={v['positiveN']}) | {v['controlRate']}% (n={v['controlN']}) |")
    lines += ["","## Median and interquartile range (one row per matched group)","","| Feature | Positive median [P25, P75] | Control-group median [P25, P75] |"]
    for f in FEATURES:
        p,c=pstats[f],cstats[f]
        def show(x):
            if x["median"] is None: return "—"
            return f"{x['median']:.4g} [{x['p25']:.4g}, {x['p75']:.4g}]" if x["p25"] is not None else f"{x['median']:.4g}"
        lines.append(f"| {f} | {show(p)} | {show(c)} |")
    lines += ["","## Feature definitions","",
      "- `nearDistanceAtr` and `farDistanceAtr`: signed distance from the latest completed close to the nearest/farther same-side level, divided by Wilder ATR(14).",
      "- `approachSpeed5/15/30AtrPerHour`: decrease in signed distance over the preceding 5/15/30 candles, normalized by ATR and elapsed hours; positive means moving toward the level.",
      "- `rvol20`: current candle quote volume divided by the median of the previous 20 candles.",
      "- `directionalDeltaRatio`: taker-buy quote volume minus taker-sell quote volume, divided by total quote volume, with sign oriented toward the expected break (buy aggression for resistance; sell aggression for support).",
      "- Selector parity is a best pair match to the two published levels; it validates the local reconstruction used to form controls, not the private server implementation.",
      "- Threshold rates use one median control snapshot per matched symbol/TF/event-date group; paired win rates compare each positive with its available raw controls and are clustered by group.",
      "- The selector-confirmed sensitivity uses only first positive events whose reconstructed pair is within 25 bps of the published pair; results are reported separately from the full matched sample.",
      "","## Limitations",""]+["- "+x for x in summary["limitations"]]
    fence=chr(96)*3
    lines += ["","## Rebuilding the raw control contexts","",
      "The frozen sampling plan is `docs/research/digash-negative-controls-context-manifest-2026-12-19.json`. Raw Binance USD-M klines are intentionally kept out of Git; recreate them from the public endpoint with:",
      "",fence+"bash","python3 scripts/fetch-digash-negative-control-contexts.py",fence,""]
    lines += ["","## Reproduction","",fence+"bash",
      "python3 scripts/analyse-digash-independent-negative-controls.py \\",
      "  --input docs/research/digash-free-breakout-exact-timestamps-2026-11-25-to-17.json \\",
      "  --context-dir data/research_sources/digash-negative-controls-context-2026-12-19 \\",
      "  --output-json docs/research/digash-independent-negative-controls-2026-12-19.json \\",
      "  --output-md docs/research/digash-independent-negative-controls-2026-12-19.md",
      fence,""]
    args.output_md.parent.mkdir(parents=True,exist_ok=True)
    args.output_md.write_text("\n".join(lines),encoding="utf-8")
    print(json.dumps(summary,ensure_ascii=False,indent=2))

if __name__=="__main__": main()
