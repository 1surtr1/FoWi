import { readFile, readdir, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Candle, Interval, FormationEvent } from "../src/types";
import { calculateStructure } from "../src/lib/structure";
import { DEFAULT_STRUCTURE_SETTINGS } from "../src/lib/structureSettings";
import { detectLevelBreakout } from "../src/lib/formationDetectors";
import { calculateDigashVisualLevels } from "../src/lib/digashVisualStructure";
import { selectDigashFormationLevelPair } from "../src/lib/digashFormationLevelSelector";
import { isFormationSymbolAllowed } from "../src/lib/formationPolicy";

type Alert = {
  source: { url: string };
  market: { symbol: string; interval: Interval };
  observation: { firstVisibleAt: string; geometry: { levels: number[]; telegramPostId: number } };
};
type VisualLevel = ReturnType<typeof calculateDigashVisualLevels>[number];
type PairMatch = {
  publishedPair: number[];
  visualPair: number[];
  meanErrorBps: number;
  maxErrorBps: number;
  visualMetadata: Array<{price:number;touches:number;ageMinutes:number;distanceBps:number;rankByDistance:number;lastTouchTime:string}>;
};

const ROOT = process.env.DATA_DIR ?? "data/historical/binance-um-daily";
const INPUT = process.env.INPUT ?? "docs/research/digash-free-breakout-alerts-2026-12-04-13.json";
const OUTPUT = process.env.OUTPUT ?? "docs/research/digash-public-breakout-candle-audit-2026-12-04-13";
const JSON_OUTPUT = OUTPUT + ".json";
const SECONDS: Record<Interval, number> = {
  "1m":60,"3m":180,"5m":300,"15m":900,"30m":1800,
  "1h":3600,"2h":7200,"4h":14400,"1d":86400
};

