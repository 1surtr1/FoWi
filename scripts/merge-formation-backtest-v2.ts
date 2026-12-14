import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

type Trade = {
  kind: string; symbol: string; interval: string; triggerTime: number; exitTime: number;
  direction: "long" | "short"; entry: number; stop: number; target: number;
  grossR: number; netR: number; costR: number; outcome: "target" | "stop" | "time";
  barsHeld: number; qualityGrade: string; split: "train" | "holdout" | "boundary"; actualEntryRr?: number;
};
type Part = {
  createdAt: string; source: string; dataDirectory: string; settings: Record<string, unknown>;
  method: string[]; warmupSkipped: number; skippedGapEntries: number; overlapBlockedMss?: number;
  coverage: Array<{ symbol: string; interval: string; bars: number; from: string; to: string; files: string[] }>;
  trades: Trade[];
  contextSummary: Record<string, number>;
};
const partFiles = [
  "docs/research/formation-backtest-v2-part-a.json",
  "docs/research/formation-backtest-v2-part-b.json",
  "docs/research/formation-backtest-v2-part-c.json",
];
const output = "docs/research/formation-backtest-v2-2026-12-14.json";
const markdown = "docs/research/formation-backtest-v2-2026-12-14.md";
const kinds = ["Level bounce", "Level fakeout", "Retest", "MSS", "BOS", "Trendline", "Trendline break", "Consolidation"];
const fmt = (v: number | null, digits = 2) => v === null || !Number.isFinite(v) ? "—" : v.toFixed(digits);
function summarize(rows: Trade[]) {
  const ordered = [...rows].sort((a,b) => a.triggerTime-b.triggerTime);
  const wins = ordered.filter(x => x.netR > 0);
  const losses = ordered.filter(x => x.netR <= 0);
  const winSum = wins.reduce((s,x)=>s+x.netR,0);
  const lossSum = Math.abs(losses.reduce((s,x)=>s+x.netR,0));
  const laneGroups = new Map<string,Trade[]>();
  for (const row of ordered) {
    const key = row.symbol+"|"+row.interval;
    const lane = laneGroups.get(key) ?? [];
    lane.push(row); laneGroups.set(key,lane);
  }
  let worstLaneDrawdownR=0, worstLosingStreak=0;
  for (const lane of laneGroups.values()) {
    let equity=0,peak=0,dd=0,streak=0,maxStreak=0;
    for (const row of lane) {
      equity += row.netR; peak=Math.max(peak,equity); dd=Math.max(dd,peak-equity);
      streak = row.netR <= 0 ? streak+1 : 0; maxStreak=Math.max(maxStreak,streak);
    }
    worstLaneDrawdownR=Math.max(worstLaneDrawdownR,dd);
    worstLosingStreak=Math.max(worstLosingStreak,maxStreak);
  }
  return {
    trades:ordered.length,target:ordered.filter(x=>x.outcome==="target").length,
    stop:ordered.filter(x=>x.outcome==="stop").length,time:ordered.filter(x=>x.outcome==="time").length,
    winRate:ordered.length?wins.length/ordered.length*100:null,
    grossExpectancyR:ordered.length?ordered.reduce((s,x)=>s+x.grossR,0)/ordered.length:null,
    netExpectancyR:ordered.length?ordered.reduce((s,x)=>s+x.netR,0)/ordered.length:null,
    averageCostR:ordered.length?ordered.reduce((s,x)=>s+x.costR,0)/ordered.length:null,
    profitFactor:lossSum>0?winSum/lossSum:null,
    netR:ordered.reduce((s,x)=>s+x.netR,0),worstLaneDrawdownR,worstLosingStreak,
    averageBarsHeld:ordered.length?ordered.reduce((s,x)=>s+x.barsHeld,0)/ordered.length:null,
  };
}
async function main() {
  const parts: Part[] = await Promise.all(partFiles.map(async f => JSON.parse(await readFile(f,"utf8")) as Part));
  const rawTrades = parts.flatMap(p=>p.trades);
  const rejectedLowRrEntries = rawTrades.filter(x => Math.abs(x.target-x.entry)/Math.abs(x.entry-x.stop) < 1.35).length;
  const holdoutFrom = Date.parse(String(parts[0].settings.holdoutFrom)) / 1000;
  const trades = rawTrades
    .map(x=>({
      ...x,
      actualEntryRr:Math.abs(x.target-x.entry)/Math.abs(x.entry-x.stop),
      split: x.triggerTime >= holdoutFrom ? "holdout" as const
        : x.exitTime < holdoutFrom ? "train" as const : "boundary" as const,
    }))
    .filter(x=>x.actualEntryRr>=1.35)
    .sort((a,b)=>a.triggerTime-b.triggerTime);
  const boundaryExcluded = trades.filter(x=>x.split==="boundary").length;
  const coverage = parts.flatMap(p=>p.coverage).sort((a,b)=>a.symbol.localeCompare(b.symbol)||a.interval.localeCompare(b.interval));
  const formations = kinds.map(kind => {
    const selected=trades.filter(x=>x.kind===kind);
    return {kind,all:summarize(selected),train:summarize(selected.filter(x=>x.split==="train")),holdout:summarize(selected.filter(x=>x.split==="holdout"))};
  });
  const intervals = [...new Set(coverage.map(x=>x.interval))].sort((a,b)=>Number(a.replace("m",""))-Number(b.replace("m","")));
  const byTimeframe = intervals.map(interval=>{
    const selected=trades.filter(x=>x.interval===interval);
    return {interval,all:summarize(selected),train:summarize(selected.filter(x=>x.split==="train")),holdout:summarize(selected.filter(x=>x.split==="holdout"))};
  });
  const lanes = coverage.map(row=>({symbol:row.symbol,interval:row.interval,bars:row.bars,all:summarize(trades.filter(x=>x.symbol===row.symbol&&x.interval===row.interval))}));
  const contextSummary: Record<string,number> = {};
  for (const part of parts) for (const [k,v] of Object.entries(part.contextSummary)) contextSummary[k]=(contextSummary[k]??0)+v;
  const stressTrades = trades.map(x=>({...x,netR:x.grossR-x.costR*2}));
  const stress = {
    feeBpsPerSide:10,slippageBpsPerSide:4,
    all:summarize(stressTrades),
    train:summarize(stressTrades.filter(x=>x.split==="train")),
    holdout:summarize(stressTrades.filter(x=>x.split==="holdout")),
    byFormation:kinds.map(kind=>({kind,all:summarize(stressTrades.filter(x=>x.kind===kind)),holdout:summarize(stressTrades.filter(x=>x.kind===kind&&x.split==="holdout"))})),
  };
  const report = {
    createdAt:new Date().toISOString(),source:parts[0].source,dataDirectory:parts[0].dataDirectory,settings:parts[0].settings,
    method:[...parts[0].method,"At the next-open fill, executable geometric R/R is rechecked; entries below 1.35R are excluded."],
    warmupSkipped:parts.reduce((s,p)=>s+p.warmupSkipped,0),
    skippedGapEntries:parts.reduce((s,p)=>s+p.skippedGapEntries,0)+rejectedLowRrEntries,
    overlapBlockedMss:parts.reduce((s,p)=>s+(p.overlapBlockedMss??0),0),
    rejectedLowRrEntries,
    boundaryExcluded,
    coverage,formations,byTimeframe,lanes,contextSummary,stress,trades,
  };
  await mkdir(path.dirname(output),{recursive:true});
  await writeFile(output,JSON.stringify(report,null,2)+"\n","utf8");
  const lines=[
    "# FoWi formation backtest v2 — 14 December 2026","",
    "## Method","",...report.method.map(x=>"- "+x),
    "- Dataset: "+coverage.length+" symbol/timeframe lanes; "+coverage.reduce((s,x)=>s+x.bars,0).toLocaleString("en-US")+" candles across six USD-M contracts, 5m and 15m, January–November 2026.",
    "- Data split: train through 2026-08-31; holdout from 2026-09-01 UTC.",
    "- Baseline costs per side: 5 bps commission + 2 bps slippage.",
    "- Stress costs per side: 10 bps commission + 4 bps slippage (modeled by doubling observed execution-cost R).",
    "- Horizon: 72 bars. Entries use the next candle open after signal/retest confirmation.",
    "- Skipped for incomplete 24h context: "+report.warmupSkipped.toLocaleString("en-US")+" bars; gap / executable R/R entries skipped: "+report.skippedGapEntries.toLocaleString("en-US")+".",
    "- MSS candidates blocked by an already-open MSS position: "+report.overlapBlockedMss.toLocaleString("en-US")+".",
    "- Boundary-crossing trades excluded from train-only statistics: "+boundaryExcluded.toLocaleString("en-US")+".",
    "",
    "## By formation — net R expectancy (baseline)",
    "",
    "| Formation | Train trades | Train WR | Train exp. | Train PF | Holdout trades | Holdout WR | Holdout exp. | Holdout PF |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|",
    ...formations.map(x=>"| "+x.kind+" | "+x.train.trades+" | "+fmt(x.train.winRate,1)+"% | "+fmt(x.train.netExpectancyR,3)+"R | "+fmt(x.train.profitFactor)+" | "+x.holdout.trades+" | "+fmt(x.holdout.winRate,1)+"% | "+fmt(x.holdout.netExpectancyR,3)+"R | "+fmt(x.holdout.profitFactor)+" |"),
    "",
    "## Whole sample — cost-aware",
    "",
    "| Formation | Trades | WR | Gross exp. | Net exp. | Avg cost | PF | Net R | Target | Stop | Time |",
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ...formations.map(x=>"| "+x.kind+" | "+x.all.trades+" | "+fmt(x.all.winRate,1)+"% | "+fmt(x.all.grossExpectancyR,3)+"R | "+fmt(x.all.netExpectancyR,3)+"R | "+fmt(x.all.averageCostR,3)+"R | "+fmt(x.all.profitFactor)+" | "+fmt(x.all.netR)+"R | "+x.all.target+" | "+x.all.stop+" | "+x.all.time+" |"),
    "",
    "## Cost stress — 10 bps fee + 4 bps slippage per side",
    "",
    "| Scope | Trades | Net exp. | PF | Net R |",
    "|---|---:|---:|---:|---:|",
    "| All | "+stress.all.trades+" | "+fmt(stress.all.netExpectancyR,3)+"R | "+fmt(stress.all.profitFactor)+" | "+fmt(stress.all.netR)+"R |",
    "| Train | "+stress.train.trades+" | "+fmt(stress.train.netExpectancyR,3)+"R | "+fmt(stress.train.profitFactor)+" | "+fmt(stress.train.netR)+"R |",
    "| Holdout | "+stress.holdout.trades+" | "+fmt(stress.holdout.netExpectancyR,3)+"R | "+fmt(stress.holdout.profitFactor)+" | "+fmt(stress.holdout.netR)+"R |",
    "",
    "## Stress by formation — holdout",
    "",
    "| Formation | Holdout trades | Baseline exp. | Stress exp. | Stress PF |",
    "|---|---:|---:|---:|---:|",
    ...stress.byFormation.map(x=>{const base=formations.find(f=>f.kind===x.kind)!;return "| "+x.kind+" | "+x.holdout.trades+" | "+fmt(base.holdout.netExpectancyR,3)+"R | "+fmt(x.holdout.netExpectancyR,3)+"R | "+fmt(x.holdout.profitFactor)+" |";}),
    "",
    "## By timeframe — baseline",
    "",
    "| TF | Trades | WR | Gross exp. | Net exp. | PF | Train exp. | Holdout exp. |",
    "|---|---:|---:|---:|---:|---:|---:|---:|",
    ...byTimeframe.map(x=>"| "+x.interval+" | "+x.all.trades+" | "+fmt(x.all.winRate,1)+"% | "+fmt(x.all.grossExpectancyR,3)+"R | "+fmt(x.all.netExpectancyR,3)+"R | "+fmt(x.all.profitFactor)+" | "+fmt(x.train.netExpectancyR,3)+"R | "+fmt(x.holdout.netExpectancyR,3)+"R |"),
    "",
    "## Context and lifecycle checks","",
    "| Metric | Count |","|---|---:|",
    ...Object.entries(contextSummary).map(([k,v])=>"| "+k+" | "+v+" |"),
    "",
    "## Per symbol/timeframe","",
    "| Symbol | TF | Bars | Trades | Net exp. | PF |","|---|---|---:|---:|---:|---:|",
    ...lanes.map(x=>"| "+x.symbol+" | "+x.interval+" | "+x.bars+" | "+x.all.trades+" | "+fmt(x.all.netExpectancyR,3)+"R | "+fmt(x.all.profitFactor)+" |"),
    "",
    "## Data coverage","",
    "| Symbol | TF | Bars | From | To |","|---|---|---:|---|---|",
    ...coverage.map(x=>"| "+x.symbol+" | "+x.interval+" | "+x.bars+" | "+x.from.slice(0,10)+" | "+x.to.slice(0,10)+" |"),
    "",
    "## Limitations","",
    "OHLCV cannot reproduce historical DOM walls, intrabar level-breakout alerts, funding payments, spread changes, queue priority or market impact. Density reaction, falling knife and limit-order bounce are not trade-tested without historical L2 data. The level-breakout warning requires an unfinished candle, so monthly close-only klines cannot reconstruct its true intrabar alert timestamp. Context-only labels are counted but not assigned PnL. Results test FoWi's current public-rule implementations, not Digash's private/proprietary logic. Six symbols and one year are a research sample, not proof of a universal edge.",
    "",
  ];
  await writeFile(markdown,lines.join("\n"),"utf8");
  process.stdout.write("MERGED_FORMATION_BACKTEST_V2 "+JSON.stringify({
    output,markdown,coverage:coverage.length,bars:coverage.reduce((s,x)=>s+x.bars,0),
    rawTrades:rawTrades.length,rejectedLowRrEntries,overlapBlockedMss:report.overlapBlockedMss,boundaryExcluded,eligibleTrades:trades.length,
    byFormation:formations.map(x=>({kind:x.kind,all:x.all,train:x.train,holdout:x.holdout})),
    stress:{all:stress.all,holdout:stress.holdout},contextSummary,
  },null,2)+"\n");
}
main().catch(e=>{process.stderr.write(String(e?.stack??e)+"\n");process.exitCode=1;});
