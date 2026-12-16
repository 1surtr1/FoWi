import type { Candle, Interval, MarketTicker, OpenInterestMetric, StructureSnapshot } from "../types";
import { fetchKlines, fetchOpenInterestMetrics } from "./api";
import { marketStream } from "./realtime";
import { calculateStructure } from "./structure";
import { getStructureSettings } from "./structureSettings";
import { addFormationEvent, updateFormationOutcome } from "./formations";
import { detectLevelBreakout, getLevelStructureInterval } from "./formationDetectors";
import { detectVwapDvaFormation } from "./vwapDva";
import { isFormationSymbolAllowed } from "./formationPolicy";

export interface FormationScannerStatus {
  marketConnection: "connecting" | "live" | "reconnecting" | "offline";
  requestedPairs: number;
  loadedPairs: number;
  failedPairs: number;
  symbols: number;
  intervals: number;
}

interface PairScan {
  key: string;
  symbol: string;
  interval: Interval;
  maxHistoryBars: number;
  candles: Candle[];
  levelInterval: Interval;
  levelCandles: Candle[];
  levelLoaded: boolean;
  pendingLevel: Map<number, Candle>;
  lastProcessedClosedTime: number;
  levelStructureClosedTime: number;
  levelStructureSettingsKey: string;
  cachedLevelStructure: StructureSnapshot | null;
  pending: Map<number, Candle>;
  controller: AbortController;
  loaded: boolean;
  failed: boolean;
}

const MAX_SYMBOLS = 50;
const MAX_STREAMS = 450;
const HISTORY_BARS = 600;
const LOAD_CONCURRENCY = 5;

/**
 * Scans only the explicit symbol/timeframe selection made in Formation Browser.
 * It uses Binance USD-M public candles for Level breakout and VWAP DVA.
 * It is not a full-market backend or an execution/trading service.
 */
class FormationScanner {
  private pairs = new Map<string, PairScan>();
  private marketActivity = new Map<string, MarketTicker>();
  private openInterestBySymbol = new Map<string, OpenInterestMetric>();
  private openInterestRefreshTimer: number | null = null;
  private openInterestController: AbortController | null = null;
  private marketUnsubscribe: (() => void) | null = null;
  private klineUnsubscribe: (() => void) | null = null;
  private onStatus: ((status: FormationScannerStatus) => void) | null = null;
  private status: FormationScannerStatus = {
    marketConnection: "offline",
    requestedPairs: 0,
    loadedPairs: 0,
    failedPairs: 0,
    symbols: 0,
    intervals: 0,
  };
  private runId = 0;
  private stopped = true;

  getStatus(): FormationScannerStatus {
    return { ...this.status };
  }

  setMarketTickers(tickers: MarketTicker[]) {
    this.marketActivity = new Map(tickers.map((ticker) => [ticker.symbol.toUpperCase(), ticker]));
  }

  private async refreshOpenInterest(symbols: string[], runId: number) {
    this.openInterestController?.abort();
    const controller = new AbortController();
    this.openInterestController = controller;
    try {
      const metrics = await fetchOpenInterestMetrics(symbols, controller.signal);
      if (this.stopped || runId !== this.runId || controller.signal.aborted) return;
      this.openInterestBySymbol = new Map(metrics.map((metric) => [metric.symbol, metric]));
    } catch {
      // A stale/unavailable OI sample must not stop price-based DVA detection.
    }
  }

  private publish(patch: Partial<FormationScannerStatus>) {
    this.status = { ...this.status, ...patch };
    this.onStatus?.({ ...this.status });
  }

