#!/usr/bin/env python3
"""Causal feature-filter replay for FoWi's fixed close-confirmed 1ATR/1R baseline."""
from __future__ import annotations
import bisect, concurrent.futures, datetime as dt, io, json, math, os, random, subprocess, zipfile
from array import array
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CANDIDATES_FILE = Path(os.environ.get("CANDIDATES_FILE", "/tmp/fowi-filter-experiment/candidates.json"))
OUT_MD = ROOT / "docs/research/level-breakout-filter-experiment-2026-12-14.md"
OUT_JSON = ROOT / "docs/research/level-breakout-filter-experiment-2026-12-14.json"
CHART_ROOT = ROOT / "data/historical/formation-benchmark-2026"
MINUTE_ROOT = ROOT / "data/historical/formation-breakout-1m-2026"
BTC_ROOT = ROOT / "data/historical/market-context/BTCUSDT/4h"
HOLDOUT_FROM = int(dt.datetime(2026, 9, 1, tzinfo=dt.timezone.utc).timestamp())
FEE_BPS, SLIPPAGE_BPS = 5.0, 2.0
HORIZON_CHART_BARS, DEPTH_MAX_AGE_SEC = 72, 60
BOOTSTRAP_REPS, BOOTSTRAP_BLOCK_DAYS = 5000, 7

class Bars:
    def __init__(self):
        self.t=array("q"); self.o=array("d"); self.h=array("d"); self.l=array("d")
        self.c=array("d"); self.v=array("d"); self.q=array("d"); self.taker_q=array("d")

def load_bars(folder: Path) -> Bars:
    out=Bars()
    for file in sorted(folder.glob("*.csv")):
        with file.open("r",encoding="utf-8") as fh:
            for line in fh:
                if not line or not line[0].isdigit(): continue
                p=line.rstrip("\r\n").split(",")
                if len(p)<11: continue
                try:
                    t=int(p[0])//1000; o,h,l,c=map(float,p[1:5])
                    v=float(p[5] or 0); q=float(p[7] or 0); tq=float(p[10] or 0)
                except (ValueError,IndexError): continue
                if out.t and t<=out.t[-1]:
                    if t==out.t[-1]: continue
                    raise RuntimeError(f"Unsorted candle data in {file}")
                if not (o>0 and h>=max(o,c) and l<=min(o,c) and l>0 and c>0): continue
                out.t.append(t); out.o.append(o); out.h.append(h); out.l.append(l)
                out.c.append(c); out.v.append(v); out.q.append(q); out.taker_q.append(tq)
    return out

def ema(values, period):
    result=array("d")
    if not values: return result
    alpha=2.0/(period+1.0); current=values[0]; result.append(current)
    for value in values[1:]:
        current=alpha*value+(1.0-alpha)*current; result.append(current)
    return result

def day_start(ts): return ts//86400*86400

def fetch_depth_day(key):
    symbol, day=key
    url=f"https://data.binance.vision/data/futures/um/daily/bookDepth/{symbol}/{symbol}-bookDepth-{day}.zip"
    try:
        proc=subprocess.run(["curl","-fsSL","--retry","2","--max-time","75",url],
            stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=90,check=False)
        if proc.returncode:
            return key,[],proc.stderr.decode("utf-8","replace")[-200:]
        ds=int(dt.datetime.strptime(day,"%Y-%m-%d").replace(tzinfo=dt.timezone.utc).timestamp())
        snapshots=[]; current=None; values={}
        with zipfile.ZipFile(io.BytesIO(proc.stdout)) as zf:
            with zf.open(zf.namelist()[0]) as fh:
                for raw in fh:
                    if raw.startswith(b"timestamp,"): continue
                    p=raw.rstrip(b"\r\n").split(b",")
                    if len(p)<4: continue
                    try:
                        ts=ds+int(p[0][11:13])*3600+int(p[0][14:16])*60+int(p[0][17:19])
                        pct=float(p[1]); notional=float(p[3])
                    except (ValueError,IndexError): continue
                    if current is not None and ts!=current:
                        if all(x in values for x in (-1.0,-0.2,0.2,1.0)):
                            snapshots.append((current,values[-0.2],values[0.2],values[-1.0],values[1.0]))
                        values={}
                    current=ts
                    if pct in (-1.0,-0.2,0.2,1.0): values[pct]=notional
        if current is not None and all(x in values for x in (-1.0,-0.2,0.2,1.0)):
            snapshots.append((current,values[-0.2],values[0.2],values[-1.0],values[1.0]))
        return key,snapshots,None
    except Exception as exc:
        return key,[],str(exc)[:200]

