export type OrderBookStatus = "connecting" | "syncing" | "live" | "reconnecting" | "offline" | "error";

export interface OrderBookLevel {
  price: number;
  quantity: number;
  notional: number;
}

export interface OrderBookSnapshot {
  symbol: string;
  status: OrderBookStatus;
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  lastUpdateId: number | null;
  updatedAt: number | null;
  eventTime: number | null;
  transactionTime: number | null;
  error?: string;
}

type Listener = (book: OrderBookSnapshot) => void;

interface DepthEvent {
  e: "depthUpdate";
  E: number;
  T: number;
  s: string;
  U: number;
  u: number;
  pu?: number;
  b: Array<[string, string]>;
  a: Array<[string, string]>;
  st?: number;
}

interface CombinedMessage {
  stream?: string;
  data?: unknown;
}

interface RawDepthSnapshot {
  lastUpdateId: number;
  E?: number;
  T?: number;
  bids: Array<[string, string]>;
  asks: Array<[string, string]>;
}

interface MutableBook {
  symbol: string;
  listeners: Set<Listener>;
  status: OrderBookStatus;
  bids: Map<number, number>;
  asks: Map<number, number>;
  lastUpdateId: number | null;
  updatedAt: number | null;
  eventTime: number | null;
  transactionTime: number | null;
  pending: DepthEvent[];
  syncing: boolean;
  streamEventApplied: boolean;
  syncGeneration: number;
  error?: string;
}

const WS_URL = "wss://fstream.binance.com/public/stream";
const SNAPSHOT_URL = "https://fapi.binance.com/fapi/v1/depth";
const SNAPSHOT_LIMIT = 1000;
const MAX_PENDING_EVENTS = 5000;

function emptySnapshot(symbol: string, status: OrderBookStatus = "connecting"): OrderBookSnapshot {
  return {
    symbol,
    status,
    bids: [],
    asks: [],
    lastUpdateId: null,
    updatedAt: null,
    eventTime: null,
    transactionTime: null,
  };
}

function sortedLevels(levels: Map<number, number>, side: "bid" | "ask"): OrderBookLevel[] {
  const entries = [...levels.entries()].sort((a, b) => side === "bid" ? b[0] - a[0] : a[0] - b[0]);
  return entries.slice(0, SNAPSHOT_LIMIT).map(([price, quantity]) => ({
    price,
    quantity,
    notional: price * quantity,
  }));
}

class BinanceUsdMOrderBook {
  private socket: WebSocket | null = null;
  private books = new Map<string, MutableBook>();
  private activeStreams = new Set<string>();
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;
  private stopped = false;

