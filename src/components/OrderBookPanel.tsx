import { useEffect, useMemo, useState } from "react";
import { Activity } from "lucide-react";
import { binanceUsdMOrderBook } from "../lib/orderBook";
import type { OrderBookLevel, OrderBookSnapshot, OrderBookStatus } from "../lib/orderBook";

function priceDecimals(price: number): number {
  if (price >= 10000) return 1;
  if (price >= 100) return 2;
  if (price >= 1) return 4;
  if (price >= 0.01) return 5;
  return 7;
}

function formatPrice(price: number): string {
  return price.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: priceDecimals(price) });
}

function formatQuantity(quantity: number): string {
  return quantity.toLocaleString("en-US", { maximumFractionDigits: 4 });
}

function formatNotional(value: number): string {
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 10_000) return `$${(value / 1_000).toFixed(1)}K`;
  return `$${value.toFixed(0)}`;
}

function statusText(status: OrderBookStatus): string {
  return status === "live" ? "LIVE" : status === "syncing" ? "СИНХРОНИЗАЦИЯ" : status === "connecting" ? "ПОДКЛЮЧЕНИЕ" : status === "reconnecting" ? "ПЕРЕПОДКЛЮЧЕНИЕ" : status === "error" ? "ОШИБКА" : "OFFLINE";
}

function depthNotional(levels: OrderBookLevel[], mid: number, maxDistancePercent: number): number {
  if (!(mid > 0)) return 0;
  return levels.reduce((sum, level) => Math.abs(level.price - mid) / mid * 100 <= maxDistancePercent ? sum + level.notional : sum, 0);
}

function DepthRow({ level, side, maxNotional }: { level: OrderBookLevel; side: "bid" | "ask"; maxNotional: number }) {
  const width = maxNotional > 0 ? Math.max(1, Math.min(100, level.notional / maxNotional * 100)) : 0;
  return (
    <div className={`ob-row ${side}`}>
      <span className="ob-depth-bar" style={{ width: `${width}%` }} />
      <span className="ob-price">{formatPrice(level.price)}</span>
      <span className="ob-quantity">{formatQuantity(level.quantity)}</span>
      <span className="ob-notional">{formatNotional(level.notional)}</span>
    </div>
  );
}

export function OrderBookPanel({ symbol, onSymbolChange, levels = 25, compact = false }: {
  symbol: string;
  onSymbolChange?: (symbol: string) => void;
  levels?: number;
  compact?: boolean;
}) {
  const [book, setBook] = useState<OrderBookSnapshot>(() => ({
    symbol, status: "connecting", bids: [], asks: [], lastUpdateId: null, updatedAt: null, eventTime: null, transactionTime: null,
  }));
  const [visibleLevels, setVisibleLevels] = useState(levels);

  useEffect(() => {
    setBook({ symbol, status: "connecting", bids: [], asks: [], lastUpdateId: null, updatedAt: null, eventTime: null, transactionTime: null });
    return binanceUsdMOrderBook.subscribe(symbol, setBook);
  }, [symbol]);

  const bestBid = book.bids[0]?.price ?? null;
  const bestAsk = book.asks[0]?.price ?? null;
  const mid = bestBid !== null && bestAsk !== null ? (bestBid + bestAsk) / 2 : 0;
  const spread = bestBid !== null && bestAsk !== null ? bestAsk - bestBid : null;
  const spreadPercent = spread !== null && mid > 0 ? spread / mid * 100 : null;
  const visibleBids = book.bids.slice(0, visibleLevels);
  const visibleAsks = book.asks.slice(0, visibleLevels);
  const rows = useMemo(() => [
    ...visibleAsks.slice().reverse().map((level) => ({ level, side: "ask" as const })),
    ...visibleBids.map((level) => ({ level, side: "bid" as const })),
  ], [book, visibleLevels]);
  const maxNotional = Math.max(1, ...rows.map((row) => row.level.notional));
  const bidDepth01 = depthNotional(book.bids, mid, 0.1);
  const askDepth01 = depthNotional(book.asks, mid, 0.1);
  const bidDepth025 = depthNotional(book.bids, mid, 0.25);
  const askDepth025 = depthNotional(book.asks, mid, 0.25);
  const skew = bidDepth025 + askDepth025 > 0 ? (bidDepth025 - askDepth025) / (bidDepth025 + askDepth025) * 100 : null;
  const ageMs = book.updatedAt === null ? null : Math.max(0, Date.now() - book.updatedAt);

  return (
    <section className={`orderbook-panel ${compact ? "compact" : ""}`}>
      <div className="ob-topline">
        <div className="ob-source"><span className="ob-binance-mark">B</span><strong>BINANCE USD-M</strong><span className={`ob-status ${book.status}`}><i />{statusText(book.status)}</span></div>
        {onSymbolChange ? <select aria-label="Инструмент стакана" value={symbol} onChange={(event) => onSymbolChange(event.target.value)}>{[symbol, "BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "XRPUSDT", "DOGEUSDT", "ADAUSDT", "LINKUSDT", "AVAXUSDT", "INJUSDT", "LTCUSDT"].filter((value, index, rows) => rows.indexOf(value) === index).map((value) => <option value={value} key={value}>{value}</option>)}</select> : <strong className="ob-symbol">{symbol}</strong>}
      </div>
      <div className="ob-market-stats">
        <div><span>СПРЕД</span><strong>{spread === null ? "—" : formatPrice(spread)}</strong><small>{spreadPercent === null ? "—" : `${spreadPercent.toFixed(4)}%`}</small></div>
        <div><span>±0.1% DEPTH</span><strong className="bid-text">{formatNotional(bidDepth01)}</strong><small className="ask-text">{formatNotional(askDepth01)} ask</small></div>
        <div><span>±0.25% SKEW</span><strong className={skew === null ? "" : skew >= 0 ? "bid-text" : "ask-text"}>{skew === null ? "—" : `${skew >= 0 ? "+" : ""}${skew.toFixed(1)}%`}</strong><small>bid − ask</small></div>
      </div>
      <div className="ob-table-header"><span>ЦЕНА (USDT)</span><span>КОЛ-ВО</span><span>НОМИНАЛ</span></div>
      <div className="ob-book-scroll">
        {rows.length ? rows.slice(0, visibleLevels * 2).map((row) => <DepthRow key={`${row.side}:${row.level.price}`} level={row.level} side={row.side} maxNotional={maxNotional} />) : <div className="ob-empty">{book.status === "error" ? book.error : "Ожидаем снимок стакана Binance…"}</div>}
      </div>
      <div className="ob-bottomline">
        <label>Уровни <select value={visibleLevels} onChange={(event) => setVisibleLevels(Number(event.target.value))}><option value={10}>10</option><option value={25}>25</option><option value={50}>50</option><option value={100}>100</option><option value={250}>250</option></select></label>
        <span>{book.lastUpdateId === null ? "update ID —" : `ID ${book.lastUpdateId.toLocaleString("en-US")}`}</span>
        <span>{ageMs === null ? "—" : `${ageMs} ms`}</span>
      </div>
      <p className="ob-disclaimer"><Activity size={11} /> Публичный L2, обновления до 100 мс · RPI-заявки Binance не включены.</p>
    </section>
  );
}
