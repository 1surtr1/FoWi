export interface AggTrade {
  id: string;
  symbol: string;
  price: number;
  quantity: number;
  notional: number;
  side: "buy" | "sell";
  timestamp: number;
}

type Listener = (trade: AggTrade) => void;

interface RawAggTrade {
  e: "aggTrade";
  E: number;
  s: string;
  a: number;
  p: string;
  q: string;
  T: number;
  m: boolean;
  st?: number;
}

interface CombinedMessage {
  stream?: string;
  data?: unknown;
}

const MARKET_WS_URL = "wss://fstream.binance.com/market/stream";

class BinanceUsdMAggTrades {
  private socket: WebSocket | null = null;
  private listeners = new Map<string, Set<Listener>>();
  private activeStreams = new Set<string>();
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;
  private stopped = true;

  subscribe(symbolValue: string, listener: Listener): () => void {
    const symbol = symbolValue.trim().toUpperCase();
    if (!/^[A-Z0-9]{3,30}USDT$/.test(symbol)) return () => undefined;

    const current = this.listeners.get(symbol) ?? new Set<Listener>();
    current.add(listener);
    this.listeners.set(symbol, current);
    this.stopped = false;
    this.ensureConnected();
    if (this.socket?.readyState === WebSocket.OPEN) this.subscribeMissing();

    return () => {
      const currentListeners = this.listeners.get(symbol);
      if (!currentListeners) return;
      currentListeners.delete(listener);
      if (!currentListeners.size) {
        this.listeners.delete(symbol);
        const stream = this.streamName(symbol);
        if (this.activeStreams.has(stream) && this.socket?.readyState === WebSocket.OPEN) {
          this.socket.send(JSON.stringify({ method: "UNSUBSCRIBE", params: [stream], id: Date.now() }));
        }
        this.activeStreams.delete(stream);
      }
      this.stopIfUnused();
    };
  }

  private streamName(symbol: string): string {
    return `${symbol.toLowerCase()}@aggTrade`;
  }

  private ensureConnected() {
    this.stopped = false;
    if (this.socket && (
      this.socket.readyState === WebSocket.OPEN ||
      this.socket.readyState === WebSocket.CONNECTING
    )) return;
    if (!this.listeners.size) return;

    try {
      const socket = new WebSocket(MARKET_WS_URL);
      this.socket = socket;
      socket.onopen = () => {
        if (this.socket !== socket) return;
        this.reconnectAttempts = 0;
        this.activeStreams.clear();
        this.subscribeMissing();
      };
      socket.onmessage = (event) => {
        if (this.socket !== socket) return;
        this.handleMessage(event.data);
      };
      socket.onerror = () => {
        // onclose performs reconnect; no user-account authentication is involved.
      };
      socket.onclose = () => {
        if (this.socket !== socket) return;
        this.socket = null;
        this.activeStreams.clear();
        if (!this.stopped && this.listeners.size) this.scheduleReconnect();
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private subscribeMissing() {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
    const streams = [...this.listeners.keys()]
      .map((symbol) => this.streamName(symbol))
      .filter((stream) => !this.activeStreams.has(stream));
    if (!streams.length) return;
    this.socket.send(JSON.stringify({ method: "SUBSCRIBE", params: streams, id: Date.now() }));
    streams.forEach((stream) => this.activeStreams.add(stream));
  }

  private handleMessage(raw: unknown) {
    try {
      const message = JSON.parse(String(raw)) as CombinedMessage;
      const event = (message.data ?? message) as Partial<RawAggTrade>;
      if (event.e !== "aggTrade" || !event.s || event.st !== undefined && event.st !== 1) return;
      const price = Number(event.p);
      const quantity = Number(event.q);
      if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(quantity) || quantity <= 0) return;
      const trade: AggTrade = {
        id: `${event.s}:${event.a ?? event.T ?? Date.now()}`,
        symbol: event.s,
        price,
        quantity,
        notional: price * quantity,
        // isBuyerMaker=false means the buyer was the taker (aggressive buy).
        side: event.m ? "sell" : "buy",
        timestamp: Number(event.T || event.E || Date.now()),
      };
      this.listeners.get(trade.symbol)?.forEach((listener) => listener(trade));
    } catch {
      // Ignore control frames and malformed market events.
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer !== null || this.stopped || !this.listeners.size) return;
    this.reconnectAttempts += 1;
    const delay = Math.min(20_000, 900 * 2 ** Math.min(this.reconnectAttempts - 1, 5));
    const jitter = Math.round(Math.random() * 500);
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.ensureConnected();
    }, delay + jitter);
  }

  private stopIfUnused() {
    if (this.listeners.size) return;
    this.stopped = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.socket?.close();
    this.socket = null;
    this.activeStreams.clear();
  }
}

export const binanceUsdMAggTrades = new BinanceUsdMAggTrades();
