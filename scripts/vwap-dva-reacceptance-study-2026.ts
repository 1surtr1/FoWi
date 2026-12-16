import fs from "node:fs";
import path from "node:path";
import type { Candle, StructureSnapshot } from "../src/types";
import { calculateVwapDvaSeries, detectVwapDvaFormation } from "../src/lib/vwapDva";

const ROOT = path.resolve("data/historical/formation-breakout-1m-2026");
const OUTPUT = path.resolve("data/historical/vwap-dva-reacceptance-events-2026.json");
const SYMBOLS = ["1000PEPEUSDT", "ARBUSDT", "HYPEUSDT", "INJUSDT", "STRKUSDT", "ZECUSDT"];
const FIVE_MINUTES = 300;
const MAX_HOLD_BARS = 180;
const ROUND_TRIP_COST = 0.0014;

type Bar = Candle & { globalIndex: number };
type StudyEvent = {
  symbol: string; split: "train" | "holdout"; session: string;
  triggerTime: number; barCloseTime: number; entryTime: number; direction: "long" | "short";
  entry: number; stop: number; target: number; risk: number; reward: number; rewardRisk: number;
  riskPercent: number; costR: number;
  triggerOpen: number; triggerHigh: number; triggerLow: number; triggerClose: number;
  triggerQuoteVolume: number; triggerTradeCount: number; triggerDeltaKline: number | null;
  previousDeltaKline: number | null; delta15mKline: number | null; delta30mKline: number | null;
  vwap: number; stdev: number; upper1: number; lower1: number; bandWidthPercent: number;
  reentrySigma: number; priorAcceptedBars: number; priorAcceptedMinutes: number; priorMaxExcursionAtr: number;
  priorLastCloseSigma: number;
  atr5m: number; atrPercent: number; vwapSlope60mPercent: number | null;
  return1hPercent: number | null; efficiency1h: number | null; rv1hPercent: number | null;
  return4hPercent: number | null; efficiency4h: number | null; rv4hPercent: number | null;
  return24hPercent: number | null; efficiency24h: number | null;
  volumeVs12hAverage: number | null; utcHour: number;
  bodyToRange: number; upperWickToRange: number; lowerWickToRange: number; closeLocation: number;
  outcome?: "target" | "stop" | "unresolved"; exitTime?: number; holdBars?: number;
  grossR?: number; netR?: number;
};

type Agg = { bucket:number; count:number; open:number; high:number; low:number; close:number; volume:number; quoteVolume:number; trades:number; takerBuyVolume:number; takerBuyQuoteVolume:number };

