import type { Candle, ConnectionState, Interval, LiquidationEvent, MarkPriceUpdate, MarketTicker } from "../types";

type CandleListener = (candle: Candle) => void;
type TickerListener = (tickers: MarketTicker[]) => void;
type StateListener = (state: ConnectionState) => void;
type LiquidationListener = (event: LiquidationEvent) => void;
type MarkPriceListener = (updates: MarkPriceUpdate[]) => void;

interface CombinedMessage {
  stream?: string;
  data?: unknown;
}

interface RawKlineMessage {
  e: string;
  E: number;
  s: string;
  k: {
    t: number;
    T: number;
    s: string;
    i: string;
    o: string;
    c: string;
    h: string;
    l: string;
    v: string;
    q: string;
    V?: string;
    Q?: string;
    n: number;
    x: boolean;
  };
}

interface RawTickerMessage {
  e: string;
  E: number;
  s: string;
  c: string;
  P: string;
  q: string;
  h: string;
  l: string;
  v: string;
  n?: number;
}

interface RawMarkPriceMessage {
  e: "markPriceUpdate";
  E: number;
  s: string;
  p: string;
  i: string;
  r: string;
  T: number;
  st?: number;
}

interface RawLiquidationMessage {
  e: "forceOrder";
  E: number;
  st?: number;
  o: {
    s: string;
    S: "BUY" | "SELL";
    q: string;
    p: string;
    ap: string;
    l: string;
    z: string;
    T: number;
    X: string;
  };
}

const LIQUIDATION_STREAM = "!forceOrder@arr";
const MARK_PRICE_STREAM = "!markPrice@arr@1s";

const BASE_URL = "wss://fstream.binance.com/market/stream";
const streamName = (symbol: string, interval: Interval) =>
  `${symbol.toLowerCase()}@kline_${interval}`;

class BinanceMarketStream {
  private socket: WebSocket | null = null;
  private desiredStreams = new Set<string>();
  private activeStreams = new Set<string>();
  private candleListeners = new Map<string, Set<CandleListener>>();
  private tickerListeners = new Set<TickerListener>();
  private liquidationListeners = new Set<LiquidationListener>();
  private markPriceListeners = new Set<MarkPriceListener>();
  private stateListeners = new Set<StateListener>();
  private state: ConnectionState = "offline";
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;
  private stopped = false;

  getState(): ConnectionState {
    return this.state;
  }

  subscribeKline(symbol: string, interval: Interval, listener: CandleListener): () => void {
    return this.subscribeKlineBatch([{ symbol, interval, listener }]);
  }

  /**
   * Register multiple candle streams before sending a single SUBSCRIBE message.
   * This is important for Formation Browser scans: selecting many symbols and
   * timeframes must not generate hundreds of control frames in quick succession.
   */
  subscribeKlineBatch(
    requests: Array<{ symbol: string; interval: Interval; listener: CandleListener }>,
  ): () => void {
    const registrations = requests.map(({ symbol, interval, listener }) => {
      const key = streamName(symbol, interval);
      const listeners = this.candleListeners.get(key) ?? new Set<CandleListener>();
      listeners.add(listener);
      this.candleListeners.set(key, listeners);
      this.desiredStreams.add(key);
      return { key, listener };
    });
    let active = true;

    if (registrations.length) {
      this.ensureConnected();
      if (this.socket?.readyState === WebSocket.OPEN) this.subscribeMissing();
    }

    return () => {
      if (!active) return;
      active = false;
      const removed: string[] = [];
      for (const { key, listener } of registrations) {
        const current = this.candleListeners.get(key);
        current?.delete(listener);
        if (current?.size === 0) {
          this.candleListeners.delete(key);
          this.desiredStreams.delete(key);
          removed.push(key);
        }
      }
      // A single batched UNSUBSCRIBE prevents control-frame bursts on route changes.
      this.unsubscribe(removed);
      this.stopIfUnused();
    };
  }

  subscribeTickers(listener: TickerListener): () => void {
    this.tickerListeners.add(listener);
    this.desiredStreams.add("!ticker@arr");
    this.ensureConnected();
    if (this.socket?.readyState === WebSocket.OPEN) this.subscribeMissing();

    return () => {
      this.tickerListeners.delete(listener);
      if (this.tickerListeners.size === 0) {
        this.desiredStreams.delete("!ticker@arr");
        this.unsubscribe(["!ticker@arr"]);
      }
      this.stopIfUnused();
    };
  }

