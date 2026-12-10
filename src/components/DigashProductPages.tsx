import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, ArrowRight, Bell, CandlestickChart, Layers, Megaphone, Search, Send,
  Volume2, X, Filter, RefreshCw, Wifi, WifiOff,
} from "lucide-react";
import type { MarketTicker } from "../types";
import { BinanceDensityRadar, type DensityConnectionState, type DensityWall } from "../lib/depthRadar";
import type { PriceAlert } from "../lib/priceAlerts";

function PageHeader({ badge, title, description }: { badge: string; title: string; description: string }) {
  return <header className="digash-page-hero"><span className="digash-page-badge"><i />{badge}</span><h1>{title}</h1><p>{description}</p></header>;
}

function SettingsPanel({ title, icon, children, className = "" }: { title: string; icon: React.ReactNode; children: React.ReactNode; className?: string }) {
  return <section className={`digash-notification-panel ${className}`}><header>{icon}<strong>{title}</strong></header><div className="digash-notification-panel-body">{children}</div></section>;
}

function SettingToggle({ label, checked, onChange, disabled = false, hint }: { label: string; checked: boolean; onChange?: (checked: boolean) => void; disabled?: boolean; hint?: string }) {
  return <label className={`digash-notification-toggle ${disabled ? "disabled" : ""}`}><span>{label}{hint && <small>{hint}</small>}</span><input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange?.(event.target.checked)} /></label>;
}