function aggregate1m(symbol: string): Candle[] {
  const directory = path.join(ROOT, symbol, "1m");
  if (!fs.existsSync(directory)) throw new Error("Missing historical folder " + directory);
  const files = fs.readdirSync(directory).filter(name => name.endsWith(".csv")).sort();
  const output: Candle[] = [];
  let a: Agg | null = null;
  for (const file of files) {
    const lines = fs.readFileSync(path.join(directory, file), "utf8").split(/\r?\n/);
    for (let i=1;i<lines.length;i++) {
      const line=lines[i]; if(!line) continue;
      const c=line.split(","); if(c.length<11) continue;
      const values=c.slice(0,11).map(Number);
      if(!values.every(Number.isFinite)) continue;
      const [openMs,open,high,low,close,volume,_closeMs,quoteVolume,trades,takerBuyVolume,takerBuyQuoteVolume]=values;
      const time=Math.floor(openMs/1000); const bucket=Math.floor(time/FIVE_MINUTES)*FIVE_MINUTES;
      if(!a || a.bucket!==bucket){ if(a && a.count===5) output.push({time:a.bucket,open:a.open,high:a.high,low:a.low,close:a.close,volume:a.volume,quoteVolume:a.quoteVolume,trades:a.trades,takerBuyVolume:a.takerBuyVolume,takerBuyQuoteVolume:a.takerBuyQuoteVolume,closed:true});
        a={bucket,count:1,open,high,low,close,volume,quoteVolume,trades,takerBuyVolume,takerBuyQuoteVolume};
      } else { a.count++; a.high=Math.max(a.high,high); a.low=Math.min(a.low,low); a.close=close; a.volume+=volume; a.quoteVolume+=quoteVolume; a.trades+=trades; a.takerBuyVolume+=takerBuyVolume; a.takerBuyQuoteVolume+=takerBuyQuoteVolume; }
    }
  }
  if(a && a.count===5) output.push({time:a.bucket,open:a.open,high:a.high,low:a.low,close:a.close,volume:a.volume,quoteVolume:a.quoteVolume,trades:a.trades,takerBuyVolume:a.takerBuyVolume,takerBuyQuoteVolume:a.takerBuyQuoteVolume,closed:true});
  return output.sort((x,y)=>x.time-y.time);
}
function atr(candles:Candle[], index:number, period=14){
  const start=Math.max(1,index-period+1); let sum=0,n=0;
  for(let i=start;i<=index;i++){const c=candles[i],p=candles[i-1].close; sum+=Math.max(c.high-c.low,Math.abs(c.high-p),Math.abs(c.low-p));n++;}
  return n?sum/n:Math.max(candles[index].high-candles[index].low,1e-8);
}
function structure(candles:Candle[],index:number):StructureSnapshot { return {atr:atr(candles,index),support:[],resistance:[],trendlines:[],updatedAt:candles[index].time,lastPrice:candles[index].close}; }
function getSplit(time:number):"train"|"holdout"|null {const m=new Date(time*1000).toISOString().slice(0,7);return m>="2026-01"&&m<="2026-08"?"train":m>="2026-09"&&m<="2026-11"?"holdout":null;}
function delta(bars:Candle[]):number|null {const q=bars.reduce((s,b)=>s+(b.quoteVolume??0),0),buy=bars.reduce((s,b)=>s+(b.takerBuyQuoteVolume??0),0);return q>0?((2*buy-q)/q)*100:null;}
function efficiency(bars:Candle[], start:number, end:number):number|null {if(end-start<2)return null;let path=0;for(let i=start+1;i<=end;i++)path+=Math.abs(Math.log(bars[i].close/bars[i-1].close));const net=Math.abs(Math.log(bars[end].close/bars[start].close));return path>0?net/path:null;}
function rvPercent(bars:Candle[], start:number,end:number):number|null {if(end-start<2)return null;let v=0;for(let i=start+1;i<=end;i++){const r=Math.log(bars[i].close/bars[i-1].close);v+=r*r;}return Math.sqrt(v)*100;}
function main(){
  const events:StudyEvent[]=[]; const diagnostics:Record<string,any>={};
  for(const symbol of SYMBOLS){
    const raw=aggregate1m(symbol); const all:Bar[]=raw.map((c,i)=>({...c,globalIndex:i}));
    console.log("Loaded",symbol,all.length,"bars");
    const sessions=new Map<string,Bar[]>();
    for(const c of all){const date=new Date(c.time*1000).toISOString().slice(0,10);const arr=sessions.get(date)??[];arr.push(c);sessions.set(date,arr);}
    let symbolEvents=0, symbolTargets=0, symbolStops=0, symbolUnresolved=0;
    for(const [session,rows] of sessions){
      if(rows.length<20)continue; const split=getSplit(rows[0].time);if(!split)continue;
      let active:{event:StudyEvent;entryIndex:number;risk:number;reward:number;stop:number;target:number;costR:number}|null=null;
      for(let index=14;index<rows.length;index++){
        const candle=rows[index]; let closedThisBar=false;
        if(active){
          const long=active.event.direction==="long";
          const stopHit=long?candle.low<=active.stop:candle.high>=active.stop;
          const targetHit=long?candle.high>=active.target:candle.low<=active.target;
          const holdBars=index-active.entryIndex+1;
          if(stopHit||targetHit||holdBars>=MAX_HOLD_BARS){
            const outcome=stopHit?"stop":targetHit?"target":"unresolved";
            active.event.outcome=outcome;active.event.exitTime=candle.time;active.event.holdBars=holdBars;
            active.event.grossR=outcome==="target"?active.reward/active.risk:outcome==="stop"?-1:0;
            active.event.netR=active.event.grossR-active.costR;
            if(outcome==="target")symbolTargets++;else if(outcome==="stop")symbolStops++;else symbolUnresolved++;
            active=null;closedThisBar=true;
          }
        }
        if(active||closedThisBar||index>=rows.length-1)continue;
        const event=detectVwapDvaFormation(rows.slice(0,index+1),structure(rows,index),symbol,"5m",null);
        if(!event?.vwapDva||event.vwapDva.setup!=="reacceptance")continue;
        const entryBar=rows[index+1];const entry=entryBar.open;const stop=event.invalidationPrice!;const target=event.targetPrice!;const long=event.direction==="long";
        if(!Number.isFinite(entry)|| (long?(stop>=entry||target<=entry):(stop<=entry||target>=entry)))continue;
        const risk=Math.abs(entry-stop),reward=Math.abs(target-entry);if(!(risk>0&&reward>0))continue;
        const sessionCandles=rows.slice(0,index+1);const points=calculateVwapDvaSeries(sessionCandles);
        const latest=points.at(-1)!;const prior=points.at(-2)!;const prev=rows[index-1];
        let accepted=0,maxExcursionAtr=0;
        for(let j=index-1;j>=0;j--){const p=points[j];const beyond=long?rows[j].close<p.lower1:rows[j].close>p.upper1;if(!beyond)break;accepted++;const acceptedAtr=atr(sessionCandles,j);const excursionAtr=long?(p.lower1-sessionCandles[j].close)/Math.max(acceptedAtr,1e-12):(sessionCandles[j].close-p.upper1)/Math.max(acceptedAtr,1e-12);maxExcursionAtr=Math.max(maxExcursionAtr,excursionAtr);}
        const gi=candle.globalIndex;const currentAtr=atr(all,gi);const body=Math.abs(candle.close-candle.open);const range=Math.max(candle.high-candle.low,1e-12);
        const h1Start=Math.max(0,gi-12),h4Start=Math.max(0,gi-48),d1Start=Math.max(0,gi-288);
        const h1Bars=gi-h1Start>=12?all.slice(h1Start,gi+1):[];const h4Bars=gi-h4Start>=48?all.slice(h4Start,gi+1):[];const d1Bars=gi-d1Start>=288?all.slice(d1Start,gi+1):[];
        const lookbackVolume=all.slice(Math.max(0,gi-144),gi).reduce((s,b)=>s+(b.quoteVolume??0),0)/Math.max(1,Math.min(144,gi));
        const vwapSlope=points.length>=13?(latest.vwap/points[points.length-13].vwap-1)*100:null;
        const e:StudyEvent={
          symbol,split,session,triggerTime:candle.time,barCloseTime:candle.time+FIVE_MINUTES,entryTime:entryBar.time,direction:event.direction,
          entry,stop,target,risk,reward,rewardRisk:reward/risk,riskPercent:risk/entry*100,costR:ROUND_TRIP_COST*entry/risk,
          triggerOpen:candle.open,triggerHigh:candle.high,triggerLow:candle.low,triggerClose:candle.close,triggerQuoteVolume:candle.quoteVolume??0,triggerTradeCount:candle.trades??0,
          triggerDeltaKline:event.vwapDva.deltaPercent,previousDeltaKline:event.vwapDva.previousDeltaPercent,delta15mKline:delta(rows.slice(Math.max(0,index-2),index+1)),delta30mKline:delta(rows.slice(Math.max(0,index-5),index+1)),
          vwap:latest.vwap,stdev:latest.stdev,upper1:latest.upper1,lower1:latest.lower1,bandWidthPercent:latest.bandWidthPercent,
          reentrySigma:Math.abs((candle.close-latest.vwap)/Math.max(latest.stdev,1e-12)),priorAcceptedBars:accepted,priorAcceptedMinutes:Math.max(0,(rows[index-1].time-rows[Math.max(0,index-accepted)].time)/60),priorMaxExcursionAtr:maxExcursionAtr,
          priorLastCloseSigma:long?(prior.vwap-prev.close)/Math.max(prior.stdev,1e-12):(prev.close-prior.vwap)/Math.max(prior.stdev,1e-12),
          atr5m:currentAtr,atrPercent:currentAtr/candle.close*100,vwapSlope60mPercent:vwapSlope,
          return1hPercent:h1Bars.length? (candle.close/h1Bars[0].close-1)*100:null,efficiency1h:h1Bars.length?efficiency(h1Bars,0,h1Bars.length-1):null,rv1hPercent:h1Bars.length?rvPercent(h1Bars,0,h1Bars.length-1):null,
          return4hPercent:h4Bars.length?(candle.close/h4Bars[0].close-1)*100:null,efficiency4h:h4Bars.length?efficiency(h4Bars,0,h4Bars.length-1):null,rv4hPercent:h4Bars.length?rvPercent(h4Bars,0,h4Bars.length-1):null,
          return24hPercent:d1Bars.length?(candle.close/d1Bars[0].close-1)*100:null,efficiency24h:d1Bars.length?efficiency(d1Bars,0,d1Bars.length-1):null,
          volumeVs12hAverage:lookbackVolume>0?(candle.quoteVolume??0)/lookbackVolume:null,utcHour:new Date(candle.time*1000).getUTCHours(),
          bodyToRange:body/range,upperWickToRange:(candle.high-Math.max(candle.open,candle.close))/range,lowerWickToRange:(Math.min(candle.open,candle.close)-candle.low)/range,closeLocation:(candle.close-candle.low)/range,
        };
        events.push(e);symbolEvents++;
        active={event:e,entryIndex:index+1,risk,reward,stop,target,costR:e.costR};
      }
      if(active){const bar=rows.at(-1)!;active.event.outcome="unresolved";active.event.exitTime=bar.time;active.event.holdBars=rows.length-active.entryIndex;active.event.grossR=0;active.event.netR=-active.costR;symbolUnresolved++;}
    }
    diagnostics[symbol]={bars:all.length,events:symbolEvents,targets:symbolTargets,stops:symbolStops,unresolved:symbolUnresolved};
    console.log(symbol,JSON.stringify(diagnostics[symbol]));
  }
  const counts={train:events.filter(e=>e.split==="train").length,holdout:events.filter(e=>e.split==="holdout").length};
  fs.mkdirSync(path.dirname(OUTPUT),{recursive:true});fs.writeFileSync(OUTPUT,JSON.stringify({source:"same detector and one-position-per-UTC-session rules as the original VWAP DVA replay; event features use only data available at the signal close",symbols:SYMBOLS,interval:"5m",parameters:{anchorHourUtc:0,minimumSessionAgeMinutes:60,minimumSessionBars:4,minimumBandWidthPercent:0.05,acceptanceBars:2,acceptanceMinutes:10},execution:{entry:"next 5m open",stop:"detector invalidation",target:"session VWAP",maxHoldBars:MAX_HOLD_BARS,roundTripCost:ROUND_TRIP_COST,stopWinsSameBar:true},counts,diagnostics,events},null,2)+"\n");
  console.log("REACCEPTANCE_EVENTS_EXTRACTED",JSON.stringify({counts,diagnostics,output:OUTPUT}));
}
main();