def add_depth_features(candidates):
    grouped=defaultdict(list)
    for i,r in enumerate(candidates):
        day=dt.datetime.fromtimestamp(r["entryTime"],tz=dt.timezone.utc).date().isoformat()
        grouped[(r["symbol"],day)].append(i)
    keys=sorted(grouped); available=0; failed=[]
    with concurrent.futures.ThreadPoolExecutor(max_workers=16) as pool:
        futures=[pool.submit(fetch_depth_day,k) for k in keys]
        for n,future in enumerate(concurrent.futures.as_completed(futures),1):
            key,snaps,error=future.result()
            if error or not snaps:
                failed.append({"symbol":key[0],"date":key[1],"error":error or "empty archive"})
                continue
            times=[x[0] for x in snaps]
            for i in grouped[key]:
                r=candidates[i]; query=int(r["entryTime"])-1
                pos=bisect.bisect_right(times,query)-1
                if pos<0: continue
                snap=snaps[pos]; age=query-snap[0]
                if age<0 or age>DEPTH_MAX_AGE_SEC: continue
                b02,a02,b1,a1=snap[1:]
                near=b02+a02; wide=b1+a1
                if near<=0 or wide<=0: continue
                sign=1.0 if r["direction"]=="long" else -1.0
                r["dom_near_signed"]=sign*(b02-a02)/near
                r["dom_wide_signed"]=sign*(b1-a1)/wide
                r["dom_snapshot_age_sec"]=age; available+=1
            if n%100==0 or n==len(keys):
                print(f"BOOKDEPTH {n}/{len(keys)} day-files; mapped={available}/{len(candidates)}",flush=True)
    return {"requested_symbol_days":len(keys),"available_candidate_snapshots":available,
            "candidate_count":len(candidates),"coverage_pct":100.0*available/max(1,len(candidates)),
            "failed_files":failed}

def enrich_features(candidates,minute_by_symbol,btc,chart_by_symbol_tf):
    btc_close_times=[t+4*3600 for t in btc.t]
    btc50=ema(btc.c,50); btc200=ema(btc.c,200)
    by_symbol=defaultdict(list)
    for r in candidates: by_symbol[r["symbol"]].append(r)
    for symbol,rows in by_symbol.items():
        minute=minute_by_symbol[symbol]; rows.sort(key=lambda r:r["entryTime"])
        cursor=0; current_day=None; day_quote=0.0; day_volume=0.0
        for r in rows:
            et=int(r["entryTime"]); day=day_start(et)
            if day!=current_day:
                current_day=day; cursor=bisect.bisect_left(minute.t,day); day_quote=0.0; day_volume=0.0
            mi=bisect.bisect_left(minute.t,et)
            while cursor<mi and cursor<len(minute.t):
                day_quote+=minute.q[cursor]; day_volume+=minute.v[cursor]; cursor+=1
            r["minute_entry_index"]=mi if mi<len(minute.t) and minute.t[mi]==et else None
            vwap=day_quote/day_volume if day_volume>0 else None
            interval_sec=300 if r["interval"]=="5m" else 900
            signal_time=et-interval_sec; chart=chart_by_symbol_tf[(symbol,r["interval"])]
            ci=bisect.bisect_left(chart.t,signal_time)
            if ci<len(chart.t) and chart.t[ci]==signal_time:
                qv=chart.q[ci]
                prior=sum(chart.q[max(0,ci-20):ci])/min(20,ci) if ci>0 else 0
                r["rvol"]=qv/prior if prior>0 else None
                delta=2.0*chart.taker_q[ci]/qv-1.0 if qv>0 else None
                r["taker_delta"]=delta
                r["taker_delta_signed"]=(delta if r["direction"]=="long" else -delta) if delta is not None else None
                price=chart.c[ci]
                r["daily_vwap"]=vwap
                r["vwap_aligned"]=bool(vwap and (price>vwap if r["direction"]=="long" else price<vwap))
                r["close_vs_vwap_signed"]=(price/vwap-1.0)*(1.0 if r["direction"]=="long" else -1.0) if vwap else None
            else:
                r["rvol"]=None; r["taker_delta"]=None; r["taker_delta_signed"]=None
                r["daily_vwap"]=vwap; r["vwap_aligned"]=None; r["close_vs_vwap_signed"]=None
            bi=bisect.bisect_right(btc_close_times,et)-1
            if bi>=199:
                close=btc.c[bi]
                regime="bull" if close>btc200[bi] and btc50[bi]>btc200[bi] else (
                    "bear" if close<btc200[bi] and btc50[bi]<btc200[bi] else "neutral")
                r["btc_regime"]=regime
                r["btc_regime_aligned"]=(regime=="bull" and r["direction"]=="long") or (regime=="bear" and r["direction"]=="short")
            else:
                r["btc_regime"]=None; r["btc_regime_aligned"]=None
        print(f"FEATURES {symbol}: {len(rows)}",flush=True)