export function NotificationsSettingsPage({ alertSymbols, onRemoveSymbol, onAddSymbol, priceAlerts, onRemovePriceAlert }: { alertSymbols: Set<string>; onRemoveSymbol: (symbol: string) => void; onAddSymbol: () => void; priceAlerts: PriceAlert[]; onRemovePriceAlert: (id: string) => void }) {
  const [popup, setPopup] = useState(true);
  const [sound, setSound] = useState(false);
  const [voice, setVoice] = useState(false);
  const [telegram, setTelegram] = useState(false);
  const [volume, setVolume] = useState(75);
  const [soundName] = useState("Стандартный");
  const [chatId, setChatId] = useState("");
  const [addButton, setAddButton] = useState(false);
  return <div className="digash-secondary-page digash-alerts-page">
    <PageHeader badge="УВЕДОМЛЕНИЯ" title="Оповещения" description="Настройте способы доставки событий и управляйте отслеживаемыми монетами." />
    <div className="digash-notification-grid">
      <div className="digash-notification-column">
        <SettingsPanel title="Всплывающие уведомления" icon={<Bell size={16} />}>
          <SettingToggle label="Включить всплывающие уведомления" checked={popup} onChange={setPopup} />
          <p className="digash-setting-hint">Показывают события в интерфейсе FoWi. Локальный переключатель работает в текущем сеансе.</p>
        </SettingsPanel>
        <SettingsPanel title="Голосовые уведомления" icon={<Megaphone size={16} />}>
          <SettingToggle label="Включить голосовые уведомления" checked={voice} onChange={setVoice} disabled hint="Голосовой движок пока не подключён" />
        </SettingsPanel>
      </div>
      <div className="digash-notification-column">
        <SettingsPanel title="Звуковые уведомления" icon={<Volume2 size={16} />}>
          <SettingToggle label="Включить звуковые уведомления" checked={sound} onChange={setSound} disabled hint="Аудио-ресурсы и проигрыватель уведомлений пока не подключены" />
          <select value={soundName} disabled><option>Стандартный</option></select>
          <label className="digash-volume-control"><span>Громкость уведомления</span><input type="range" min="0" max="100" value={volume} disabled onChange={(event) => setVolume(Number(event.target.value))} /><b>{volume}%</b></label>
        </SettingsPanel>
        <SettingsPanel title="Telegram" icon={<Send size={16} />}>
          <SettingToggle label="Включить Telegram" checked={telegram} onChange={setTelegram} disabled hint="Telegram-бот и серверная доставка ещё не настроены" />
          <label className="digash-form-label">TELEGRAM CHAT ID<input value={chatId} onChange={(event) => setChatId(event.target.value)} placeholder="000 000 000" disabled /></label>
          <div className="digash-integration-note"><strong>Подключение будет доступно после настройки бота</strong><span>FoWi не запрашивает токены Telegram и не отправляет сообщения, пока серверная интеграция не добавлена.</span></div>
          <SettingToggle label="Добавить кнопку внешнего источника в Telegram" checked={addButton} onChange={setAddButton} disabled />
        </SettingsPanel>
      </div>
    </div>
    <section className="digash-alerts-list-panel">
      <header><div><h2>Отслеживаемые монеты</h2><span>{alertSymbols.size} символов в локальном списке</span></div><button onClick={onAddSymbol}><Bell size={15} /> Добавить монету <span>+</span></button></header>
      {alertSymbols.size ? <div className="digash-alerts-table"><div className="digash-alerts-table-head"><span>МОНЕТА / КОНТРАКТ</span><span>ТИП</span><span>СОСТОЯНИЕ</span><span /></div>{[...alertSymbols].map((symbol) => <div className="digash-alerts-table-row" key={symbol}><strong>{symbol.replace("USDT", "/USDT")}</strong><span>Список наблюдения</span><span className="digash-alert-status">Локально</span><button aria-label={`Удалить ${symbol}`} onClick={() => onRemoveSymbol(symbol)}><X size={15} /></button></div>)}</div> : <div className="digash-list-empty"><Bell size={20} /><strong>Пока нет отслеживаемых монет</strong><span>Добавляй монеты колокольчиком в правой таблице рынка.</span></div>}
      <p className="digash-alerts-disclaimer">Это список отслеживания. Ценовые условия, серверные триггеры и внешняя доставка уведомлений в текущей версии ещё не подключены.</p>
    </section>
    <section className="digash-alerts-list-panel digash-price-alerts-panel">
      <header><div><h2>Ценовые уведомления</h2><span>{priceAlerts.filter((item) => item.triggeredAt === null).length} активных · {priceAlerts.filter((item) => item.triggeredAt !== null).length} сработало</span></div></header>
      {priceAlerts.length ? <div className="digash-alerts-table"><div className="digash-alerts-table-head"><span>КОНТРАКТ</span><span>УСЛОВИЕ</span><span>СОСТОЯНИЕ</span><span /></div>{priceAlerts.map((alert) => <div className="digash-alerts-table-row" key={alert.id}><strong>{alert.symbol.replace("USDT", "/USDT")}</strong><span>{alert.direction === "above" ? "Достигнет выше" : "Опустится ниже"} · {alert.price.toLocaleString("en-US", { maximumFractionDigits: 8 })}</span><span className={alert.triggeredAt === null ? "digash-alert-status" : "digash-price-alert-triggered"}>{alert.triggeredAt === null ? "Ожидает" : `Сработало ${new Date(alert.triggeredAt).toLocaleTimeString("ru-RU", { hour12: false })}`}</span><button aria-label={`Удалить ценовое уведомление ${alert.symbol}`} onClick={() => onRemovePriceAlert(alert.id)}><X size={15} /></button></div>)}</div> : <div className="digash-list-empty"><Bell size={20} /><strong>Нет ценовых уведомлений</strong><span>Нажми на колокольчик у линии перекрестия на графике — и FoWi поставит алерт на эту цену.</span></div>}
      <p className="digash-alerts-disclaimer">Ценовые условия проверяются по живым котировкам Binance USD-M Futures и сохраняются локально в этом браузере. Всплывающее уведомление браузера появится, если разрешены уведомления сайта.</p>
    </section>
  </div>;
}

export function ListingsPage({ onOpenAlerts }: { onOpenAlerts: () => void }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"coin" | "exchange" | "date">("date");
  return <div className="digash-secondary-page digash-listings-page">
    <PageHeader badge="БИРЖИ" title="Новые листинги" description="Свежие листинги поддерживаемых бирж. Источник анонсов пока не подключён к FoWi." />
    <div className="digash-listings-stats"><div><span>ВСЕГО ЛИСТИНГОВ</span><strong>—</strong></div><div><span>ЗА СУТКИ</span><strong>—</strong></div><div><span>ЗА НЕДЕЛЮ</span><strong>—</strong></div></div>
    <div className="digash-listings-cta"><span><Bell size={19}/></span><div><strong>Не пропустите следующий листинг</strong><small>Список наблюдения доступен в FoWi. Автоматические сигналы по новым листингам подключим вместе с соответствующим источником событий.</small></div><button onClick={onOpenAlerts}>Перейти к оповещениям <ArrowRight size={15}/></button></div>
    <section className="digash-listings-table-panel">
      <header><div><h2>Новые листинги <span className="digash-count-pill">—</span></h2><small>События не загружены</small></div><div className="digash-listings-search"><Search size={15}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Поиск монет" /></div></header>
      <div className="digash-listings-table-head"><button className={sort === "coin" ? "active" : ""} onClick={() => setSort("coin")}>МОНЕТА / КОНТРАКТ ↕</button><button className={sort === "exchange" ? "active" : ""} onClick={() => setSort("exchange")}>БИРЖА ↕</button><button className={sort === "date" ? "active" : ""} onClick={() => setSort("date")}>ДАТА ↕</button></div>
      <div className="digash-list-empty"><Search size={22}/><strong>{query ? `Нет листингов по запросу «${query}»` : "Источник новых листингов не подключён"}</strong><span>FoWi не подставляет демонстрационные листинговые события вместо реальных анонсов бирж.</span></div>
    </section>
  </div>;
}