  async start(
    symbolsInput: string[],
    intervalsInput: Interval[],
    onStatus: (status: FormationScannerStatus) => void,
  ) {
    this.stop();
    this.stopped = false;
    const runId = ++this.runId;
    this.onStatus = onStatus;

    const symbols = [...new Set(symbolsInput.map((value) => value.toUpperCase()).filter((value) => /^[A-Z0-9]{2,30}USDT$/.test(value) && isFormationSymbolAllowed(value)))].slice(0, MAX_SYMBOLS);
    const intervals = [...new Set(intervalsInput)];
    const cappedIntervals = intervals.slice(0, Math.max(1, Math.floor(MAX_STREAMS / Math.max(1, symbols.length))));
    const combinations = symbols.flatMap((symbol) => cappedIntervals.map((interval) => ({ symbol, interval })));

    this.publish({
      marketConnection: marketStream.getState() === "live" ? "live" : "connecting",
      requestedPairs: combinations.length,
      loadedPairs: 0,
      failedPairs: 0,
      symbols: symbols.length,
      intervals: cappedIntervals.length,
    });

    if (!combinations.length) {
      this.publish({ marketConnection: "offline" });
      return;
    }

    this.marketUnsubscribe = marketStream.subscribeState((state) => {
      if (this.stopped || runId !== this.runId) return;
      this.publish({ marketConnection: state });
    });

    void this.refreshOpenInterest(symbols, runId);
    this.openInterestRefreshTimer = window.setInterval(() => {
      void this.refreshOpenInterest(symbols, runId);
    }, 4 * 60_000);

    // Create every pair and register its listener first, then subscribe to the
    // whole universe in one WebSocket control message.
    const pairs: PairScan[] = combinations.map(({ symbol, interval }) => {
      const pair: PairScan = {
        key: `${symbol}:${interval}`,
        symbol,
        interval,
        maxHistoryBars: interval === "1m" ? 1500 : HISTORY_BARS,
        candles: [],
        levelInterval: getLevelStructureInterval(interval),
        levelCandles: [],
        levelLoaded: false,
        pendingLevel: new Map(),
        lastProcessedClosedTime: 0,
        levelStructureClosedTime: 0,
        levelStructureSettingsKey: "",
        cachedLevelStructure: null,
        pending: new Map(),
        controller: new AbortController(),
        loaded: false,
        failed: false,
      };
      this.pairs.set(pair.key, pair);
      return pair;
    });
    const levelGroups = new Map<string, PairScan[]>();
    for (const pair of pairs) {
      const key = pair.symbol + ":" + pair.levelInterval;
      const group = levelGroups.get(key) ?? [];
      group.push(pair);
      levelGroups.set(key, group);
    }
    const lowerRequests = pairs.map((pair) => ({
      symbol: pair.symbol,
      interval: pair.interval,
      listener: (candle: Candle) => this.receiveCandle(pair, candle, runId),
    }));
    const higherRequests = [...levelGroups.values()].map((group) => ({
      symbol: group[0].symbol,
      interval: group[0].levelInterval,
      listener: (candle: Candle) => {
        for (const pair of group) this.receiveLevelCandle(pair, candle, runId);
      },
    }));
    // Register the level series first. When breakout and chart intervals match,
    // its candle must be updated before the detector runs on the chart callback.
    this.klineUnsubscribe = marketStream.subscribeKlineBatch([...higherRequests, ...lowerRequests]);

    const queue = [...pairs];
    const worker = async () => {
      while (queue.length && !this.stopped && runId === this.runId) {
        const pair = queue.shift();
        if (!pair) return;
        await this.loadPair(pair, runId);
      }
    };
    await Promise.all(Array.from({ length: Math.min(LOAD_CONCURRENCY, queue.length) }, () => worker()));
  }

  stop() {
    this.stopped = true;
    this.runId += 1;
    this.marketUnsubscribe?.();
    this.marketUnsubscribe = null;
    if (this.openInterestRefreshTimer !== null) {
      window.clearInterval(this.openInterestRefreshTimer);
      this.openInterestRefreshTimer = null;
    }
    this.openInterestController?.abort();
    this.openInterestController = null;
    this.openInterestBySymbol.clear();
    this.klineUnsubscribe?.();
    this.klineUnsubscribe = null;
    for (const pair of this.pairs.values()) pair.controller.abort();
    this.pairs.clear();
    this.onStatus = null;
    this.status = {
      marketConnection: "offline",
      requestedPairs: 0,
      loadedPairs: 0,
      failedPairs: 0,
      symbols: 0,
      intervals: 0,
    };
  }

  private receiveCandle(pair: PairScan, candle: Candle, runId: number) {
    if (this.stopped || pair.failed || runId !== this.runId) return;
    if (!pair.loaded) {
      pair.pending.set(candle.time, candle);
      if (pair.pending.size > 20) {
        const oldest = pair.pending.keys().next().value;
        if (oldest !== undefined) pair.pending.delete(oldest);
      }
      return;
    }
    this.acceptCandle(pair, candle);
  }

