export type Interval = "1m" | "3m" | "5m" | "15m" | "30m" | "1h" | "2h" | "4h" | "1d";

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  quoteVolume: number;
  trades: number;
  takerBuyVolume?: number;
  takerBuyQuoteVolume?: number;
  closed: boolean;
}

export type ConnectionState = "connecting" | "live" | "reconnecting" | "offline";

export interface MarketTicker {
  symbol: string;
  price: number;
  changePercent: number;
  quoteVolume: number;
  high: number;
  low: number;
  baseVolume: number;
  trades24h?: number;
  updatedAt: number;
}

export type LevelSide = "support" | "resistance";

export interface StructureLevel {
  id: string;
  price: number;
  side: LevelSide;
  touches: number;
  strength: number;
  lastTouchTime: number;
  distancePercent: number;
  rayStartTime?: number;
  rayStartPrice?: number;
  rayEndTime?: number;
}

export interface StructurePivot {
  time: number;
  price: number;
  side: LevelSide;
  active: boolean;
}

export interface TrendLine {
  id: string;
  /** Confirmed source pivots for research-driven line lifecycle evaluation. */
  anchors?: Array<{ time: number; price: number; confirmedAt: number }>;
  side: "upper" | "lower";
  startTime: number;
  startPrice: number;
  endTime: number;
  endPrice: number;
  touches: number;
}

export interface StructureSnapshot {
  atr: number;
  support: StructureLevel[];
  resistance: StructureLevel[];
  rays?: StructureLevel[];
  trendlines: TrendLine[];
  pivots?: StructurePivot[];
  updatedAt: number;
  lastPrice: number;
}

export interface StructureSettings {
  /** FoWi's ATR cluster engine remains the detector/source-structure profile. */
  lookbackBars: number;
  pivotLeftBars: number;
  pivotRightBars: number;
  toleranceAtr: number;
  minimumTouches: number;
  levelsPerSide: number;
  /** Selects only the chart's visible horizontal-level renderer; it does not change trade detectors. */
  visualLevelMode: "fowi-atr" | "digash";
  digashLevelPeriod: number;
  digashLevelTolerancePercent: number;
  digashLevelMinimumTouches: number;
  digashLevelMinimumAgeHours: number;
  /** Candle history scanned by the Digash-style visual-level generator. */
  digashLevelHistoryBars: number;
  /** Symmetric pivot radius used by the confirmed three-anchor trendline algorithm. */
  trendlinePeriod: number;
  /** Independent candle history used by trendline construction, matching Digash's chart window. */
  trendlineHistoryBars: number;
}

export type FormationKind =
  | "Level breakout"
  | "VWAP DVA"
  | "Structure break"
  | "MSS"
  | "BOS"
  | "Trendline break"
  | "Retest"
  | "Trendline"
  | "Consolidation"
  | "Density reaction"
  | "Level bounce"
  | "Level fakeout"
  | "Volume splash"
  | "Market structure"
  | "Falling knife"
  | "Limit order bounce"
  | "Impulse";

export type FormationStatus = "forming" | "confirmed" | "target_reached" | "invalidated" | "expired";
export type FormationLifecycleStage =
  | "watch" | "candidate" | "triggered" | "progressing" | "completed"
  | "waiting-for-retest" | "watching" | "touched" | "retesting" | "wick-pierce"
  | "approaching" | "swept" | "reclaimed" | "break-candidate"
  | "confirmed" | "resolved" | "invalidated" | "expired" | "failed" | "broken";