function compactUsd(value: number): string {
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(1)}B`;
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(value >= 10_000_000 ? 1 : 2)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(0)}K`;
  return `$${value.toFixed(0)}`;
}

function formatWallAge(value: number): string {
  if (value < 60_000) return `${Math.max(1, Math.round(value / 1000))}с`;
  const minutes = Math.floor(value / 60_000);
  return minutes >= 60 ? `${Math.floor(minutes / 60)}ч ${minutes % 60}м` : `${minutes}м`;
}

interface DensityBubble extends DensityWall {
  x: number;
  y: number;
  radius: number;
}

export function DensityMapPage({ tickers, onOpenDocs, onOpenScreener }: { tickers: MarketTicker[]; onOpenDocs: () => void; onOpenScreener: () => void }) {
  const [walls, setWalls] = useState<DensityWall[]>([]);
  const [connection, setConnection] = useState<DensityConnectionState>("connecting");
  const [minNotional, setMinNotional] = useState(100_000);
  const [maxDistance, setMaxDistance] = useState(2);
  const [side, setSide] = useState<"all" | "buy" | "sell">("all");
  const [query, setQuery] = useState("");
  const [showAllLevels, setShowAllLevels] = useState(false);
  const radarRef = useRef<BinanceDensityRadar | null>(null);
  if (!radarRef.current) radarRef.current = new BinanceDensityRadar();
  const radar = radarRef.current;

  // Keep the 60 most liquid contracts subscribed. Sorting the membership key avoids
  // reconnecting just because live 24h-volume ranks shuffle within the same set.
  const symbolKey = useMemo(() => tickers.slice(0, 60).map((ticker) => ticker.symbol).sort().join(","), [tickers]);
  const symbols = useMemo(() => symbolKey ? symbolKey.split(",") : [], [symbolKey]);

  useEffect(() => {
    if (!symbols.length) {
      setWalls([]);
      setConnection("connecting");
      return;
    }
    radar.start(symbols, setWalls, setConnection);
    return () => radar.stop();
  }, [radar, symbolKey]);

  const filteredWalls = useMemo(() => walls
    .filter((wall) => wall.notionalUsd >= minNotional && wall.distancePct <= maxDistance)
    .filter((wall) => side === "all" || wall.side === side)
    .filter((wall) => !query || wall.symbol.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => b.notionalUsd - a.notionalUsd), [walls, minNotional, maxDistance, side, query]);

  const bubbles = useMemo<DensityBubble[]>(() => {
    const candidates = filteredWalls.slice(0, showAllLevels ? 38 : 20);
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    return candidates.map((wall, index) => {
      const radius = 30 + Math.max(0, Math.min(1, wall.distancePct / maxDistance)) * 215;
      const angle = index * goldenAngle + (wall.side === "buy" ? 0.25 : Math.PI + 0.25);
      const notionalScale = Math.min(1, Math.max(0, Math.log10(Math.max(1, wall.notionalUsd / minNotional)) / 2.4));
      return {
        ...wall,
        x: 500 + Math.cos(angle) * radius,
        y: 300 + Math.sin(angle) * radius,
        radius: 14 + notionalScale * 13,
      };
    });
  }, [filteredWalls, maxDistance, minNotional, showAllLevels]);

  const connectionLabel = connection === "live" ? "СТАКАН В РЕАЛЬНОМ ВРЕМЕНИ" : connection === "reconnecting" ? "ПЕРЕПОДКЛЮЧЕНИЕ" : connection === "connecting" ? "ПОДКЛЮЧЕНИЕ К BINANCE" : "НЕТ ПОТОКА";
  const statusIcon = connection === "live" ? <Wifi size={13}/> : <WifiOff size={13}/>;
  const buyCount = filteredWalls.filter((wall) => wall.side === "buy").length;
  const sellCount = filteredWalls.length - buyCount;
  const totalUsd = filteredWalls.reduce((sum, wall) => sum + wall.notionalUsd, 0);

  return <div className="digash-secondary-page digash-density-page">
    <PageHeader badge="БЕСПЛАТНЫЙ ИНСТРУМЕНТ · BINANCE USD-M" title="Карта плотностей" description="Крупные видимые лимитные заявки в стакане. Расстояние от mid-price, размер стены и время наблюдения." />
    <section className="digash-density-workspace">
      <header className="digash-density-toolbar">
        <span><Activity size={15}/> РАДАР ЛИКВИДНОСТИ · {symbols.length} КОНТРАКТОВ</span>
        <span className={`digash-density-status ${connection}`}><i/>{statusIcon}{connectionLabel}</span>
      </header>
      <div className="digash-density-controls">
        <label><span>МИНИМАЛЬНЫЙ ОБЪЁМ</span><select value={minNotional} onChange={(event) => setMinNotional(Number(event.target.value))}><option value={25_000}>$25K</option><option value={50_000}>$50K</option><option value={100_000}>$100K</option><option value={250_000}>$250K</option><option value={400_000}>$400K</option><option value={1_000_000}>$1M</option></select></label>
        <label><span>ДИСТАНЦИЯ ОТ MID</span><select value={maxDistance} onChange={(event) => setMaxDistance(Number(event.target.value))}><option value={1}>1%</option><option value={2}>2%</option><option value={3}>3%</option><option value={5}>5%</option></select></label>
        <div className="digash-density-side-filter"><span>СТОРОНА</span><div><button className={side === "all" ? "active" : ""} onClick={() => setSide("all")}>Все</button><button className={side === "buy" ? "active buy" : "buy"} onClick={() => setSide("buy")}>BUY</button><button className={side === "sell" ? "active sell" : "sell"} onClick={() => setSide("sell")}>SELL</button></div></div>
        <label className="digash-density-search"><span>КОНТРАКТ</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Все монеты" /></label>
        <button className="digash-density-expand" onClick={() => setShowAllLevels((value) => !value)}><Layers size={14}/>{showAllLevels ? "Меньше пузырей" : "Больше пузырей"}</button>
      </div>
      <div className="digash-density-stats"><span><i className="buy"/> BUY <b>{buyCount}</b></span><span><i className="sell"/> SELL <b>{sellCount}</b></span><span>ПЛОТНОСТЕЙ <b>{filteredWalls.length}</b></span><span>ОБЪЁМ В ВЫБОРКЕ <b>{compactUsd(totalUsd)}</b></span><span className="digash-density-update"><RefreshCw size={11}/> 500 MS · TOP 20</span></div>
      <div className="digash-density-radar-shell">
        <svg className="digash-density-radar" viewBox="0 0 1000 600" role="img" aria-label="Круговая карта расстояния и размеров лимитных заявок">
          <defs>
            <radialGradient id="densityGlow"><stop offset="0%" stopColor="#211d31" stopOpacity=".72"/><stop offset="100%" stopColor="#08080a" stopOpacity=".05"/></radialGradient>
            <filter id="densityBubbleGlow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="7" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
          </defs>
          <rect x="0" y="0" width="1000" height="600" fill="#0b0b12"/>
          <circle cx="500" cy="300" r="250" fill="url(#densityGlow)"/>
          <g className="digash-radar-guides">
            <line x1="500" y1="45" x2="500" y2="555"/><line x1="245" y1="300" x2="755" y2="300"/>
            <line x1="320" y1="120" x2="680" y2="480"/><line x1="320" y1="480" x2="680" y2="120"/>
            <circle cx="500" cy="300" r={30 + 215 * Math.min(1, 1 / maxDistance)} className="inner-ring"/>
            <circle cx="500" cy="300" r={30 + 215 * Math.min(1, 2 / maxDistance)} className="outer-ring"/>
            <circle cx="500" cy="300" r="245" className="radar-boundary"/>
          </g>
          <g className="digash-radar-ring-labels"><text x="505" y={300 - 30 - 215 * Math.min(1, 1 / maxDistance) - 7}>1%</text><text x="505" y={300 - 30 - 215 * Math.min(1, 2 / maxDistance) - 7}>2%</text></g>
          <g className="digash-radar-axis-labels"><text x="510" y="38">ВЫШЕ MID</text><text x="510" y="578">НИЖЕ MID</text><text x="770" y="305">ДИСТАНЦИЯ →</text></g>
          <g className="digash-radar-center"><circle cx="500" cy="300" r="39"/><text x="500" y="296">MID PRICE</text><text x="500" y="313">ТОЧКА 0%</text></g>
          {bubbles.map((wall) => {
            const color = wall.side === "buy" ? "#0aaf76" : "#e13f59";
            const shortSymbol = wall.symbol.replace(/USDT$/, "");
            return <g key={wall.id} className={`digash-density-bubble ${wall.side}`}>
              <title>{`${wall.symbol} · ${wall.side.toUpperCase()} · ${compactUsd(wall.notionalUsd)} · ${wall.distancePct.toFixed(2)}% · наблюдается ${formatWallAge(wall.observedForMs)} · ${wall.price}`}</title>
              <circle cx={wall.x} cy={wall.y} r={wall.radius + 5} fill={color} opacity=".1" filter="url(#densityBubbleGlow)"/>
              <circle cx={wall.x} cy={wall.y} r={wall.radius} fill={color} fillOpacity=".19" stroke={color} strokeWidth="1.5"/>
              <text className="bubble-distance" x={wall.x} y={wall.y - wall.radius - 6}>{wall.distancePct.toFixed(2)}%</text>
              <text className="bubble-amount" x={wall.x} y={wall.y + 2}>{compactUsd(wall.notionalUsd)}</text>
              <text className="bubble-symbol" x={wall.x} y={wall.y + 15}>{shortSymbol}</text>
            </g>;
          })}
        </svg>
        {!bubbles.length && <div className="digash-density-no-data"><span><Filter size={22}/></span><strong>{connection === "live" ? "Нет плотностей по выбранным фильтрам" : "Ожидание данных стакана"}</strong><p>{connection === "live" ? "Снизь минимальный объём или увеличь дистанцию." : "Карта появится после первых обновлений публичного Binance Futures depth-потока."}</p></div>}
      </div>
      <footer className="digash-density-footer"><div><strong>Как читать карту</strong><span>В центре — mid-price. Кольца показывают расстояние. Размер пузыря зависит от суммы заявки.</span></div><div><strong>Точность данных</strong><span>Публичный partial book depth: top-20 BUY/SELL на 60 самых ликвидных контрактах. Возраст считается с момента первого наблюдения уровня в top-20.</span></div></footer>
    </section>
    <div className="digash-density-table-panel">
      <header><div><strong>Крупнейшие видимые плотности</strong><span>{filteredWalls.length} уровней после фильтров</span></div></header>
      <div className="digash-density-table-head"><span>КОНТРАКТ</span><span>СТОРОНА</span><span>ЦЕНА</span><span>ОБЪЁМ USD</span><span>ДИСТАНЦИЯ</span><span>НАБЛЮДАЕТСЯ</span></div>
      {filteredWalls.slice(0, 12).map((wall) => <div className="digash-density-table-row" key={wall.id}><strong>{wall.symbol.replace("USDT", "/USDT")}</strong><span className={wall.side}>{wall.side.toUpperCase()}</span><span>{wall.price.toLocaleString("en-US", { maximumFractionDigits: 8 })}</span><b>{compactUsd(wall.notionalUsd)}</b><span>{wall.distancePct.toFixed(2)}%</span><span>{formatWallAge(wall.observedForMs)}</span></div>)}
      {!filteredWalls.length && <div className="digash-density-table-empty">Данные появятся после обновления стакана.</div>}
    </div>
    <div className="digash-density-actions"><button className="digash-button primary" onClick={onOpenScreener}>Вернуться к графику</button><button className="digash-text-link" onClick={onOpenDocs}>Методика и ограничения</button></div>
  </div>;
}