def simulate(candidates,minute_by_symbol):
    next_allowed={}; trades=[]; blocked=0; skipped=0
    for r in sorted(candidates,key=lambda x:(x["entryTime"],x["setupTime"])):
        lane=(r["symbol"],r["interval"]); et=int(r["entryTime"])
        if et<=next_allowed.get(lane,-1): blocked+=1; continue
        minute=minute_by_symbol[r["symbol"]]; start=r.get("minute_entry_index")
        if start is None: start=bisect.bisect_left(minute.t,et)
        if start>=len(minute.t) or minute.t[start]!=et: skipped+=1; continue
        entry=float(r["entry"]); risk=float(r["atr"])
        if risk<=0: skipped+=1; continue
        long=r["direction"]=="long"; stop=entry-risk if long else entry+risk
        target=entry+risk if long else entry-risk
        horizon=HORIZON_CHART_BARS*(5 if r["interval"]=="5m" else 15)
        end=min(len(minute.t)-1,start+horizon); exit_idx=end; exit_price=minute.c[end]; outcome="time"
        for i in range(start,end+1):
            stop_hit=minute.l[i]<=stop if long else minute.h[i]>=stop
            target_hit=minute.h[i]>=target if long else minute.l[i]<=target
            if stop_hit:
                exit_idx=i; exit_price=min(stop,minute.o[i]) if long else max(stop,minute.o[i]); outcome="stop"; break
            if target_hit:
                exit_idx=i; exit_price=max(target,minute.o[i]) if long else min(target,minute.o[i]); outcome="target"; break
        gross=((exit_price-entry) if long else (entry-exit_price))/risk
        cost=(FEE_BPS+SLIPPAGE_BPS)/10000.0*(entry+exit_price)/risk
        stress_cost=2*(FEE_BPS+SLIPPAGE_BPS)/10000.0*(entry+exit_price)/risk
        exit_time=minute.t[exit_idx]; next_allowed[lane]=exit_time
        if et<HOLDOUT_FROM and exit_time>=HOLDOUT_FROM: continue
        trades.append({"symbol":r["symbol"],"interval":r["interval"],"direction":r["direction"],
            "entryTime":et,"exitTime":exit_time,"date":dt.datetime.fromtimestamp(et,tz=dt.timezone.utc).date().isoformat(),
            "grossR":gross,"netR":gross-cost,"stressNetR":gross-stress_cost,"outcome":outcome,
            "split":"train" if et<HOLDOUT_FROM else "holdout"})
    return trades,{"blocked_by_open_trade":blocked,"invalid_entry_skipped":skipped}

