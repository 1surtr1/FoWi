export type DensitySide = "buy" | "sell";
export type DensityConnectionState = "connecting" | "live" | "reconnecting" | "offline";

export interface DensityWall {
  id: string;
  symbol: string;
  side: DensitySide;
  price: number;
  quantity: number;
  notionalUsd: number;
  distancePct: number;
  observedForMs: number;
  midPrice: number;
  updatedAt: number;
}

interface RawDepthMessage {
  e?: string;
  E?: number;
  T?: number;
  s?: string;
  st?: number;
  b?: Array<[string, string]>;
  a?: Array<[string, string]>;
}

const WS_URL = "wss://fstream.binance.com/public/stream";
const MAX_SYMBOLS = 60;
const STREAM_LEVELS = 20;
const STREAM_SPEED = 500;

/**
 * Lightweight market-wide density feed. Binance partial depth streams publish
 * the top N levels on every update, so no REST snapshot/diff synchronization is
 * needed. Age is the time a price level has remained in the observed top 20;
 * it is not exchange-reported queue age.
 */
export class BinanceDensityRadar {
  private socket: WebSocket | null = null;
  private symbols: string[] = [];
  private wallsBySymbol = new Map<string, DensityWall[]>();
  private firstSeenByLevel = new Map<string, number>();
  private onWalls: ((walls: DensityWall[]) => void) | null = null;
  private onState: ((state: DensityConnectionState) => void) | null = null;
  private reconnectTimer: number | null = null;
  private emitTimer: number | null = null;
  private stopped = true;
  private reconnectAttempt = 0;

  start(
    symbols: string[],
    onWalls: (walls: DensityWall[]) => void,
    onState: (state: DensityConnectionState) => void,
  ) {
    this.stop();
    this.stopped = false;
    this.symbols = [...new Set(symbols.map((value) => value.toUpperCase()).filter((value) => /^[A-Z0-9]{3,30}USDT$/.test(value)))].slice(0, MAX_SYMBOLS);
    this.onWalls = onWalls;
    this.onState = onState;
    this.wallsBySymbol.clear();
    this.firstSeenByLevel.clear();
    if (!this.symbols.length) {
      this.setState("offline");
      return;
    }
    this.connect();
  }

  stop() {
    this.stopped = true;
    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
    if (this.emitTimer !== null) window.clearTimeout(this.emitTimer);
    this.reconnectTimer = null;
    this.emitTimer = null;
    const socket = this.socket;
    this.socket = null;
    if (socket && socket.readyState < WebSocket.CLOSING) socket.close();
    this.setState("offline");
  }

  private setState(state: DensityConnectionState) {
    this.onState?.(state);
  }

  private connect() {
    if (this.stopped || !this.symbols.length) return;
    this.setState(this.reconnectAttempt ? "reconnecting" : "connecting");
    try {
      const streams = this.symbols.map((symbol) => `${symbol.toLowerCase()}@depth${STREAM_LEVELS}@${STREAM_SPEED}ms`);
      // Binance's split endpoint publishes depth on /public/stream. The combined
      // URL activates all symbols at once and immediately starts sending snapshots.
      const socket = new WebSocket(`${WS_URL}?streams=${streams.join("/")}`);
      this.socket = socket;
      socket.onopen = () => {
        if (this.socket !== socket || this.stopped) return;
        this.reconnectAttempt = 0;
        this.setState("live");
      };
      socket.onmessage = (event) => {
        if (this.socket !== socket) return;
        try {
          const parsed = JSON.parse(String(event.data)) as { data?: RawDepthMessage } | RawDepthMessage;
          const item = ("data" in parsed && parsed.data ? parsed.data : parsed) as RawDepthMessage;
          if (!item || item.e !== "depthUpdate" || !item.s) return;
          if (item.st !== undefined && item.st !== 1) return;
          this.updateSymbol(item);
        } catch {
          // Ignore malformed upstream frames; reconnects are handled by socket state.
        }
      };
      socket.onerror = () => this.setState("reconnecting");
      socket.onclose = () => {
        if (this.socket !== socket) return;
        this.socket = null;
        // A feed outage breaks continuity: never carry pre-disconnect wall age forward.
        this.firstSeenByLevel.clear();
        this.wallsBySymbol.clear();
        this.scheduleEmit();
        if (!this.stopped) this.scheduleReconnect();
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private updateSymbol(message: RawDepthMessage) {
    const symbol = message.s!.toUpperCase();
    const bids = (message.b ?? []).map(([price, quantity]) => ({ price: Number(price), quantity: Number(quantity), side: "buy" as const }));
    const asks = (message.a ?? []).map(([price, quantity]) => ({ price: Number(price), quantity: Number(quantity), side: "sell" as const }));
    const bestBid = bids.reduce((best, level) => Math.max(best, level.price), 0);
    const bestAsk = asks.reduce((best, level) => best === 0 ? level.price : Math.min(best, level.price), 0);
    if (!(bestBid > 0 && bestAsk > bestBid)) return;
    const midPrice = (bestBid + bestAsk) / 2;
    const now = Number(message.E ?? message.T ?? Date.now());
    const seen = new Set<string>();
    const walls: DensityWall[] = [];

    for (const level of [...bids, ...asks]) {
      if (!(level.price > 0 && level.quantity > 0)) continue;
      const id = `${symbol}:${level.side}:${level.price}`;
      seen.add(id);
      const firstSeen = this.firstSeenByLevel.get(id) ?? now;
      this.firstSeenByLevel.set(id, firstSeen);
      const notionalUsd = level.price * level.quantity;
      const distancePct = Math.abs((level.price - midPrice) / midPrice) * 100;
      walls.push({
        id,
        symbol,
        side: level.side,
        price: level.price,
        quantity: level.quantity,
        notionalUsd,
        distancePct,
        observedForMs: Math.max(0, now - firstSeen),
        midPrice,
        updatedAt: now,
      });
    }

    // A level that leaves the published top-20 snapshot is no longer counted as continuously observed.
    const prefix = `${symbol}:`;
    for (const key of this.firstSeenByLevel.keys()) {
      if (key.startsWith(prefix) && !seen.has(key)) this.firstSeenByLevel.delete(key);
    }
    this.wallsBySymbol.set(symbol, walls);
    this.scheduleEmit();
  }

  private scheduleEmit() {
    if (this.emitTimer !== null) return;
    this.emitTimer = window.setTimeout(() => {
      this.emitTimer = null;
      const all = [...this.wallsBySymbol.values()].flat();
      this.onWalls?.(all);
    }, 250);
  }

  private scheduleReconnect() {
    if (this.stopped || this.reconnectTimer !== null) return;
    this.reconnectAttempt += 1;
    this.setState("reconnecting");
    const delay = Math.min(20_000, 900 * 2 ** Math.min(this.reconnectAttempt - 1, 5));
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }
}
