import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import type { Candle, StructureSnapshot } from "../src/types";
import { calculateVwapDvaSeries, detectVwapDvaFormation } from "../src/lib/vwapDva";

const ROOT = path.resolve("data/historical/vwap-dva-independent-dec-2026");
const OUTPUT = path.resolve("data/historical/vwap-dva-independent-dec-2026/events.json");
const SYMBOLS = ["DOGEUSDT", "XRPUSDT", "ADAUSDT", "LINKUSDT", "AVAXUSDT", "LTCUSDT", "DOTUSDT", "SEIUSDT"];
const DATES = Array.from({ length: 15 }, (_, i) => `2026-12-${String(i + 1).padStart(2, "0")}`);
const FIVE_MINUTES = 300;
const MAX_HOLD_BARS = 180;
const ROUND_TRIP_COST = 0.0014;

type Bar = Candle & { globalIndex: number };
type Agg = { bucket:number; count:number; open:number; high:number; low:number; close:number; volume:number; quoteVolume:number; trades:number; takerBuyVolume:number; takerBuyQuoteVolume:number };
type StudyEvent = {
  symbol:string; session:string; triggerTime:number; barCloseTime:number; entryTime:number;
  direction:"long"|"short"; entry:number; stop:number; target:number; risk:number; reward:number;
  rewardRisk:number; riskPercent:number; costR:number; triggerOpen:number; triggerHigh:number;
  triggerLow:number; triggerClose:number; triggerQuoteVolume:number; triggerTradeCount:number;
  triggerDeltaKline:number|null; previousDeltaKline:number|null; vwap:number; stdev:number;
  upper1:number; lower1:number; bandWidthPercent:number; priorAcceptedBars:number;
  priorAcceptedMinutes:number; priorAcceptedBarTimes:number[]; priorMaxExcursionAtr:number;
  reentrySigma:number; atr5m:number; atrPercent:number; utcHour:number;
  outcome?:"target"|"stop"|"unresolved"; exitTime?:number; holdBars?:number; grossR?:number; netR?:number;
};

function aggregate1m(symbol:string, day:string):Candle[] {
  const archive=path.join(ROOT,"klines",symbol,`${symbol}-1m-${day}.zip`);
  const csv=execFileSync("unzip",["-p",archive],{encoding:"utf8",maxBuffer:32*1024*1024});
  const lines=csv.split(/\r?\n/);const output:Candle[]=[];let a:Agg|null=null;
  for(let i=1;i<lines.length;i++){
    const line=lines[i];if(!line)continue;const c=line.split(",");if(c.length<11)continue;
    const v=c.slice(0,11).map(Number);if(!v.every(Number.isFinite))continue;
    const [openMs,open,high,low,close,volume,_closeMs,quoteVolume,trades,takerBuyVolume,takerBuyQuoteVolume]=v;
    const time=Math.floor(openMs/1000);const bucket=Math.floor(time/FIVE_MINUTES)*FIVE_MINUTES;
    if(!a||a.bucket!==bucket){if(a&&a.count===5)output.push({time:a.bucket,open:a.open,high:a.high,low:a.low,close:a.close,volume:a.volume,quoteVolume:a.quoteVolume,trades:a.trades,takerBuyVolume:a.takerBuyVolume,takerBuyQuoteVolume:a.takerBuyQuoteVolume,closed:true});
      a={bucket,count:1,open,high,low,close,volume,quoteVolume,trades,takerBuyVolume,takerBuyQuoteVolume};
    }else{a.count++;a.high=Math.max(a.high,high);a.low=Math.min(a.low,low);a.close=close;a.volume+=volume;a.quoteVolume+=quoteVolume;a.trades+=trades;a.takerBuyVolume+=takerBuyVolume;a.takerBuyQuoteVolume+=takerBuyQuoteVolume;}
  }
  if(a&&a.count===5)output.push({time:a.bucket,open:a.open,high:a.high,low:a.low,close:a.close,volume:a.volume,quoteVolume:a.quoteVolume,trades:a.trades,takerBuyVolume:a.takerBuyVolume,takerBuyQuoteVolume:a.takerBuyQuoteVolume,closed:true});
  return output.sort((x,y)=>x.time-y.time);
}
function atr(candles:Candle[],index:number,period=14){
  const start=Math.max(1,index-period+1);let sum=0,n=0;
  for(let i=start;i<=index;i++){const c=candles[i],p=candles[i-1].close;sum+=Math.max(c.high-c.low,Math.abs(c.high-p),Math.abs(c.low-p));n++;}
  return n?sum/n:Math.max(candles[index].high-candles[index].low,1e-8);
}
function structure(candles:Candle[],index:number):StructureSnapshot{return{atr:atr(candles,index),support:[],resistance:[],trendlines:[],updatedAt:candles[index].time,lastPrice:candles[index].close};}