  subscribe(symbolValue: string, listener: Listener): () => void {
    const symbol = symbolValue.trim().toUpperCase();
    if (!/^[A-Z0-9]{3,30}USDT$/.test(symbol)) {
      listener({ ...emptySnapshot(symbol, "error"), error: "Поддерживаются только контракты Binance USD-M с котировкой USDT." });
      return () => undefined;
    }

    let book = this.books.get(symbol);
    if (!book) {
      book = {
        symbol,
        listeners: new Set(),
        status: "connecting",
        bids: new Map(),
        asks: new Map(),
        lastUpdateId: null,
        updatedAt: null,
        eventTime: null,
        transactionTime: null,
        pending: [],
        syncing: false,
        streamEventApplied: false,
        syncGeneration: 0,
      };
      this.books.set(symbol, book);
    }

    book.listeners.add(listener);
    listener(this.toSnapshot(book));
    this.stopped = false;
    this.ensureConnected();

    if (this.socket?.readyState === WebSocket.OPEN && !this.activeStreams.has(this.streamName(symbol))) {
      this.subscribeSymbols([symbol]);
    }

    return () => {
      const current = this.books.get(symbol);
      if (!current) return;
      current.listeners.delete(listener);
      if (!current.listeners.size) {
        this.books.delete(symbol);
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
    return `${symbol.toLowerCase()}@depth@100ms`;
  }

  private ensureConnected() {
    this.stopped = false;
    if (this.socket && (
      this.socket.readyState === WebSocket.OPEN ||
      this.socket.readyState === WebSocket.CONNECTING
    )) return;
    if (![...this.books.values()].some((book) => book.listeners.size)) return;

    for (const book of this.books.values()) this.setStatus(book, this.reconnectAttempts ? "reconnecting" : "connecting");
    try {
      const socket = new WebSocket(WS_URL);
      this.socket = socket;
      socket.onopen = () => {
        if (this.socket !== socket) return;
        this.reconnectAttempts = 0;
        this.activeStreams.clear();
        const symbols = [...this.books.values()].filter((book) => book.listeners.size).map((book) => book.symbol);
        this.subscribeSymbols(symbols);
      };
      socket.onmessage = (event) => {
        if (this.socket !== socket) return;
        this.handleMessage(event.data);
      };
      socket.onerror = () => {
        for (const book of this.books.values()) if (book.listeners.size) this.setStatus(book, "reconnecting");
      };
      socket.onclose = () => {
        if (this.socket !== socket) return;
        this.socket = null;
        this.activeStreams.clear();
        for (const book of this.books.values()) {
          if (!book.listeners.size) continue;
          book.syncGeneration += 1;
          book.syncing = false;
          book.streamEventApplied = false;
          book.pending = [];
          this.setStatus(book, "reconnecting");
        }
        if (!this.stopped && this.books.size) this.scheduleReconnect();
        else this.setAllOffline();
      };
    } catch (error) {
      for (const book of this.books.values()) this.setError(book, error instanceof Error ? error.message : "Не удалось открыть WebSocket.");
      this.scheduleReconnect();
    }
  }

  private subscribeSymbols(symbols: string[]) {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
    const pending = symbols.filter((symbol) => {
      const book = this.books.get(symbol);
      return Boolean(book?.listeners.size && !this.activeStreams.has(this.streamName(symbol)));
    });
    if (!pending.length) return;

    const streams = pending.map((symbol) => this.streamName(symbol));
    this.socket.send(JSON.stringify({ method: "SUBSCRIBE", params: streams, id: Date.now() }));
    streams.forEach((stream) => this.activeStreams.add(stream));

    for (const symbol of pending) {
      const book = this.books.get(symbol);
      if (!book) continue;
      book.pending = [];
      book.bids.clear();
      book.asks.clear();
      book.lastUpdateId = null;
      book.streamEventApplied = false;
      book.updatedAt = null;
      book.eventTime = null;
      book.transactionTime = null;
      book.syncGeneration += 1;
      this.setStatus(book, "syncing");
      void this.fetchAndSync(book, book.syncGeneration);
    }
  }

  private async fetchAndSync(book: MutableBook, generation: number) {
    if (book.syncing) return;
    book.syncing = true;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 9000);
    try {
      const response = await fetch(`${SNAPSHOT_URL}?symbol=${encodeURIComponent(book.symbol)}&limit=${SNAPSHOT_LIMIT}`, {
        method: "GET",
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`Binance depth snapshot: HTTP ${response.status}`);
      const snapshot = await response.json() as RawDepthSnapshot;
      if (generation !== book.syncGeneration || !book.listeners.size) return;
      if (!Number.isFinite(snapshot.lastUpdateId) || !Array.isArray(snapshot.bids) || !Array.isArray(snapshot.asks)) {
        throw new Error("Binance вернула некорректный снимок стакана.");
      }

      const bids = new Map<number, number>();
      const asks = new Map<number, number>();
      this.seedSide(bids, snapshot.bids);
      this.seedSide(asks, snapshot.asks);
      let updateId = snapshot.lastUpdateId;
      let firstEventApplied = false;
      let eventTime = Number(snapshot.E) || null;
      let transactionTime = Number(snapshot.T) || null;
      let lastLocalUpdate = Date.now();

      const buffered = book.pending.slice();
      book.pending = [];
      for (const event of buffered) {
        if (event.u <= updateId) continue;
        if (!firstEventApplied) {
          if (event.U > updateId + 1 || event.u < updateId + 1) {
            throw new Error("Разрыв последовательности при синхронизации стакана; запрашиваю новый снимок.");
          }
        } else if (event.pu !== undefined ? event.pu !== updateId : event.U > updateId + 1) {
          throw new Error("Пропущено обновление стакана; требуется повторная синхронизация.");
        }
        this.applySide(bids, event.b, "bid");
        this.applySide(asks, event.a, "ask");
        updateId = event.u;
        firstEventApplied = true;
        eventTime = event.E;
        transactionTime = event.T;
        lastLocalUpdate = Date.now();
      }

      if (generation !== book.syncGeneration || !book.listeners.size) return;
      book.bids = bids;
      book.asks = asks;
      book.lastUpdateId = updateId;
      book.streamEventApplied = firstEventApplied;
      book.eventTime = eventTime;
      book.transactionTime = transactionTime;
      book.updatedAt = lastLocalUpdate;
      book.syncing = false;
      this.setStatus(book, "live");
    } catch (error) {
      if (generation !== book.syncGeneration || !book.listeners.size) return;
      book.syncing = false;
      book.lastUpdateId = null;
      book.streamEventApplied = false;
      book.updatedAt = null;
      book.eventTime = null;
      book.transactionTime = null;
      book.bids.clear();
      book.asks.clear();
      const message = error instanceof Error ? error.message : "Ошибка получения стакана.";
      this.setError(book, message);
      if (this.socket?.readyState === WebSocket.OPEN && this.activeStreams.has(this.streamName(book.symbol))) {
        window.setTimeout(() => {
          if (book.listeners.size && generation === book.syncGeneration && this.socket?.readyState === WebSocket.OPEN) {
            book.pending = [];
            book.syncGeneration += 1;
            this.setStatus(book, "syncing");
            void this.fetchAndSync(book, book.syncGeneration);
          }
        }, 1200);
      }
    } finally {
      window.clearTimeout(timeout);
      if (generation === book.syncGeneration) book.syncing = false;
    }
  }

  private seedSide(target: Map<number, number>, rows: Array<[string, string]>) {
    for (const [priceText, quantityText] of rows) {
      const price = Number(priceText);
      const quantity = Number(quantityText);
      if (Number.isFinite(price) && price > 0 && Number.isFinite(quantity) && quantity > 0) target.set(price, quantity);
    }
  }

  private applySide(target: Map<number, number>, updates: Array<[string, string]>, side: "bid" | "ask") {
    for (const [priceText, quantityText] of updates) {
      const price = Number(priceText);
      const quantity = Number(quantityText);
      if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(quantity)) continue;
      if (quantity <= 0) target.delete(price);
      else target.set(price, quantity);
    }
    if (target.size > SNAPSHOT_LIMIT * 1.15) {
      const sorted = [...target.keys()].sort((a, b) => side === "bid" ? b - a : a - b);
      for (const price of sorted.slice(SNAPSHOT_LIMIT)) target.delete(price);
    }
  }

  private handleMessage(raw: unknown) {
    try {
      const message = JSON.parse(String(raw)) as CombinedMessage;
      const event = (message.data ?? message) as Partial<DepthEvent>;
      if (event.e !== "depthUpdate" || !event.s || !Array.isArray(event.b) || !Array.isArray(event.a)) return;
      if (event.st !== undefined && event.st !== 1) return;
      const book = this.books.get(event.s);
      if (!book || !book.listeners.size) return;
      const depthEvent = event as DepthEvent;

      if (book.lastUpdateId === null || book.status === "syncing" || book.syncing) {
        book.pending.push(depthEvent);
        if (book.pending.length > MAX_PENDING_EVENTS) {
          book.pending = [];
          book.lastUpdateId = null;
          book.streamEventApplied = false;
          book.bids.clear();
          book.asks.clear();
          book.syncGeneration += 1;
          book.syncing = false;
          this.setStatus(book, "syncing");
          void this.fetchAndSync(book, book.syncGeneration);
        }
        return;
      }

      if (depthEvent.u <= book.lastUpdateId) return;
      const hasSequenceGap = book.streamEventApplied
        ? (depthEvent.pu !== undefined ? depthEvent.pu !== book.lastUpdateId : depthEvent.U > book.lastUpdateId + 1)
        : depthEvent.U > book.lastUpdateId + 1;
      if (hasSequenceGap) {
        book.pending = [depthEvent];
        book.lastUpdateId = null;
        book.streamEventApplied = false;
        book.updatedAt = null;
        book.bids.clear();
        book.asks.clear();
        book.syncGeneration += 1;
        book.syncing = false;
        this.setStatus(book, "syncing");
        void this.fetchAndSync(book, book.syncGeneration);
        return;
      }

      this.applySide(book.bids, depthEvent.b, "bid");
      this.applySide(book.asks, depthEvent.a, "ask");
      book.lastUpdateId = depthEvent.u;
      book.streamEventApplied = true;
      book.eventTime = depthEvent.E;
      book.transactionTime = depthEvent.T;
      book.updatedAt = Date.now();
      this.notify(book);
    } catch {
      // Ignore malformed frames; a sequence gap will be detected on the next update.
    }
  }

  private toSnapshot(book: MutableBook): OrderBookSnapshot {
    return {
      symbol: book.symbol,
      status: book.status,
      bids: sortedLevels(book.bids, "bid"),
      asks: sortedLevels(book.asks, "ask"),
      lastUpdateId: book.lastUpdateId,
      updatedAt: book.updatedAt,
      eventTime: book.eventTime,
      transactionTime: book.transactionTime,
      error: book.error,
    };
  }

  private notify(book: MutableBook) {
    const snapshot = this.toSnapshot(book);
    book.listeners.forEach((listener) => listener(snapshot));
  }

  private setStatus(book: MutableBook, status: OrderBookStatus) {
    book.status = status;
    book.error = undefined;
    this.notify(book);
  }

  private setError(book: MutableBook, message: string) {
    book.status = "error";
    book.error = message;
    this.notify(book);
  }

  private setAllOffline() {
    for (const book of this.books.values()) this.setStatus(book, "offline");
  }

  private scheduleReconnect() {
    if (this.reconnectTimer !== null || this.stopped) return;
    this.reconnectAttempts += 1;
    const delay = Math.min(20_000, 900 * 2 ** Math.min(this.reconnectAttempts - 1, 5));
    const jitter = Math.round(Math.random() * 500);
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.ensureConnected();
    }, delay + jitter);
  }

  private stopIfUnused() {
    if ([...this.books.values()].some((book) => book.listeners.size)) return;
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

export const binanceUsdMOrderBook = new BinanceUsdMOrderBook();
