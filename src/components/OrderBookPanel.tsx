import { useEffect, useMemo, useState } from "react";
import { Activity } from "lucide-react";
import { binanceUsdMOrderBook } from "../lib/orderBook";
import { binanceUsdMAggTrades } from "../lib/aggTrades";
import type { AggTrade } from "../lib/aggTrades";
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

function formatCompact(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}m`;
  if (value >= 10_000) return `${(value / 1_000).toFixed(0)}k`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return value.toLocaleString("en-US", { maximumFractionDigits: value >= 10 ? 1 : 3 });
}

function statusText(status: OrderBookStatus): string {
  return status === "live" ? "LIVE" : status === "syncing" ? "СИНХРОНИЗАЦИЯ" : status === "connecting" ? "ПОДКЛЮЧЕНИЕ" : status === "reconnecting" ? "ПЕРЕПОДКЛЮЧЕНИЕ" : status === "error" ? "ОШИБКА" : "OFFLINE";
}

function depthNotional(levels: OrderBookLevel[], mid: number, maxDistancePercent: number): number {
  if (!(mid > 0)) return 0;
  return levels.reduce((sum, level) => Math.abs(level.price - mid) / mid * 100 <= maxDistancePercent ? sum + level.notional : sum, 0);
}

function LadderRow({ level, side, maxNotional }: { level: OrderBookLevel; side: "bid" | "ask"; maxNotional: number }) {
  const ratio = maxNotional > 0 ? Math.max(0, Math.min(1, level.notional / maxNotional)) : 0;
  return (
    <div className={`ob-ladder-row ${side}`} title={`${formatPrice(level.price)} · ${formatQuantity(level.quantity)} · ${level.notional.toLocaleString("en-US", { maximumFractionDigits: 0 })} USDT`}>
      <span className="ob-ladder-volume-track">
        <span className="ob-ladder-volume-fill" style={{ width: `${Math.max(4, ratio * 100)}%` }} />
        <span className="ob-ladder-volume-label">{formatCompact(level.notional)}</span>
      </span>
      <span className="ob-ladder-price">{formatPrice(level.price)}</span>
    </div>
  );
}

function TradeBubble({ trade, index, count, mid }: { trade: AggTrade; index: number; count: number; mid: number }) {
  const relative = mid > 0 ? (mid - trade.price) / mid * 100 : 0;
  const offsetY = Math.max(-118, Math.min(118, relative * 20_000));
  const size = Math.max(28, Math.min(64, 25 + Math.log10(Math.max(1, trade.notional)) * 7));
  const left = count <= 1 ? 88 : 7 + index / (count - 1) * 84;
  return (
    <span
      className={`ob-trade-bubble ${trade.side}`}
      style={{ left: `${left}%`, top: `calc(50% + ${offsetY}px)`, width: size, height: size }}
      title={`${trade.side === "buy" ? "Агрессивная покупка" : "Агрессивная продажа"} · ${formatPrice(trade.price)} · ${formatQuantity(trade.quantity)} · ${trade.notional.toLocaleString("en-US", { maximumFractionDigits: 0 })} USDT`}
    >
      {formatCompact(trade.quantity)}
    </span>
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
  const [trades, setTrades] = useState<AggTrade[]>([]);
  const [visibleLevels, setVisibleLevels] = useState(levels);

  useEffect(() => {
    setBook({ symbol, status: "connecting", bids: [], asks: [], lastUpdateId: null, updatedAt: null, eventTime: null, transactionTime: null });
    setTrades([]);
    const unsubscribeBook = binanceUsdMOrderBook.subscribe(symbol, setBook);
    const unsubscribeTrades = binanceUsdMAggTrades.subscribe(symbol, (trade) => {
      setTrades((current) => [...current.slice(-27), trade]);
    });
    return () => {
      unsubscribeBook();
      unsubscribeTrades();
    };
  }, [symbol]);

  const bestBid = book.bids[0]?.price ?? null;
  const bestAsk = book.asks[0]?.price ?? null;
  const mid = bestBid !== null && bestAsk !== null ? (bestBid + bestAsk) / 2 : 0;
  const spread = bestBid !== null && bestAsk !== null ? bestAsk - bestBid : null;
  const spreadPercent = spread !== null && mid > 0 ? spread / mid * 100 : null;
  const visibleBids = book.bids.slice(0, visibleLevels);
  const visibleAsks = book.asks.slice(0, visibleLevels).slice().reverse();
  const maxNotional = Math.max(1, ...visibleBids.map((level) => level.notional), ...visibleAsks.map((level) => level.notional));
  const bidDepth01 = depthNotional(book.bids, mid, 0.1);
  const askDepth01 = depthNotional(book.asks, mid, 0.1);
  const bidDepth025 = depthNotional(book.bids, mid, 0.25);
  const askDepth025 = depthNotional(book.asks, mid, 0.25);
  const skew = bidDepth025 + askDepth025 > 0 ? (bidDepth025 - askDepth025) / (bidDepth025 + askDepth025) * 100 : null;
  const ageMs = book.updatedAt === null ? null : Math.max(0, Date.now() - book.updatedAt);
  const recentTrades = useMemo(() => trades.slice(-15), [trades]);
  const lastTrade = recentTrades.at(-1);

  return (
    <section className={`orderbook-panel ${compact ? "compact" : ""}`}>
      <div className="ob-topline">
        <div className="ob-source"><span className="ob-binance-mark">B</span><strong>BINANCE USD-M</strong><span className={`ob-status ${book.status}`}><i />{statusText(book.status)}</span></div>
        {onSymbolChange ? <select aria-label="Инструмент стакана" value={symbol} onChange={(event) => onSymbolChange(event.target.value)}>{[symbol, "BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "XRPUSDT", "DOGEUSDT", "ADAUSDT", "LINKUSDT", "AVAXUSDT", "INJUSDT", "LTCUSDT"].filter((value, index, rows) => rows.indexOf(value) === index).map((value) => <option value={value} key={value}>{value}</option>)}</select> : <strong className="ob-symbol">{symbol}</strong>}
      </div>
      <div className="ob-market-stats">
        <div><span>СПРЕД</span><strong>{spread === null ? "—" : formatPrice(spread)}</strong><small>{spreadPercent === null ? "—" : `${spreadPercent.toFixed(4)}%`}</small></div>
        <div><span>DEPTH ±0.1%</span><strong className="bid-text">{formatCompact(bidDepth01)}</strong><small className="ask-text">{formatCompact(askDepth01)} ask</small></div>
        <div><span>СКОС ±0.25%</span><strong className={skew === null ? "" : skew >= 0 ? "bid-text" : "ask-text"}>{skew === null ? "—" : `${skew >= 0 ? "+" : ""}${skew.toFixed(1)}%`}</strong><small>bid − ask</small></div>
      </div>
      <div className="ob-terminal-body">
        <div className="ob-flow-field">
          <div className="ob-flow-heading"><span>ПОТОК АГРЕССИВНЫХ СДЕЛОК</span><span><i className="buy-dot" /> BUY <i className="sell-dot" /> SELL</span></div>
          <div className="ob-flow-axis" />
          <div className="ob-flow-midline"><span>{lastTrade ? formatPrice(lastTrade.price) : mid > 0 ? formatPrice(mid) : "—"}</span></div>
          <div className="ob-flow-bubbles">
            {recentTrades.map((trade, index) => <TradeBubble key={trade.id} trade={trade} index={index} count={recentTrades.length} mid={mid || trade.price} />)}
          </div>
          {!recentTrades.length && <div className="ob-flow-empty">Ожидаем поток сделок…</div>}
          <div className="ob-flow-legend"><span>КРУПНЕЕ ПУЗЫРЬ · БОЛЬШЕ НОМИНАЛ</span><span>{recentTrades.length} последних принтов</span></div>
        </div>
        <div className="ob-ladder">
          <div className="ob-ladder-heading"><span>ОБЪЁМ, USDT</span><span>ЦЕНА</span></div>
          <div className="ob-ladder-scroll">
            <div className="ob-ladder-side ob-ladder-asks">
              {visibleAsks.map((level) => <LadderRow key={`ask:${level.price}`} level={level} side="ask" maxNotional={maxNotional} />)}
            </div>
            <div className="ob-ladder-spread">
              <span>{spread === null ? "SPREAD —" : `SPREAD ${formatPrice(spread)}`}</span>
            </div>
            <div className="ob-ladder-side ob-ladder-bids">
              {visibleBids.map((level) => <LadderRow key={`bid:${level.price}`} level={level} side="bid" maxNotional={maxNotional} />)}
            </div>
            {!visibleAsks.length && !visibleBids.length && <div className="ob-empty">{book.status === "error" ? book.error : "Синхронизация стакана…"}</div>}
          </div>
          <div className="ob-ladder-foot">
            <label>УРОВНИ <select value={visibleLevels} onChange={(event) => setVisibleLevels(Number(event.target.value))}><option value={10}>10</option><option value={25}>25</option><option value={50}>50</option><option value={100}>100</option><option value={250}>250</option></select></label>
            <span>{ageMs === null ? "—" : `${ageMs} ms`}</span>
          </div>
        </div>
      </div>
      <p className="ob-disclaimer"><Activity size={11} /> Публичный L2 + aggTrades Binance · объёмные пузыри показывают исполненные агрессивные сделки, не лимитные заявки.</p>
    </section>
  );
}