function parseCsv(s: string): Candle[] {
  return s.split(/\r?\n/).flatMap((line) => {
    const c=line.split(",");
    const ms=Number(c[0]);
    if(!Number.isFinite(ms)||!Number.isFinite(Number(c[4]))) return [];
    const x:Candle={time:Math.floor(ms/1000),open:Number(c[1]),high:Number(c[2]),low:Number(c[3]),close:Number(c[4]),volume:Number(c[5])||0,quoteVolume:Number(c[7])||0,trades:Number(c[8])||0,takerBuyVolume:Number(c[9])||0,takerBuyQuoteVolume:Number(c[10])||0,closed:true};
    return x.open>0&&x.close>0&&x.high>=Math.max(x.open,x.close)&&x.low<=Math.min(x.open,x.close)?[x]:[];
  }).sort((a,b)=>a.time-b.time);
}
function f(n:number|null|undefined,d=2):string{return n===null||n===undefined||!Number.isFinite(n)?"—":n.toFixed(d);}
function calculateWilderAtr(candles:Candle[],period=14):number|null{
 if(candles.length<period+1)return null;
 const ranges:number[]=[];
 for(let i=0;i<candles.length;i++){
  const c=candles[i];
  const previousClose=i>0?candles[i-1].close:c.open;
  ranges.push(Math.max(c.high-c.low,Math.abs(c.high-previousClose),Math.abs(c.low-previousClose)));
 }
 let atr=ranges.slice(0,period).reduce((sum,value)=>sum+value,0)/period;
 for(let i=period;i<ranges.length;i++)atr=((atr*(period-1))+ranges[i])/period;
 return atr>0?atr:null;
}
function quantile(values:number[],p:number):number|null{
 if(!values.length)return null;
 const sorted=[...values].sort((a,b)=>a-b);
 const position=(sorted.length-1)*p;
 const low=Math.floor(position),high=Math.ceil(position);
 return sorted[low]+(sorted[high]-sorted[low])*(position-low);
}
function pairError(expected:number[],actual:number[]):{mean:number;max:number}{
 const direct=[Math.abs(actual[0]-expected[0])/expected[0]*10000,Math.abs(actual[1]-expected[1])/expected[1]*10000];
 const reverse=[Math.abs(actual[1]-expected[0])/expected[0]*10000,Math.abs(actual[0]-expected[1])/expected[1]*10000];
 const x=direct[0]+direct[1]<=reverse[0]+reverse[1]?direct:reverse;
 return {mean:(x[0]+x[1])/2,max:Math.max(x[0],x[1])};
}
function combinations(values:number[]):number[][]{
 const pairs:number[][]=[];
 for(let i=0;i<values.length;i++)for(let j=i+1;j<values.length;j++)pairs.push([values[i],values[j]]);
 return pairs;
}
function bestVisualPair(published:number[],visual:VisualLevel[],side:"support"|"resistance"|"ambiguous",previousClose:number,publishedMs:number):PairMatch|null{
 let best:PairMatch|null=null;
 for(const expected of combinations(published)){
  for(let i=0;i<visual.length;i++)for(let j=i+1;j<visual.length;j++){
   if(visual[i].side!==visual[j].side)continue;
   if(side!=="ambiguous"&&visual[i].side!==side)continue;
   const actual=[visual[i].price,visual[j].price];
   const error=pairError(expected,actual);
   if(!best||error.mean<best.meanErrorBps){
    const meta=[visual[i],visual[j]].map(x=>{
     const sameSide=visual.filter(y=>y.side===x.side).sort((a,b)=>Math.abs(a.price-previousClose)-Math.abs(b.price-previousClose));
     return {price:x.price,touches:x.touches,
      ageMinutes:Math.max(0,(publishedMs-x.lastTouchTime*1000)/60000),
      distanceBps:Math.abs(x.price-previousClose)/previousClose*10000,
      rankByDistance:sameSide.findIndex(y=>y.price===x.price)+1,
      lastTouchTime:new Date(x.lastTouchTime*1000).toISOString()};
    });
    best={publishedPair:expected,visualPair:actual,meanErrorBps:error.mean,maxErrorBps:error.max,visualMetadata:meta};
   }
  }
 }
 return best;
}
function bestDetectorPairError(published:number[],actual:number[]):number|null{
 if(actual.length<2)return null;
 let best=Infinity;
 for(const expected of combinations(published)) best=Math.min(best,pairError(expected,actual.slice(0,2)).mean);
 return Number.isFinite(best)?best:null;
}
async function main(){
 const refs=JSON.parse(await readFile(INPUT,"utf8")) as Alert[];
 const rows:any[]=[];
 for(const ref of refs){
  const symbol=ref.market.symbol,interval=ref.market.interval;
  const postId=ref.observation.geometry.telegramPostId;
  const publishedMs=Date.parse(ref.observation.firstVisibleAt);
  const levels=ref.observation.geometry.levels.map(Number).filter(Number.isFinite);
  const low=Math.min(...levels),high=Math.max(...levels);
  const policyEligible=isFormationSymbolAllowed(symbol);
  const row:any={
   postId,url:ref.source.url,publishedAt:ref.observation.firstVisibleAt,symbol,interval,
   publishedLevels:levels,levelCount:levels.length,
   ohlcvAvailable:false,dataLagSeconds:null,priorClosedBars:0,historyWindowBars:0,historyWindowGapCount:null,historyWindowLargestGapSeconds:null,full400BarHistory:false,previousClosedBarTime:null,previousClose:null,
   expectedSide:"unknown",nearestPublishedLevel:null,distanceBps:null,atr14Wilder:null,distanceAtr14:null,
   nearestTouch5m:null,nearestTouch15m:null,nearestTouch60m:null,outerLevelTouched60m:null,
   policyEligible,visualLevelsFound:0,nearestVisualCandidates:[],perLevelMatches:[],
   bestVisualPair:null,bestVisualPairMeanErrorBps:null,bestVisualPairMaxErrorBps:null,
   ageFilteredSelector:null,ageFilteredSelectorMeanErrorBps:null,
   detectorPair:null,detectorDirection:null,detectorPairErrorBps:null,notes:[]
  };
  if(levels.length<2){row.notes.push("Fewer than two published level prices.");rows.push(row);continue;}
  const csvDir=path.join(ROOT,symbol,interval);
  let candles:Candle[];
  try{
   const names=(await readdir(csvDir)).filter(name=>name.startsWith(symbol+"-"+interval+"-")&&name.endsWith(".csv")).sort();
   if(!names.length)throw new Error("No archive files");
   const parts=await Promise.all(names.map(name=>readFile(path.join(csvDir,name),"utf8")));
   const all=parts.flatMap(parseCsv).sort((a,b)=>a.time-b.time);
   candles=all.filter((c,i)=>i===0||c.time!==all[i-1].time);
   row.csvFiles=names.map(name=>path.join(csvDir,name));
  }catch{row.notes.push("Daily historical archive unavailable.");rows.push(row);continue;}
  const publishSec=Math.floor(publishedMs/1000),step=SECONDS[interval];
  const closed=candles.filter(c=>c.time+step<=publishSec);
  if(!closed.length){row.notes.push("No closed candle before post time.");rows.push(row);continue;}
  row.priorClosedBars=closed.length;
  const last400=closed.slice(-400);
  row.historyWindowBars=last400.length;
  const gaps=last400.slice(1).map((c,i)=>c.time-last400[i].time).filter(delta=>delta!==step);
  row.historyWindowGapCount=gaps.length;
  row.historyWindowLargestGapSeconds=gaps.length?Math.max(...gaps):0;
  row.full400BarHistory=last400.length===400&&gaps.length===0;
  const previous=closed.at(-1)!;
  row.previousClosedBarTime=new Date(previous.time*1000).toISOString();
  row.previousClose=previous.close;
  row.dataLagSeconds=publishSec-(previous.time+step);
  if(row.dataLagSeconds>step+10){
   row.notes.push("Archive ends before alert time; previous closed candle is stale by "+row.dataLagSeconds+" seconds.");
   rows.push(row);continue;
  }
  row.ohlcvAvailable=true;
  const side:"support"|"resistance"|"ambiguous"=previous.close<low?"resistance":previous.close>high?"support":"ambiguous";
  row.expectedSide=side;
  const nearest=levels.reduce((a,b)=>Math.abs(a-previous.close)<=Math.abs(b-previous.close)?a:b);
  row.nearestPublishedLevel=nearest;
  row.distanceBps=Math.abs(nearest-previous.close)/previous.close*10000;
  row.atr14Wilder=calculateWilderAtr(closed,14);
  row.distanceAtr14=row.atr14Wilder===null?null:Math.abs(nearest-previous.close)/row.atr14Wilder;
  const near=side==="resistance"?low:side==="support"?high:nearest;
  const outer=side==="resistance"?high:side==="support"?low:nearest;
  const futureStart=Math.ceil(publishedMs/(step*1000))*step*1000;
  const future=candles.filter(c=>c.time*1000>=futureStart);
  function hit(minutes:number,level:number):boolean{
   const end=publishedMs+minutes*60000;
   return future.some(c=>c.time*1000<end&&(side==="resistance"?c.high>=level:side==="support"?c.low<=level:(c.low<=level&&c.high>=level)));
  }
  row.nearestTouch5m=hit(5,near);row.nearestTouch15m=hit(15,near);row.nearestTouch60m=hit(60,near);
  row.outerLevelTouched60m=hit(60,outer);
  if(!policyEligible){row.notes.push("FoWi symbol policy excludes this symbol although Digash published an alert.");rows.push(row);continue;}

  const visualSettings={...DEFAULT_STRUCTURE_SETTINGS,digashLevelPeriod:20,digashLevelTolerancePercent:0.5,digashLevelMinimumTouches:0,digashLevelMinimumAgeHours:0};
  const visualLevels=calculateDigashVisualLevels(closed.slice(-400),visualSettings,publishedMs);
  row.visualLevelsFound=visualLevels.length;
  const eligibleLevels=visualLevels.filter(x=>side==="ambiguous"||x.side===side);
  const distanceRanked=[...eligibleLevels].sort((a,b)=>Math.abs(a.price-previous.close)-Math.abs(b.price-previous.close));
  row.nearestVisualCandidates=distanceRanked.map(x=>({price:x.price,side:x.side,distanceBps:Math.abs(x.price-previous.close)/previous.close*10000,touches:x.touches,ageMinutes:Math.max(0,(publishedMs-x.lastTouchTime*1000)/60000)}));
  row.perLevelMatches=levels.map(price=>{
   let closest:VisualLevel|null=null,err=Infinity;
   for(const candidate of eligibleLevels){
    const d=Math.abs(candidate.price-price)/price*10000;
    if(d<err){err=d;closest=candidate;}
   }
   return {
    publishedPrice:price,matchedVisualPrice:closest?.price??null,
    errorBps:Number.isFinite(err)?err:null,
    matchedWithin25Bps:Number.isFinite(err)&&err<=25,
    matchedWithin5Bps:Number.isFinite(err)&&err<=5,
    touches:closest?.touches??null,
    ageMinutes:closest?Math.max(0,(publishedMs-closest.lastTouchTime*1000)/60000):null,
    distanceFromPreviousCloseBps:closest?Math.abs(closest.price-previous.close)/previous.close*10000:null,
    rankByDistance:closest?distanceRanked.findIndex(x=>x.price===closest!.price&&x.side===closest!.side)+1:null,
    eligibleVisualLevelCount:eligibleLevels.length
   };
  });
  const pair=bestVisualPair(levels,visualLevels,side,previous.close,publishedMs);
  if(pair){row.bestVisualPair=pair;row.bestVisualPairMeanErrorBps=pair.meanErrorBps;row.bestVisualPairMaxErrorBps=pair.maxErrorBps;}
  if(side!=="ambiguous"){
   const selection=selectDigashFormationLevelPair(closed.slice(-400),visualSettings,interval,side,publishedMs);
   row.ageFilteredSelector={status:selection.status,minimumPivotAgeMinutes:selection.minimumPivotAgeMinutes,levels:selection.levels.map(x=>x.price),availableLevels:selection.availableLevels};
   if(selection.levels.length===2) row.ageFilteredSelectorMeanErrorBps=bestDetectorPairError(levels,selection.levels.map(x=>x.price));
  }

  const history=closed.slice(-240);
  const activeTime=Math.floor(publishSec/step)*step;
  const live:Candle={time:activeTime,open:previous.close,high:previous.close,low:previous.close,close:previous.close,volume:0,quoteVolume:0,trades:0,takerBuyVolume:0,takerBuyQuoteVolume:0,closed:false};
  const chart=[...history,live];
  if(chart.length>=40){
   const structure=calculateStructure(history,DEFAULT_STRUCTURE_SETTINGS);
   let event:FormationEvent|null=null;
   try{event=detectLevelBreakout(chart,structure,symbol,interval,{},chart);}catch(error){row.notes.push("Detector error: "+String(error));}
   if(event?.levelPrices&&event.levelPrices.length>=2){
    row.detectorPair=event.levelPrices;row.detectorDirection=event.direction;
    row.detectorPairErrorBps=bestDetectorPairError(levels,event.levelPrices);
   }else row.notes.push("Current FoWi pre-breakout detector did not emit a pair at this reconstructed publication-time snapshot.");
  }else row.notes.push("Insufficient prior candles for current FoWi detector.");
  rows.push(row);
 }
 const available=rows.filter(x=>x.ohlcvAvailable);
 const eligible=rows.filter(x=>x.ohlcvAvailable&&x.policyEligible);
 const pairs=eligible.filter(x=>x.bestVisualPair);
 const pairWithin25=pairs.filter(x=>x.bestVisualPairMeanErrorBps<=25);
 const pairWithin5=pairs.filter(x=>x.bestVisualPairMeanErrorBps<=5);
 const eventsAllLevelsMatched=eligible.filter(x=>x.perLevelMatches.length>0&&x.perLevelMatches.every((m:any)=>m.matchedWithin25Bps));
 const levelCount=eligible.reduce((n,x)=>n+x.levelCount,0);
 const levelsMatched=eligible.reduce((n,x)=>n+x.perLevelMatches.filter((m:any)=>m.matchedWithin25Bps).length,0);
 const levelsMatched5=eligible.reduce((n,x)=>n+x.perLevelMatches.filter((m:any)=>m.matchedWithin5Bps).length,0);
 const matchedRanks=eligible.flatMap(x=>x.perLevelMatches.filter((m:any)=>m.matchedWithin25Bps).map((m:any)=>m.rankByDistance)).filter((x:any)=>Number.isFinite(x));
 const medianRank=matchedRanks.length?[...matchedRanks].sort((a,b)=>a-b)[Math.floor(matchedRanks.length/2)]:null;
 const pairRankCounts:Record<string,number>={};
 for(const row of pairWithin25){const ranks=row.bestVisualPair.visualMetadata.map((m:any)=>m.rankByDistance).sort((a:number,b:number)=>a-b);const key=ranks.join("+");pairRankCounts[key]=(pairRankCounts[key]??0)+1;}
 const detectorPairs=eligible.filter(x=>x.detectorPair);
 const detectorMatches=detectorPairs.filter(x=>x.detectorPairErrorBps<=25);
 const selectorEligible=eligible.filter(x=>["1m","5m"].includes(x.interval)&&x.expectedSide!=="ambiguous");
 const selectorPairs=selectorEligible.filter(x=>x.ageFilteredSelector?.status==="selected");
 const selectorMatches=selectorPairs.filter(x=>x.ageFilteredSelectorMeanErrorBps!==null&&x.ageFilteredSelectorMeanErrorBps<=25);
 const selectorMatches5=selectorPairs.filter(x=>x.ageFilteredSelectorMeanErrorBps!==null&&x.ageFilteredSelectorMeanErrorBps<=5);
 const selectorByInterval=["1m","5m"].map(interval=>{
  const lane=selectorEligible.filter(x=>x.interval===interval);
  const found=lane.filter(x=>x.ageFilteredSelector?.status==="selected");
  return {interval,eligible:lane.length,pairsFound:found.length,within25Bps:found.filter(x=>x.ageFilteredSelectorMeanErrorBps!==null&&x.ageFilteredSelectorMeanErrorBps<=25).length,within5Bps:found.filter(x=>x.ageFilteredSelectorMeanErrorBps!==null&&x.ageFilteredSelectorMeanErrorBps<=5).length};
 });
 const touched=available.filter(x=>x.nearestTouch60m);
 const atrDistanceByInterval=["1m","5m","15m","1h"].map(interval=>{
  const lane=eligible.filter(x=>x.interval===interval&&x.distanceAtr14!==null&&x.expectedSide!=="ambiguous");
  const values=lane.map(x=>x.distanceAtr14 as number);
  return {interval,sample:values.length,median:quantile(values,0.5),q25:quantile(values,0.25),q75:quantile(values,0.75),within2Atr:values.filter(x=>x<=2).length,within2_5Atr:values.filter(x=>x<=2.5).length,within3Atr:values.filter(x=>x<=3).length};
 });
 const fullHistory=eligible.filter(x=>x.full400BarHistory);
 const fullHistoryPairs=fullHistory.filter(x=>x.bestVisualPair);
 const fullHistoryMatches=fullHistoryPairs.filter(x=>x.bestVisualPairMeanErrorBps<=25);
 const partialHistory=eligible.filter(x=>!x.full400BarHistory);
 const partialHistoryPairs=partialHistory.filter(x=>x.bestVisualPair);
 const partialHistoryMatches=partialHistoryPairs.filter(x=>x.bestVisualPairMeanErrorBps<=25);
 const average=(values:number[])=>values.length?values.reduce((a,b)=>a+b,0)/values.length:null;
 const byInterval=["1m","5m","15m","1h","1d"].map(interval=>{
  const lane=eligible.filter(x=>x.interval===interval);
  const full=lane.filter(x=>x.full400BarHistory);
  const found=full.filter(x=>x.bestVisualPair);
  const matched=found.filter(x=>x.bestVisualPairMeanErrorBps<=25);
  const allLevels=full.filter(x=>x.perLevelMatches.length>0&&x.perLevelMatches.every((m:any)=>m.matchedWithin25Bps));
  return {interval,eligible:lane.length,full400:full.length,pairsFound:found.length,pairsWithin25Bps:matched.length,allLevelsWithin25Bps:allLevels.length};
 });
 const summary={
  capturedAt:new Date().toISOString(),
  source:"Public Digash_Formations Telegram alerts + Binance Vision historical USD-M klines",
  totalAlerts:rows.length,alertsWithFreshHistoricalCandles:available.length,alertsPendingArchiveOrFreshness:rows.length-available.length,
  symbolsExcludedByFoWiPolicy:rows.filter(x=>!x.policyEligible).length,
  detectorEligibleAlerts:eligible.length,
  recoveredChartLevelPairs:pairs.length,recoveredChartLevelPairsWithin25Bps:pairWithin25.length,
  recoveredChartLevelPairsWithin5Bps:pairWithin5.length,
  recoveredChartLevelPairMatchRateWithin25Bps:eligible.length?pairWithin25.length/eligible.length*100:null,
  byInterval,
  alertsWithFull400BarHistory:fullHistory.length,
  full400BarHistoryPairs:fullHistoryPairs.length,
  full400BarHistoryPairsWithin25Bps:fullHistoryMatches.length,
  full400BarHistoryPairMatchRateWithin25Bps:fullHistory.length?fullHistoryMatches.length/fullHistory.length*100:null,
  alertsWithPartial400BarHistory:partialHistory.length,
  partialHistoryPairs:partialHistoryPairs.length,
  partialHistoryPairsWithin25Bps:partialHistoryMatches.length,
  alertsWithEveryPublishedLevelMatchedWithin25Bps:eventsAllLevelsMatched.length,
  publishedLevelsTotal:levelCount,publishedLevelsMatchedWithin25Bps:levelsMatched,
  publishedLevelsMatchedWithin5Bps:levelsMatched5,
  publishedLevelMatchRateWithin25Bps:levelCount?levelsMatched/levelCount*100:null,
  medianDistanceRankOfMatchedPublishedLevels:medianRank,
  atrMethod:"Wilder ATR(14), computed from all completed candles ending before the Telegram post",
  atrDistanceByInterval,
  bestMatchedPairRanksByDistance:pairRankCounts,
  currentFoWiDetectorPairs:detectorPairs.length,currentFoWiDetectorPairsWithin25Bps:detectorMatches.length,
  experimentalSelectorEligible:selectorEligible.length,
  experimentalSelectorPairs:selectorPairs.length,
  experimentalSelectorPairsWithin25Bps:selectorMatches.length,
  experimentalSelectorPairsWithin5Bps:selectorMatches5.length,
  experimentalSelectorMatchRateWithin25Bps:selectorEligible.length?selectorMatches.length/selectorEligible.length*100:null,
  experimentalSelectorByInterval:selectorByInterval,
  nearestPublishedLevelTouchedWithin60m:touched.length,
  nearestLevelTouchRateWithin60m:available.length?touched.length/available.length*100:null,
  meanDistanceFromPreviousCloseBps:average(available.map(x=>x.distanceBps)),
  limitation:"Telegram timestamps are publication times, not proven private detector trigger times. Only completed Binance Vision candles before the post are used for levels; the current intrabar candle is reconstructed flat at the previous close. Pair selection match is a best-match search across all 2-level combinations from multi-level cards. This is chart-logic validation, not proof of server-side formation parity, detector precision/recall or profitability.",
  alerts:rows
 };
 const md=[
 "# Digash free breakout alerts — historical candle audit ("+rows.length+" references)","",
 "- Public references: "+rows.length+"; fresh archived candle series: "+available.length+"; pending/stale: "+(rows.length-available.length)+".",
 "- Symbols blocked by FoWi's current policy: "+summary.symbolsExcludedByFoWiPolicy+".",
 "- Same-side chart-level pairs found: "+pairs.length+"/"+eligible.length+"; within 25 bps: "+pairWithin25.length+"; within 5 bps: "+pairWithin5.length+".",
 "- Every public level individually matched within 25 bps: "+eventsAllLevelsMatched.length+"/"+eligible.length+".",
 "- Individual published levels matched within 25 bps: "+levelsMatched+"/"+levelCount+" ("+f(summary.publishedLevelMatchRateWithin25Bps,1)+"%).",
 "- Current FoWi pre-breakout detector produced "+detectorPairs.length+" pairs; within 25 bps of any published pair: "+detectorMatches.length+".",
 "- Separate 60-minute pivot-age selector (1m/5m only): "+selectorMatches.length+"/"+selectorEligible.length+" within 25 bps; "+selectorMatches5.length+" within 5 bps.",
 "- Selector by timeframe: "+selectorByInterval.map(x=>x.interval+" "+x.within25Bps+"/"+x.eligible).join("; ")+".",
 "- Nearest published level touched within 60m after the Telegram post: "+touched.length+"/"+available.length+".",
 "- Mean prior-close-to-nearest-level distance: "+f(summary.meanDistanceFromPreviousCloseBps,1)+" bps.",
 "- Distance to nearest published level in Wilder ATR(14): "+atrDistanceByInterval.map(x=>x.interval+" median="+f(x.median,2)+" ATR; <=2.5 ATR="+x.within2_5Atr+"/"+x.sample).join("; ")+".","",
 summary.limitation,"",
 "| Post | UTC time | Symbol | TF | Published levels | Prev close | Side | Distance | Nearest touched60m | Best chart pair | Pair error | All levels ≤25bps | FoWi pair |",
 "|---:|---|---|---:|---|---:|---|---:|---|---|---:|---|---|",
 ...rows.map(x=>"| "+x.postId+" | "+x.publishedAt.slice(11,19)+" | "+x.symbol+" | "+x.interval+" | "+x.publishedLevels.join(" / ")+" | "+f(x.previousClose,8)+" | "+x.expectedSide+" | "+f(x.distanceBps,1)+" bps | "+(x.nearestTouch60m===null?"—":x.nearestTouch60m?"yes":"no")+" | "+(x.bestVisualPair?.visualPair.join(" / ")??"none")+" | "+f(x.bestVisualPairMeanErrorBps,1)+" bps | "+(x.perLevelMatches.length&&x.perLevelMatches.every((m:any)=>m.matchedWithin25Bps)?"yes":"no")+" | "+(x.detectorPair?.join(" / ")??"none")+" |"),
 "",
 "## Caveats","",
 "- The "+rows.length+" examples include repeated alerts for the same asset, including repeated level pairs. They are not independent market situations.",
 "- Public alert timestamps are publication timestamps. Telegram may deliver a post after the actual detector trigger.",
 "- For 3-level alerts, any two published levels may match the chart generator's visual level set. The report also checks every published price individually.",
 "- A match to the client-side chart-level generator does not prove that the private server-side formation detector uses exactly the same algorithm or selects the same pair for the same reason.",
 "- The 60-minute selector is experimental and not wired into the live formation detector.",
 "- The selector only reports on 1m/5m, the timeframes supported by this sample. 15m/1h remain unvalidated.",
 "- No current detector thresholds, symbol filters or live behaviour were changed from these results.",""
 ];
 await mkdir(path.dirname(OUTPUT),{recursive:true});
 await writeFile(JSON_OUTPUT,JSON.stringify(summary,null,2)+"\n","utf8");
 await writeFile(OUTPUT+".md",md.join("\n"),"utf8");
 process.stdout.write("DIGASH_ALERT_AUDIT_V2_COMPLETE "+JSON.stringify({
  total:summary.totalAlerts,withCandles:summary.alertsWithFreshHistoricalCandles,
  eligible:summary.detectorEligibleAlerts,visualPairs:summary.recoveredChartLevelPairs,
  within25:summary.recoveredChartLevelPairsWithin25Bps,within5:summary.recoveredChartLevelPairsWithin5Bps,
  levelsMatched:summary.publishedLevelsMatchedWithin25Bps+"/"+summary.publishedLevelsTotal,
  detectorPairs:summary.currentFoWiDetectorPairs,detectorWithin25:summary.currentFoWiDetectorPairsWithin25Bps,
  pending:summary.alertsPendingArchiveOrFreshness,md:OUTPUT+".md",json:JSON_OUTPUT
 },null,2)+"\n");
}
main().catch(error=>{process.stderr.write("AUDIT_V2_FAILED "+(error instanceof Error?error.stack??error.message:String(error))+"\n");process.exitCode=1;});