  private async loadPair(pair: PairScan, runId: number) {
    try {
      const historyPromise = fetchKlines(pair.symbol, pair.interval, pair.maxHistoryBars, pair.controller.signal);
      const levelHistoryPromise = pair.levelInterval === pair.interval
        ? historyPromise
        : fetchKlines(pair.symbol, pair.levelInterval, HISTORY_BARS, pair.controller.signal)
          .catch(() => [] as Candle[]);
      const [history, levelHistory] = await Promise.all([historyPromise, levelHistoryPromise]);
      if (this.stopped || runId !== this.runId) return;
      pair.candles = history.slice(-pair.maxHistoryBars);
      // Keep the breakout reference series separate from the chart series.
      // The first-pass detector currently uses the chart timeframe to avoid an
      // artificial higher-timeframe candle-close delay.
      pair.levelCandles = levelHistory.slice(-HISTORY_BARS);
      pair.levelLoaded = true;
      pair.lastProcessedClosedTime = pair.candles.filter((item) => item.closed).at(-1)?.time ?? 0;
      pair.loaded = true;
      const pendingLevel = [...pair.pendingLevel.values()].sort((a, b) => a.time - b.time);
      pair.pendingLevel.clear();
      for (const candle of pendingLevel) this.acceptLevelCandle(pair, candle);
      const pending = [...pair.pending.values()].sort((a, b) => a.time - b.time);
      pair.pending.clear();
      for (const candle of pending) this.acceptCandle(pair, candle);
      this.publish({ loadedPairs: this.status.loadedPairs + 1 });
    } catch (error) {
      if (pair.controller.signal.aborted || this.stopped || runId !== this.runId) return;
      pair.failed = true;
      pair.pending.clear();
      this.publish({ failedPairs: this.status.failedPairs + 1 });
    }
  }

  private receiveLevelCandle(pair: PairScan, candle: Candle, runId: number) {
    if (this.stopped || pair.failed || runId !== this.runId) return;
    if (!pair.levelLoaded) {
      pair.pendingLevel.set(candle.time, candle);
      if (pair.pendingLevel.size > 20) {
        const oldest = pair.pendingLevel.keys().next().value;
        if (oldest !== undefined) pair.pendingLevel.delete(oldest);
      }
      return;
    }
    this.acceptLevelCandle(pair, candle);
  }

  private acceptLevelCandle(pair: PairScan, candle: Candle) {
    const previous = pair.levelCandles.at(-1);
    if (previous && candle.time < previous.time) return;
    if (previous?.time === candle.time) pair.levelCandles[pair.levelCandles.length - 1] = candle;
    else pair.levelCandles.push(candle);
    if (pair.levelCandles.length > HISTORY_BARS + 20) {
      pair.levelCandles.splice(0, pair.levelCandles.length - HISTORY_BARS);
    }
  }

  private acceptCandle(pair: PairScan, candle: Candle) {
    const previous = pair.candles.at(-1);
    if (previous && candle.time < previous.time) return;
    if (previous?.time === candle.time) pair.candles[pair.candles.length - 1] = candle;
    else pair.candles.push(candle);
    if (pair.candles.length > pair.maxHistoryBars + 20) pair.candles.splice(0, pair.candles.length - pair.maxHistoryBars);

    if (pair.candles.length < 30) return;
    const settings = getStructureSettings();
    const closedLevelHistory = pair.levelCandles.filter((item) => item.closed);
    const latestClosedTime = closedLevelHistory.at(-1)?.time ?? 0;
    const settingsKey = JSON.stringify(settings);
    if (
      !pair.cachedLevelStructure ||
      latestClosedTime !== pair.levelStructureClosedTime ||
      settingsKey !== pair.levelStructureSettingsKey
    ) {
      pair.cachedLevelStructure = calculateStructure(closedLevelHistory.slice(-HISTORY_BARS), {
        ...settings,
        lookbackBars: Math.max(settings.lookbackBars, Math.min(HISTORY_BARS, closedLevelHistory.length)),
      });
      pair.levelStructureClosedTime = latestClosedTime;
      pair.levelStructureSettingsKey = settingsKey;
    }
    const setupStructure = pair.cachedLevelStructure;
    const context = {
      activity: this.marketActivity.get(pair.symbol),
      trendlinePeriod: settings.trendlinePeriod,
      trendlineHistoryBars: settings.trendlineHistoryBars,
      trendlineAnchorSource: "high-low" as const,
      pivotRightBars: settings.pivotRightBars,
    };
    const setup = detectLevelBreakout(
      pair.candles,
      setupStructure,
      pair.symbol,
      pair.interval,
      context,
      pair.levelCandles,
    );
    if (setup) addFormationEvent(setup);

    // Level Breakout and VWAP DVA are the only active formation detectors.
    // Other detector implementations remain available for research.
    if (!candle.closed || candle.time <= pair.lastProcessedClosedTime) return;
    pair.lastProcessedClosedTime = candle.time;
    updateFormationOutcome(pair.symbol, pair.interval, candle);
    if (setupStructure) {
      const vwapSetup = detectVwapDvaFormation(
        pair.candles,
        setupStructure,
        pair.symbol,
        pair.interval,
        this.openInterestBySymbol.get(pair.symbol) ?? null,
      );
      if (vwapSetup) addFormationEvent(vwapSetup);
    }
  }
}

export const formationScanner = new FormationScanner();