export function UpdatesPage() {
  const [expanded, setExpanded] = useState<string[]>([]);
  const toggle = (title: string) => setExpanded((current) => current.includes(title) ? current.filter((value) => value !== title) : [...current, title]);
  const updates = [
    { date: "09 ДЕКАБРЯ 2026", tag: "ИНТЕРФЕЙС", title: "Полноразмерный график и панели в стиле Digash", text: "Одно большое рабочее полотно, компактная таблица монет, отдельные панели объёма и RSI, настраиваемые колонки и слои." },
    { date: "09 ДЕКАБРЯ 2026", tag: "ГРАФИК", title: "Профиль объёма видимого диапазона", text: "Добавлена приближённая оценка OHLCV с POC и value area. Профиль пересчитывается при изменении видимого диапазона." },
    { date: "09 ДЕКАБРЯ 2026", tag: "БРЕНД", title: "Новый знак FoWi", text: "Змея-уроборос с центральным глазом стала основным знаком интерфейса." },
  ];
  return <div className="digash-secondary-page digash-updates-page"><PageHeader badge="ОБНОВЛЕНИЯ" title="Обновления FoWi" description="Изменения платформы — новые инструменты, улучшения и подсказки."/><div className="digash-updates-section-label"><i/>ГЛАВНОЕ</div><div className="digash-updates-list">{updates.map((item,index)=><article className="digash-update-card" key={item.title}><div className={`digash-update-visual visual-${index}`}><div className="digash-update-brand"><img src="/fowi-ouroboros-logo.webp" alt="FoWi"/><strong>FoWi</strong><span className="digash-new-pill">НОВОЕ</span></div><div className="digash-update-visual-title">{item.tag}<h2>{item.title}</h2></div><div className="digash-update-visual-bottom"><span>MARKET STRUCTURE</span><span>MARKET LAB</span></div></div><div className="digash-update-copy"><time>{item.date}</time><h2>{item.title}</h2><p>{item.text}</p><button onClick={() => toggle(item.title)}>{expanded.includes(item.title) ? "Скрыть" : "Подробнее"} <ArrowRight size={14}/></button>{expanded.includes(item.title) && <div className="digash-update-expanded">{item.text} Эти изменения входят в текущую рабочую версию FoWi.</div>}</div></article>)}</div></div>;
}