function main(){
  const events:StudyEvent[]=[];const diagnostics:Record<string,Record<string,number>>={};
  for(const symbol of SYMBOLS){
    diagnostics[symbol]={days:0,bars:0,expectedBars:15*288,events:0,targets:0,stops:0,unresolved:0,missingMinuteBars:0};
    for(const day of DATES){
      const raw=aggregate1m(symbol,day);const rows:Bar[]=raw.map((c,i)=>({...c,globalIndex:i}));
      diagnostics[symbol].days++;diagnostics[symbol].bars+=rows.length;
      if(rows.length!==288)diagnostics[symbol].missingMinuteBars+=Math.max(0,288-rows.length);
      if(rows.length<20)continue;
      let active:{event:StudyEvent;entryIndex:number;risk:number;reward:number;stop:number;target:number;costR:number}|null=null;
      for(let index=14;index<rows.length;index++){
        const candle=rows[index];let closedThisBar=false;
        if(active){
          const long=active.event.direction==="long";const stopHit=long?candle.low<=active.stop:candle.high>=active.stop;
          const targetHit=long?candle.high>=active.target:candle.low<=active.target;const holdBars=index-active.entryIndex+1;
          if(stopHit||targetHit||holdBars>=MAX_HOLD_BARS){
            const outcome=stopHit?"stop":targetHit?"target":"unresolved";active.event.outcome=outcome;
            active.event.exitTime=candle.time;active.event.holdBars=holdBars;
            active.event.grossR=outcome==="target"?active.reward/active.risk:outcome==="stop"?-1:0;
            active.event.netR=active.event.grossR-active.costR;
            diagnostics[symbol][outcome==="target"?"targets":outcome==="stop"?"stops":"unresolved"]++;
            active=null;closedThisBar=true;
          }
        }
        if(active||closedThisBar||index>=rows.length-1)continue;
        const event=detectVwapDvaFormation(rows.slice(0,index+1),structure(rows,index),symbol,"5m",null);
        if(!event?.vwapDva||event.vwapDva.setup!=="reacceptance")continue;
        const entryBar=rows[index+1];const entry=entryBar.open;const stop=event.invalidationPrice!;const target=event.targetPrice!;const long=event.direction==="long";
        if(!Number.isFinite(entry)||(long?(stop>=entry||target<=entry):(stop<=entry||target>=entry)))continue;
        const risk=Math.abs(entry-stop),reward=Math.abs(target-entry);if(!(risk>0&&reward>0))continue;
        const sessionCandles=rows.slice(0,index+1);const points=calculateVwapDvaSeries(sessionCandles);
        const latest=points.at(-1)!;let accepted=0,maxExcursionAtr=0;
        for(let j=index-1;j>=0;j--){const p=points[j];const beyond=long?rows[j].close<p.lower1:rows[j].close>p.upper1;if(!beyond)break;
          accepted++;const atrNow=atr(sessionCandles,j);const excursion=long?(p.lower1-rows[j].close)/Math.max(atrNow,1e-12):(rows[j].close-p.upper1)/Math.max(atrNow,1e-12);maxExcursionAtr=Math.max(maxExcursionAtr,excursion);}
        const acceptedBarTimes=rows.slice(Math.max(0,index-Math.min(accepted,3)),index).map(x=>x.time);
        const body=Math.abs(candle.close-candle.open),range=Math.max(candle.high-candle.low,1e-12),currentAtr=atr(rows,index);
        const e:StudyEvent={
          symbol,session:day,triggerTime:candle.time,barCloseTime:candle.time+FIVE_MINUTES,entryTime:entryBar.time,direction:event.direction,
          entry,stop,target,risk,reward,rewardRisk:reward/risk,riskPercent:risk/entry*100,costR:ROUND_TRIP_COST*entry/risk,
          triggerOpen:candle.open,triggerHigh:candle.high,triggerLow:candle.low,triggerClose:candle.close,triggerQuoteVolume:candle.quoteVolume??0,triggerTradeCount:candle.trades??0,
          triggerDeltaKline:event.vwapDva.deltaPercent,previousDeltaKline:event.vwapDva.previousDeltaPercent,
          vwap:latest.vwap,stdev:latest.stdev,upper1:latest.upper1,lower1:latest.lower1,bandWidthPercent:latest.bandWidthPercent,
          priorAcceptedBars:accepted,priorAcceptedMinutes:accepted>0?Math.max(0,(rows[index-1].time-rows[index-accepted].time)/60):0,
          priorAcceptedBarTimes:acceptedBarTimes,priorMaxExcursionAtr:maxExcursionAtr,
          reentrySigma:Math.abs((candle.close-latest.vwap)/Math.max(latest.stdev,1e-12)),atr5m:currentAtr,atrPercent:currentAtr/candle.close*100,
          utcHour:new Date(candle.time*1000).getUTCHours(),
        };
        events.push(e);diagnostics[symbol].events++;
        active={event:e,entryIndex:index+1,risk,reward,stop,target,costR:e.costR};
      }
      if(active){const bar=rows.at(-1)!;active.event.outcome="unresolved";active.event.exitTime=bar.time;
        active.event.holdBars=rows.length-active.entryIndex;active.event.grossR=0;active.event.netR=-active.costR;diagnostics[symbol].unresolved++;}
    }
    console.log("INDEPENDENT_WINDOW_SYMBOL",symbol,JSON.stringify(diagnostics[symbol]));
  }
  const result={source:"Binance Vision USD-M 1m klines aggregated to 5m; production detectVwapDvaFormation without code or parameter changes",window:{start:"2026-12-01",end:"2026-12-15",timezone:"UTC",status:"fully closed independent calendar window"},symbols:SYMBOLS,interval:"5m",parameters:{anchorHourUtc:0,minimumSessionAgeMinutes:60,minimumSessionBars:4,minimumBandWidthPercent:0.05,acceptanceBars:2,acceptanceMinutes:10},execution:{entry:"next 5m open",stop:"detector invalidation",target:"session VWAP",onePositionPerSymbolUtcDay:true,maxHoldBars:MAX_HOLD_BARS,roundTripCost:ROUND_TRIP_COST,stopWinsSameBar:true},diagnostics,events};
  fs.mkdirSync(path.dirname(OUTPUT),{recursive:true});fs.writeFileSync(OUTPUT,JSON.stringify(result,null,2)+"\n");
  console.log("INDEPENDENT_DEC2026_EVENTS_DONE",JSON.stringify({events:events.length,diagnostics,output:OUTPUT}));
}
main();