  subscribeLiquidations(listener: LiquidationListener): () => void {
    this.liquidationListeners.add(listener);
    this.desiredStreams.add(LIQUIDATION_STREAM);
    this.ensureConnected();
    if (this.socket?.readyState === WebSocket.OPEN) this.subscribeMissing();

    return () => {
      this.liquidationListeners.delete(listener);
      if (this.liquidationListeners.size === 0) {
        this.desiredStreams.delete(LIQUIDATION_STREAM);
        this.unsubscribe([LIQUIDATION_STREAM]);
      }
      this.stopIfUnused();
    };
  }

  subscribeMarkPrices(listener: MarkPriceListener): () => void {
    this.markPriceListeners.add(listener);
    this.desiredStreams.add(MARK_PRICE_STREAM);
    this.ensureConnected();
    if (this.socket?.readyState === WebSocket.OPEN) this.subscribeMissing();

    return () => {
      this.markPriceListeners.delete(listener);
      if (this.markPriceListeners.size === 0) {
        this.desiredStreams.delete(MARK_PRICE_STREAM);
        this.unsubscribe([MARK_PRICE_STREAM]);
      }
      this.stopIfUnused();
    };
  }

  subscribeState(listener: StateListener): () => void {
    this.stateListeners.add(listener);
    listener(this.state);
    return () => this.stateListeners.delete(listener);
  }

  private setState(state: ConnectionState) {
    if (this.state === state) return;
    this.state = state;
    this.stateListeners.forEach((listener) => listener(state));
  }