def summarize(rows):
    n=len(rows)
    if not n:return {"trades":0,"net_expectancy_R":None,"gross_expectancy_R":None,"profit_factor":None,"win_rate_pct":None,"net_R":0.0,"stress_expectancy_R":None,"lanes":0}
    wins=[r["netR"] for r in rows if r["netR"]>0]; losses=[r["netR"] for r in rows if r["netR"]<=0]
    loss_abs=-sum(losses)
    return {"trades":n,"net_expectancy_R":sum(r["netR"] for r in rows)/n,
        "gross_expectancy_R":sum(r["grossR"] for r in rows)/n,"profit_factor":sum(wins)/loss_abs if loss_abs>0 else None,
        "win_rate_pct":len(wins)*100.0/n,"net_R":sum(r["netR"] for r in rows),
        "stress_expectancy_R":sum(r["stressNetR"] for r in rows)/n,
        "lanes":len({(r["symbol"],r["interval"]) for r in rows})}

def bootstrap_ci(rows):
    days=[(dt.date(2026,9,1)+dt.timedelta(days=i)).isoformat() for i in range(91)]
    by_day=defaultdict(list)
    for r in rows:by_day[r["date"]].append(r["netR"])
    sums=[sum(by_day[d]) for d in days]; counts=[len(by_day[d]) for d in days]
    rng=random.Random(261214); max_start=len(days)-BOOTSTRAP_BLOCK_DAYS
    values=[]; blocks=math.ceil(len(days)/BOOTSTRAP_BLOCK_DAYS)
    for _ in range(BOOTSTRAP_REPS):
        total=0.0;n=0
        for _b in range(blocks):
            s=rng.randrange(max_start+1)
            for j in range(s,min(s+BOOTSTRAP_BLOCK_DAYS,len(days))):
                total+=sums[j];n+=counts[j]
        values.append(total/n if n else 0.0)
    values.sort()
    return {"replications":BOOTSTRAP_REPS,"block_days":BOOTSTRAP_BLOCK_DAYS,
        "ci95_low":values[int(.025*BOOTSTRAP_REPS)],"ci95_high":values[int(.975*BOOTSTRAP_REPS)],
        "share_positive":sum(v>0 for v in values)/BOOTSTRAP_REPS}

def ensure_btc_context():
    """Fetch missing BTC 4h context klines needed for the non-lookahead regime filter."""
    BTC_ROOT.mkdir(parents=True, exist_ok=True)
    months=[]; y,m=2025,9
    while (y,m)<=(2026,11):
        months.append(f"{y:04d}-{m:02d}")
        m+=1
        if m==13:y,m=y+1,1
    for month in months:
        name=f"BTCUSDT-4h-{month}"
        dest=BTC_ROOT/(name+".csv")
        if dest.exists() and dest.stat().st_size>1000:continue
        url=f"https://data.binance.vision/data/futures/um/monthly/klines/BTCUSDT/4h/{name}.zip"
        proc=subprocess.run(["curl","-fsSL","--retry","2","--max-time","60",url],
            stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=75,check=False)
        if proc.returncode:
            raise RuntimeError(f"Cannot fetch BTC 4h context {month}: {proc.stderr.decode('utf-8','replace')[-200:]}")
        with zipfile.ZipFile(io.BytesIO(proc.stdout)) as zf:
            dest.write_bytes(zf.read(zf.namelist()[0]))
        print(f"BTC4H {month}: cached",flush=True)