export function WorkspaceConstructorPage({ onApply }: { onApply: (layout: number, preset: string) => void }) {
  const [selected, setSelected] = useState(1);
  const [preset, setPreset] = useState("Market Structure");
  return <div className="digash-secondary-page"><PageHeader badge="РАБОЧЕЕ ПРОСТРАНСТВО" title="Конструктор" description="Выберите расположение графиков и рабочий шаблон."/><div className="digash-constructor-panel"><h2>Расположение графиков</h2><div className="digash-constructor-layouts">{[1,2,4].map((count)=><button key={count} className={selected===count?"active":""} onClick={()=>setSelected(count)}><span className={`digash-layout-preview layout-${count}`}><i/><i/><i/><i/></span><strong>{count} {count===1?"график":count===2?"графика":"графика"}</strong></button>)}</div><h2>Шаблон</h2><select value={preset} onChange={(event)=>setPreset(event.target.value)}><option>Market Structure</option><option>Scalping 1m–5m</option><option>Intraday 15m–1h</option><option>Higher Timeframes</option></select><button className="digash-button primary" onClick={()=>onApply(selected,preset)}>Применить рабочее пространство</button></div></div>;
}

export function DocsPage() {
  return <div className="digash-secondary-page"><PageHeader badge="СПРАВКА" title="Документация FoWi" description="Как пользоваться графиком, уровнями, индикаторами и лентой формаций."/><div className="digash-docs-grid"><article><CandlestickChart size={20}/><strong>График</strong><span>Таймфреймы, свечная история, видимый диапазон и масштаб.</span></article><article><Layers size={20}/><strong>Слои</strong><span>Уровни и наклонки отключены по умолчанию и включаются отдельно.</span></article><article><Activity size={20}/><strong>Индикаторы</strong><span>RSI, объём и оценочный профиль OHLCV. OI, ликвидации и depth ожидают источников.</span></article><article><Bell size={20}/><strong>Оповещения</strong><span>Список наблюдения локален; доставка и серверные ценовые триггеры ещё не подключены.</span></article></div></div>;
}