  private ensureConnected() {
    this.stopped = false;
    if (this.socket && (
      this.socket.readyState === WebSocket.OPEN ||
      this.socket.readyState === WebSocket.CONNECTING
    )) return;

    if (!this.desiredStreams.size) {
      this.setState("offline");
      return;
    }

    this.setState(this.reconnectAttempts > 0 ? "reconnecting" : "connecting");
    try {
      const socket = new WebSocket(BASE_URL);
      this.socket = socket;

      socket.onopen = () => {
        if (this.socket !== socket) return;
        this.reconnectAttempts = 0;
        this.activeStreams.clear();
        this.setState("live");
        this.subscribeMissing();
      };

      socket.onmessage = (event) => {
        if (this.socket !== socket) return;
        this.handleMessage(event.data);
      };

      socket.onerror = () => {
        this.setState("reconnecting");
      };

      socket.onclose = () => {
        if (this.socket !== socket) return;
        this.socket = null;
        this.activeStreams.clear();
        if (!this.stopped && this.desiredStreams.size) this.scheduleReconnect();
        else this.setState("offline");
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private subscribeMissing() {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
    const missing = [...this.desiredStreams].filter((stream) => !this.activeStreams.has(stream));
    if (!missing.length) return;
    this.socket.send(JSON.stringify({
      method: "SUBSCRIBE",
      params: missing,
      id: Date.now(),
    }));
    missing.forEach((stream) => this.activeStreams.add(stream));
  }

  private unsubscribe(streams: string[]) {
    const active = streams.filter((stream) => this.activeStreams.has(stream));
    if (!active.length || this.socket?.readyState !== WebSocket.OPEN) return;
    this.socket.send(JSON.stringify({
      method: "UNSUBSCRIBE",
      params: active,
      id: Date.now(),
    }));
    active.forEach((stream) => this.activeStreams.delete(stream));
  }

  private handleMessage(raw: unknown) {
    try {
      const message = JSON.parse(String(raw)) as CombinedMessage | { result?: unknown };
      if (!("data" in message) || message.data === undefined) return;
      const data = message.data;

      if (Array.isArray(data)) {
        const markRows = data.filter((row): row is RawMarkPriceMessage => Boolean(
          row && typeof row === "object" && (row as Record<string, unknown>).e === "markPriceUpdate",
        ));
        if (markRows.length) {
          const updates = markRows
            .filter((row) => row.st === undefined || row.st === 1)
            .map(this.mapMarkPrice)
            .filter((row) => row.symbol.endsWith("USDT") && Number.isFinite(row.fundingRate));
          if (updates.length) this.markPriceListeners.forEach((listener) => listener(updates));
          return;
        }
        const tickers = data
          .filter((row): row is RawTickerMessage => Boolean(row && typeof row === "object" && "s" in row && "P" in row && "q" in row))
          .map(this.mapTicker)
          .filter((row) => row.symbol.endsWith("USDT"));
        if (tickers.length) this.tickerListeners.forEach((listener) => listener(tickers));
        return;
      }

      if (!data || typeof data !== "object") return;
      const item = data as Record<string, unknown>;
      if (item.e === "markPriceUpdate") {
        const rawMarkPrice = data as RawMarkPriceMessage;
        if (rawMarkPrice.st !== undefined && rawMarkPrice.st !== 1) return;
        const update = this.mapMarkPrice(rawMarkPrice);
        if (update.symbol.endsWith("USDT") && Number.isFinite(update.fundingRate)) {
          this.markPriceListeners.forEach((listener) => listener([update]));
        }
      } else if (item.e === "forceOrder") {
        const rawLiquidation = data as RawLiquidationMessage;
        // fstream is USDⓈ-M. After the CM migration `st` may be present; skip CM explicitly.
        if (rawLiquidation.st !== undefined && rawLiquidation.st !== 1) return;
        const order = rawLiquidation.o;
        const cumulativeFilled = Number(order.z) || 0;
        const lastFilled = Number(order.l) || 0;
        const originalQuantity = Number(order.q) || 0;
        // The all-market liquidation stream is a per-second snapshot. Keep a
        // stable ID for the underlying order and its cumulative filled quantity;
        // the UI replaces the previous snapshot for that order rather than
        // adding each repeated snapshot as a new liquidation.
        const quantity = cumulativeFilled > 0
          ? cumulativeFilled
          : lastFilled > 0
            ? lastFilled
            : order.X === "FILLED" ? originalQuantity : 0;
        const price = Number(order.ap) || Number(order.p);
        const notional = quantity * price;
        if (!order.s || !Number.isFinite(notional) || notional <= 0) return;
        const eventTime = Number(rawLiquidation.E || order.T || Date.now());
        const event: LiquidationEvent = {
          id: order.s + ":" + order.T + ":" + order.S + ":" + order.p + ":" + order.q,
          symbol: order.s,
          side: order.S,
          eventTime,
          tradeTime: Number(order.T || eventTime),
          quantity,
          price,
          notional,
          status: order.X,
        };
        this.liquidationListeners.forEach((listener) => listener(event));
      } else if (item.e === "kline") {
        const rawKline = data as RawKlineMessage;
        const key = streamName(rawKline.s, rawKline.k.i as Interval);
        const candle = this.mapKline(rawKline);
        this.candleListeners.get(key)?.forEach((listener) => listener(candle));
      } else if (item.e === "24hrTicker") {
        const ticker = this.mapTicker(data as RawTickerMessage);
        this.tickerListeners.forEach((listener) => listener([ticker]));
      }
    } catch {
      // Ignore malformed upstream frames; the stream stays live.
    }
  }

  private mapMarkPrice(row: RawMarkPriceMessage): MarkPriceUpdate {
    return {
      symbol: row.s,
      markPrice: Number(row.p),
      indexPrice: Number(row.i),
      fundingRate: Number(row.r),
      nextFundingTime: Number(row.T),
      updatedAt: Number(row.E),
    };
  }

  private mapKline(message: RawKlineMessage): Candle {
    const k = message.k;
    return {
      time: Math.floor(k.t / 1000),
      open: Number(k.o),
      high: Number(k.h),
      low: Number(k.l),
      close: Number(k.c),
      volume: Number(k.v),
      quoteVolume: Number(k.q),
      trades: k.n,
      takerBuyVolume: Number(k.V ?? 0),
      takerBuyQuoteVolume: Number(k.Q ?? 0),
      closed: k.x,
    };
  }

  private mapTicker(row: RawTickerMessage): MarketTicker {
    return {
      symbol: row.s,
      price: Number(row.c),
      changePercent: Number(row.P),
      quoteVolume: Number(row.q),
      high: Number(row.h),
      low: Number(row.l),
      baseVolume: Number(row.v),
      trades24h: Number(row.n ?? 0),
      updatedAt: row.E,
    };
  }

  private scheduleReconnect() {
    if (this.reconnectTimer !== null || this.stopped) return;
    this.reconnectAttempts += 1;
    this.setState("reconnecting");
    const backoff = Math.min(15000, 800 * 2 ** Math.min(this.reconnectAttempts - 1, 5));
    const jitter = Math.round(Math.random() * 450);
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.ensureConnected();
    }, backoff + jitter);
  }

  private stopIfUnused() {
    if (this.desiredStreams.size || this.stateListeners.size) return;
    this.stopped = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.socket?.close();
    this.socket = null;
    this.activeStreams.clear();
    this.setState("offline");
  }
}

export const marketStream = new BinanceMarketStream();