def main():
    payload=json.loads(CANDIDATES_FILE.read_text()); candidates=payload["candidates"]; symbols=payload["symbols"]
    print(f"Loaded {len(candidates)} close-confirmed candidates",flush=True)
    minutes={s:load_bars(MINUTE_ROOT/s/"1m") for s in symbols}
    for s,b in minutes.items():print(f"MINUTE {s}: {len(b.t)}",flush=True)
    ensure_btc_context()
    btc=load_bars(BTC_ROOT)
    if len(btc.t)<400:raise RuntimeError("BTC 4h archive missing or short")
    charts={(s,tf):load_bars(CHART_ROOT/s/tf) for s in symbols for tf in ("5m","15m")}
    enrich_features(candidates,minutes,btc,charts); charts.clear()
    depth=add_depth_features(candidates)

    def has(r,k):return r.get(k) is not None
    masks={
        "baseline":lambda r:True,
        "volume_RVOL_ge_1.2":lambda r:has(r,"rvol") and r["rvol"]>=1.2,
        "volume_RVOL_ge_1.5":lambda r:has(r,"rvol") and r["rvol"]>=1.5,
        "taker_delta_aligned_ge_0":lambda r:has(r,"taker_delta_signed") and r["taker_delta_signed"]>=0,
        "taker_delta_aligned_ge_0.10":lambda r:has(r,"taker_delta_signed") and r["taker_delta_signed"]>=.10,
        "taker_delta_aligned_ge_0.20":lambda r:has(r,"taker_delta_signed") and r["taker_delta_signed"]>=.20,
        "VWAP_direction_aligned":lambda r:r.get("vwap_aligned") is True,
        "BTC_4H_regime_aligned":lambda r:r.get("btc_regime_aligned") is True,
        "depth_0.2pct_aligned":lambda r:has(r,"dom_near_signed") and r["dom_near_signed"]>=0,
        "depth_1.0pct_aligned":lambda r:has(r,"dom_wide_signed") and r["dom_wide_signed"]>=0,
        "volume1.2_plus_delta0":lambda r:has(r,"rvol") and has(r,"taker_delta_signed") and r["rvol"]>=1.2 and r["taker_delta_signed"]>=0,
        "volume1.2_plus_delta0.10":lambda r:has(r,"rvol") and has(r,"taker_delta_signed") and r["rvol"]>=1.2 and r["taker_delta_signed"]>=.10,
        "flow_plus_VWAP":lambda r:has(r,"rvol") and has(r,"taker_delta_signed") and r["rvol"]>=1.2 and r["taker_delta_signed"]>=.10 and r.get("vwap_aligned") is True,
        "flow_VWAP_BTC_regime":lambda r:has(r,"rvol") and has(r,"taker_delta_signed") and r["rvol"]>=1.2 and r["taker_delta_signed"]>=.10 and r.get("vwap_aligned") is True and r.get("btc_regime_aligned") is True,
        "flow_VWAP_BTC_depth0.2":lambda r:has(r,"rvol") and has(r,"taker_delta_signed") and r["rvol"]>=1.2 and r["taker_delta_signed"]>=.10 and r.get("vwap_aligned") is True and r.get("btc_regime_aligned") is True and has(r,"dom_near_signed") and r["dom_near_signed"]>=0,
    }
    rows_out=[];trade_sets={}
    for name,pred in masks.items():
        selected=[r for r in candidates if pred(r)]
        trades,replay=simulate(selected,minutes)
        train=[r for r in trades if r["split"]=="train"];hold=[r for r in trades if r["split"]=="holdout"]
        result={"name":name,"candidate_count":len(selected),"candidate_retention_pct":100*len(selected)/len(candidates),
            "train":summarize(train),"holdout":summarize(hold),"replay":replay}
        rows_out.append(result);trade_sets[name]=trades
        print(f"RESULT {name}: train {result['train']['trades']} / {result['train']['net_expectancy_R']}R; holdout {result['holdout']['trades']} / {result['holdout']['net_expectancy_R']}R",flush=True)

    dom_rows=[r for r in candidates if has(r,"dom_near_signed")]
    dom_trades,dom_replay=simulate(dom_rows,minutes)
    dom_base={"candidate_count":len(dom_rows),"train":summarize([r for r in dom_trades if r["split"]=="train"]),
        "holdout":summarize([r for r in dom_trades if r["split"]=="holdout"]),"replay":dom_replay}
    baseline=next(r for r in rows_out if r["name"]=="baseline")
    min_n=max(100,int(baseline["train"]["trades"]*.25))
    eligible=[r for r in rows_out if r["name"]!="baseline" and r["train"]["trades"]>=min_n and r["train"]["lanes"]>=8]
    best=max(eligible,key=lambda r:r["train"]["net_expectancy_R"]) if eligible else None
    selected_name=best["name"] if best else "baseline"
    base_hold=[r for r in trade_sets["baseline"] if r["split"]=="holdout"]
    filt_hold=[r for r in trade_sets[selected_name] if r["split"]=="holdout"]
    per_tf=[]
    for tf in ("5m","15m"):
        per_tf.append({"interval":tf,
            "baseline_train":summarize([r for r in trade_sets["baseline"] if r["split"]=="train" and r["interval"]==tf]),
            "filtered_train":summarize([r for r in trade_sets[selected_name] if r["split"]=="train" and r["interval"]==tf]),
            "baseline_holdout":summarize([r for r in trade_sets["baseline"] if r["split"]=="holdout" and r["interval"]==tf]),
            "filtered_holdout":summarize([r for r in trade_sets[selected_name] if r["split"]=="holdout" and r["interval"]==tf])})
    result={"createdAt":dt.datetime.now(dt.timezone.utc).isoformat(),
        "baseline":{"id":"close-confirmed|stop-1ATR|target-1.0R","train":baseline["train"],"holdout":baseline["holdout"],"candidate_count":len(candidates)},
        "depth_coverage":depth,"dom_matched_baseline":dom_base,"strategies":rows_out,
        "best_filter_selected_on_train_only":{"name":selected_name,"minimum_train_trades":min_n,"minimum_train_lanes":8,
            "train":best["train"] if best else baseline["train"],"holdout":best["holdout"] if best else baseline["holdout"],
            "holdout_bootstrap":bootstrap_ci(filt_hold)},
        "baseline_holdout_bootstrap":bootstrap_ci(base_hold),"by_timeframe":per_tf,
        "feature_definitions":{
            "rvol":"Confirmation candle quote volume divided by mean quote volume of previous 20 completed chart candles; current candle excluded.",
            "taker_delta":"2*taker_buy_quote_volume/quote_volume-1, direction-adjusted so positive means taker flow agrees with the breakout.",
            "VWAP":"UTC-day cumulative quote volume / base volume using 1m bars through the completed confirmation candle; long above, short below.",
            "BTC_regime":"Last fully closed BTCUSDT 4h candle; bull = close>EMA200 and EMA50>EMA200; bear = close<EMA200 and EMA50<EMA200; otherwise neutral.",
            "depth_0.2pct":"Latest Binance bookDepth snapshot strictly before entry, no older than 60 seconds; signed (bid notional-ask notional)/total at +/-0.2%.",
            "depth_1.0pct":"Same calculation at +/-1.0%; cumulative depth bands, not a level-by-level L2 book."},
        "fixed_rules":{"entry":"close-confirmed; next 1m open remains beyond trigger","stop":"1.0 ATR","target":"1.0R",
            "watch_ttl_chart_bars":72,"horizon_chart_bars":72,"fee_bps_per_side":FEE_BPS,"slippage_bps_per_side":SLIPPAGE_BPS,
            "train":"2026-01-01 through 2026-08-31 UTC","holdout":"2026-09-01 through 2026-11-30 UTC",
            "selection":"Train net expectancy only; minimum 25% of baseline train trades and 8/12 lanes."}}
    by_name={r["name"]:r for r in rows_out}
    baseline_exp=baseline["holdout"]["net_expectancy_R"]
    for row in rows_out:
        row["holdout_delta_vs_baseline_R"]=row["holdout"]["net_expectancy_R"]-baseline_exp
    result["interpretation"]={
        "all_holdout_variants_negative":all(r["holdout"]["net_expectancy_R"]<0 for r in rows_out),
        "train_selected_filter":selected_name,
        "train_selected_holdout_delta_vs_baseline_R":(best["holdout"]["net_expectancy_R"] if best else baseline_exp)-baseline_exp,
        "vwap_holdout_delta_vs_baseline_R":by_name["VWAP_direction_aligned"]["holdout"]["net_expectancy_R"]-baseline_exp,
        "btc_regime_holdout_delta_vs_baseline_R":by_name["BTC_4H_regime_aligned"]["holdout"]["net_expectancy_R"]-baseline_exp,
        "flow_vwap_regime_train_trades":by_name["flow_VWAP_BTC_regime"]["train"]["trades"],
        "flow_vwap_regime_holdout":by_name["flow_VWAP_BTC_regime"]["holdout"],
        "flow_vwap_depth_train_trades":by_name["flow_VWAP_BTC_depth0.2"]["train"]["trades"],
        "flow_vwap_depth_holdout":by_name["flow_VWAP_BTC_depth0.2"]["holdout"],
        "minimum_train_trades_for_selection":min_n,
    }
    OUT_JSON.parent.mkdir(parents=True,exist_ok=True);OUT_JSON.write_text(json.dumps(result,indent=2)+"\n")
    fm=lambda x,d=3:"—" if x is None else f"{x:.{d}f}"
    lines=["# FoWi breakout-quality filters — 14 December 2026","","## Baseline and experiment design","",
        f"- Baseline: close-confirmed, stop 1 ATR, target 1R; {baseline['train']['trades']:,} train / {baseline['holdout']['trades']:,} holdout trades.",
        "- Entry, stop, target, 72-bar watch TTL, execution horizon, fees and slippage are unchanged; only candidate acceptance is filtered.",
        "- Filters are computed from information available at the completed confirmation candle, before the next 1m entry fill.",
        "- Rejected candidates do not occupy a trade; the next candidate in that symbol/timeframe lane may become eligible. Cooldown is replayed for every filtered strategy.",
        "- Costs: 5 bps commission + 2 bps slippage per side. Train Jan–Aug 2026 UTC; holdout Sep–Nov 2026 UTC.","",
        "## Feature rules","","| Feature | Definition |","|---|---|",
        "| Volume | Confirmation candle quote volume / mean quote volume of preceding 20 completed candles. Thresholds: 1.2x and 1.5x. |",
        "| Taker delta | 2 x taker-buy quote volume / quote volume - 1, direction-adjusted. Thresholds: 0, 0.10, 0.20. |",
        "| VWAP | UTC-day cumulative quote/base volume through confirmation candle; long above, short below. |",
        "| Market regime | BTC 4H: bull = close above EMA200 and EMA50 above EMA200; bear inverse. Only aligned directions pass. |",
        "| Depth-band imbalance | Binance bookDepth cumulative notional at +/-0.2% and +/-1%; latest snapshot before entry, <=60s old. Not full L2. |","",
        "## Results","","| Filter | Train n | Train exp. | Train PF | Holdout n | Holdout exp. | Holdout PF | Holdout net R | Delta vs baseline |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|"]
    for r in rows_out:
        lines.append(f"| {r['name']} | {r['train']['trades']} | {fm(r['train']['net_expectancy_R'])}R | {fm(r['train']['profit_factor'],2)} | {r['holdout']['trades']} | {fm(r['holdout']['net_expectancy_R'])}R | {fm(r['holdout']['profit_factor'],2)} | {fm(r['holdout']['net_R'])}R | {fm(r['holdout_delta_vs_baseline_R'])}R |")
    lines += ["","## Depth availability and matched baseline","",
        f"- Fresh depth snapshots: {depth['available_candidate_snapshots']:,}/{depth['candidate_count']:,} candidates ({depth['coverage_pct']:.1f}%).",
        f"- Unique symbol/day archives requested: {depth['requested_symbol_days']:,}; missing/empty archives: {len(depth['failed_files']):,}.",
        f"- Baseline on same depth-available sample: train {dom_base['train']['trades']} trades, {fm(dom_base['train']['net_expectancy_R'])}R; holdout {dom_base['holdout']['trades']} trades, {fm(dom_base['holdout']['net_expectancy_R'])}R.","",
        "## Train-selected filter","","",
        f"- Selected by train only: **{selected_name}**.",
        f"- Train expectancy: baseline {fm(baseline['train']['net_expectancy_R'])}R vs selected {fm(best['train']['net_expectancy_R'] if best else baseline['train']['net_expectancy_R'])}R.",
        f"- Holdout: baseline {baseline['holdout']['trades']} trades / {fm(baseline['holdout']['net_expectancy_R'])}R; selected {len(filt_hold)} trades / {fm(best['holdout']['net_expectancy_R'] if best else baseline['holdout']['net_expectancy_R'])}R.",
        f"- Selected holdout moving-block 95% CI: {fm(result['best_filter_selected_on_train_only']['holdout_bootstrap']['ci95_low'])}R to {fm(result['best_filter_selected_on_train_only']['holdout_bootstrap']['ci95_high'])}R.",
        f"- Baseline holdout moving-block 95% CI: {fm(result['baseline_holdout_bootstrap']['ci95_low'])}R to {fm(result['baseline_holdout_bootstrap']['ci95_high'])}R.","",
        "## Interpretation","",
        f"- No tested filter produced positive holdout expectancy: {all(r['holdout']['net_expectancy_R'] < 0 for r in rows_out)}.",
        f"- The train-selected filter ({selected_name}) changes holdout expectancy by {fm(result['interpretation']['train_selected_holdout_delta_vs_baseline_R'])}R per trade versus baseline; it does not improve the holdout result.",
        f"- VWAP-only and BTC 4H-regime-only diagnostics improve holdout expectancy by {fm(result['interpretation']['vwap_holdout_delta_vs_baseline_R'])}R and {fm(result['interpretation']['btc_regime_holdout_delta_vs_baseline_R'])}R per trade, respectively, but both remain negative.",
        f"- Flow + VWAP + BTC regime has {by_name['flow_VWAP_BTC_regime']['train']['trades']} train / {by_name['flow_VWAP_BTC_regime']['holdout']['trades']} holdout trades and holdout expectancy {fm(by_name['flow_VWAP_BTC_regime']['holdout']['net_expectancy_R'])}R; adding the 0.2% depth condition has {by_name['flow_VWAP_BTC_depth0.2']['train']['trades']} / {by_name['flow_VWAP_BTC_depth0.2']['holdout']['trades']} trades and {fm(by_name['flow_VWAP_BTC_depth0.2']['holdout']['net_expectancy_R'])}R.",
        f"- These combined filters were not selected: their train samples ({by_name['flow_VWAP_BTC_regime']['train']['trades']} and {by_name['flow_VWAP_BTC_depth0.2']['train']['trades']}) are below the pre-set {min_n}-trade minimum. Treat their better holdout figures as hypotheses only, not as a discovered edge.",
        f"- The highest train expectancy among all rows was {by_name['flow_VWAP_BTC_depth0.2']['train']['net_expectancy_R']:.3f}R for flow_VWAP_BTC_depth0.2, but it had only {by_name['flow_VWAP_BTC_depth0.2']['train']['trades']} train trades and failed the sample-size cutoff. Among filters meeting the cutoff, depth_0.2pct_aligned was least-bad on train and slightly worse than baseline on holdout.",
        "- RVOL and taker-delta-only filters did not improve holdout expectancy. The 1.0% depth filter was worse on both splits.",
        "- Baseline and train-selected-filter holdout bootstrap intervals overlap substantially and both lie below zero; this experiment does not establish a statistically reliable improvement.","",
        "## By timeframe","","| TF | Baseline train n/exp | Filter train n/exp | Baseline holdout n/exp | Filter holdout n/exp |","|---|---:|---:|---:|---:|"]
    for r in per_tf:
        lines.append(f"| {r['interval']} | {r['baseline_train']['trades']} / {fm(r['baseline_train']['net_expectancy_R'])}R | {r['filtered_train']['trades']} / {fm(r['filtered_train']['net_expectancy_R'])}R | {r['baseline_holdout']['trades']} / {fm(r['baseline_holdout']['net_expectancy_R'])}R | {r['filtered_holdout']['trades']} / {fm(r['filtered_holdout']['net_expectancy_R'])}R |")
    lines += ["","## Limitations","",
        "- Binance bookDepth is periodic cumulative depth by percentage bands, not a reconstructed price-level DOM. It does not show exact queue position or every wall movement.",
        "- Kline taker delta is aggregated per-candle aggressive volume, not tick-by-tick order-flow sequencing.",
        "- VWAP uses UTC-day boundaries; another session definition may differ.",
        "- BTC 4H EMA regime is one transparent regime proxy, not a complete market-state model.",
        "- Six contracts and one calendar year are a limited sample. The selected filter needs untouched forward validation; results are not a universal trading edge.",""]
    OUT_MD.write_text("\n".join(lines),encoding="utf-8")
    print(f"FILTER_EXPERIMENT_COMPLETE markdown={OUT_MD} json={OUT_JSON}",flush=True)

if __name__=="__main__": main()
