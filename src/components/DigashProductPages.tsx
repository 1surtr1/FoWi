import { useState } from "react";
import {
  Activity, ArrowRight, Bell, CandlestickChart, Layers, Megaphone, Search, Send,
  Volume2, X,
} from "lucide-react";

function PageHeader({ badge, title, description }: { badge: string; title: string; description: string }) {
  return <header className="digash-page-hero"><span className="digash-page-badge"><i />{badge}</span><h1>{title}</h1><p>{description}</p></header>;
}

function SettingsPanel({ title, icon, children, className = "" }: { title: string; icon: React.ReactNode; children: React.ReactNode; className?: string }) {
  return <section className={`digash-notification-panel ${className}`}><header>{icon}<strong>{title}</strong></header><div className="digash-notification-panel-body">{children}</div></section>;
}

function SettingToggle({ label, checked, onChange, disabled = false, hint }: { label: string; checked: boolean; onChange?: (checked: boolean) => void; disabled?: boolean; hint?: string }) {
  return <label className={`digash-notification-toggle ${disabled ? "disabled" : ""}`}><span>{label}{hint && <small>{hint}</small>}</span><input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange?.(event.target.checked)} /></label>;
}

export function NotificationsSettingsPage({ alertSymbols, onRemoveSymbol, onAddSymbol }: { alertSymbols: Set<string>; onRemoveSymbol: (symbol: string) => void; onAddSymbol: () => void }) {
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

export function DensityMapPage({ onOpenDocs, onOpenScreener }: { onOpenDocs: () => void; onOpenScreener: () => void }) {
  return <div className="digash-secondary-page digash-density-page">
    <PageHeader badge="БЕСПЛАТНЫЙ ИНСТРУМЕНТ · В РАЗРАБОТКЕ" title="Карта плотностей" description="Лимитные заявки, крупные уровни ликвидности и их реакция на движение цены." />
    <section className="digash-density-workspace">
      <header className="digash-density-toolbar"><span><Activity size={15}/> ГЛУБИНА РЫНКА</span><span className="digash-density-status"><i/> ОЖИДАЕТ ПОДКЛЮЧЕНИЯ DATA STREAM</span></header>
      <div className="digash-density-empty-plot">
        <div className="digash-density-grid-lines"><i/><i/><i/><i/><i/><i/></div>
        <div className="digash-density-placeholder"><span><Layers size={25}/></span><strong>Карта появится здесь</strong><p>FoWi будет получать публичную глубину стакана Binance USD-M и строить тепловую карту реальных лимитных объёмов. Без подписки и платных ограничений.</p><small>Пока поток стакана не подключён — никаких вымышленных плотностей.</small></div>
        <div className="digash-density-axis">ЦЕНА · USDT <span>ВРЕМЯ →</span></div>
      </div>
      <footer className="digash-density-footer"><div><strong>Планируемые слои</strong><span>Bid / Ask · Возраст заявки · Объём уровня · Снятие / исполнение</span></div><div><strong>Источник</strong><span>Binance USD-M public depth stream</span></div></footer>
    </section>
    <div className="digash-density-actions"><button className="digash-button primary" onClick={onOpenScreener}>Вернуться к графику</button><button className="digash-text-link" onClick={onOpenDocs}>Как будет работать карта</button></div>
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