export interface FormationEvent {
  id: string;
  kind: FormationKind;
  symbol: string;
  interval: Interval;
  exchange: "Binance USD-M";
  direction: "long" | "short";
  detectedAt: number;
  triggerTime: number;
  levelPrice: number;
  /** Separate horizontal levels associated with a pre-breakout setup. */
  levelPrices?: number[];
  entryPrice: number;
  invalidationPrice?: number;
  targetPrice?: number;
  riskReward?: number;
  isContextOnly?: boolean;
  marketStructureBias?: "bullish" | "bearish" | "range";
  qualityScore?: number;
  qualityGrade?: "A" | "B" | "C" | "D";
  qualityReasons?: string[];
  targetReason?: string;
  status: FormationStatus;
  /** Normalized detector lifecycle; optional for backward-compatible stored events. */
  lifecycleStage?: FormationLifecycleStage;
  /** Human-readable state of a multi-step formation, e.g. WAITING FOR RETEST. */
  lifecycleDetail?: string;
  /** MSS/BOS subtype kept separate from horizontal level breakouts. */
  structureBreakMode?: "mss" | "bos";
  /** Retest zone and close timestamp for a structure-shift watch. */
  retestZoneLow?: number;
  retestZoneHigh?: number;
  breakoutCloseTime?: number;
  trendlineBounceModel?: {
    side: "lower" | "upper";
    anchors: [
      { time: number; price: number; confirmedAt: number },
      { time: number; price: number; confirmedAt: number },
    ];
    anchorSource: "high-low" | "close";
    period: number;
    touchTolerance: number;
  };
  vwapDva?: VwapDvaSnapshot;
  trendlineBreakModel?: {
    side: "lower" | "upper";
    anchors: [
      { time: number; price: number; confirmedAt: number },
      { time: number; price: number; confirmedAt: number },
      { time: number; price: number; confirmedAt: number },
    ];
    anchorSource: "high-low" | "close";
    period: number;
    anchorTolerance: number;
    breakTolerance: number;
    issuedAt: number;
  };
  detectorVersion: string;
  description: string;
  structureSnapshot: StructureSnapshot;
  sourceCandles: Candle[];
  outcomeR?: number;
  resolvedAt?: number;
}

export interface FormationStats {
  kind: FormationKind;
  total: number;
  wins: number;
  losses: number;
  pending: number;
  contextAlerts: number;
  winRate: number | null;
  averageR: number | null;
}
export interface ChartAppearance {
  upColor: string;
  downColor: string;
  wickUpColor: string;
  wickDownColor: string;
  background: string;
  gridColor: string;
  showGrid: boolean;
  showVolume: boolean;
  scaleMode: "normal" | "logarithmic";
  horizontalLevelColor: string;
  trendUpColor: string;
  trendDownColor: string;
}

export type DrawingTool =
  | "cursor"
  | "brush"
  | "line"
  | "horizontal-ray"
  | "trend-ray"
  | "rectangle"
  | "volume-profile"
  | "text"
  | "ruler"
  | "fibonacci"
  | "magnet"
  | "long-position"
  | "short-position"
  | "delete";


export interface LiquidationEvent {
  id: string;
  symbol: string;
  side: "BUY" | "SELL";
  eventTime: number;
  tradeTime: number;
  quantity: number;
  price: number;
  notional: number;
  status: string;
}

export interface MarkPriceUpdate {
  symbol: string;
  markPrice: number;
  indexPrice: number;
  fundingRate: number;
  nextFundingTime: number;
  updatedAt: number;
}

export interface OpenInterestMetric {
  symbol: string;
  openInterest: number;
  openInterestValue: number;
  change5m?: number | null;
  change15m?: number | null;
  change1h: number | null;
  change4h: number | null;
  change24h: number | null;
  timestamp: number;
}

export type VwapDvaState = "compressed" | "rotational" | "imbalance-up" | "imbalance-down";
export type VwapDvaSetup = "value-rejection" | "breakout-retest" | "reacceptance";
export type VwapDvaFlowQuality = "confirmed" | "partial" | "waiting";
export type VwapDvaFlowContext =
  | "new-longs" | "new-shorts" | "shorts-closing" | "longs-closing"
  | "mixed" | "positive-delta" | "negative-delta" | "flat-delta" | "unavailable";

export interface VwapDvaSnapshot {
  sessionStartTime: number;
  state: VwapDvaState;
  setup: VwapDvaSetup;
  vwap: number;
  upper1: number;
  lower1: number;
  upper15: number;
  lower15: number;
  upper2: number;
  lower2: number;
  deltaPercent: number | null;
  previousDeltaPercent: number | null;
  oiChange5m: number | null;
  flowQuality: VwapDvaFlowQuality;
  flowContext: VwapDvaFlowContext;
}

export type DerivativesRange = "24h" | "7d" | "30d";

export interface OpenInterestHistoryPoint {
  time: number;
  openInterest: number;
  openInterestValue: number;
}

export interface FundingHistoryPoint {
  time: number;
  fundingRate: number;
  intervalHours: number;
  normalizedDailyPercent: number;
}

export interface DerivativesHistoryPayload {
  symbol: string;
  range: DerivativesRange;
  openInterestPeriod: string;
  openInterest: OpenInterestHistoryPoint[];
  funding: FundingHistoryPoint[];
  fundingIntervalHours: number;
  updatedAt: number;
  warnings?: string[];
}
