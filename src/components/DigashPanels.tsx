import { useMemo, useState } from "react";
import { Activity, CandlestickChart, ChartNoAxesCombined, ChevronDown, CircleHelp, Droplets, Gauge, Layers, Search, X } from "lucide-react";
import type { ChartAppearance, StructureSettings } from "../types";

interface ChartAppearanceModalProps {
  appearance: ChartAppearance;
  onClose: () => void;
  onSave: (appearance: ChartAppearance) => void;
  onReset: () => void;
}


export function ChartAppearanceModal({ appearance, onClose, onSave, onReset }: ChartAppearanceModalProps) {
  const [tab, setTab] = useState<"instrument" | "chart">("instrument");
  const [draft, setDraft] = useState<ChartAppearance>(appearance);
  const patch = (value: Partial<ChartAppearance>) => setDraft((current) => ({ ...current, ...value }));

  return (
    <div className="digash-modal-backdrop" onMouseDown={onClose}>
      <section className="digash-chart-settings-modal" role="dialog" aria-modal="true" aria-label="Оформление графика" onMouseDown={(event) => event.stopPropagation()}>
        <header className="digash-modal-header"><h2>Оформление графика</h2><button className="digash-close-button" onClick={onClose} aria-label="Закрыть"><X size={19} /></button></header>
        <div className="digash-settings-layout">
          <div className="digash-settings-controls">
            <div className="digash-tabs digash-tabs-left">
              <button className={tab === "instrument" ? "active" : ""} onClick={() => setTab("instrument")}>Инструмент</button>
              <button className={tab === "chart" ? "active" : ""} onClick={() => setTab("chart")}>График</button>
            </div>
            {tab === "instrument" ? (
              <div className="digash-form-scroll">
                <section className="digash-form-group">
                  <div className="digash-form-group-title"><CandlestickChart size={15} /> Тело свечи</div>
                  <div className="digash-form-row"><label>Тип графика</label><select value="candles" disabled><option value="candles">Классические свечи</option></select></div>
                  <div className="digash-form-row"><label>Тело свечи · рост / падение</label><div className="digash-color-pair"><input aria-label="Цвет растущей свечи" type="color" value={draft.upColor} onChange={(event) => patch({ upColor: event.target.value })} /><input aria-label="Цвет падающей свечи" type="color" value={draft.downColor} onChange={(event) => patch({ downColor: event.target.value })} /></div></div>
                  <div className="digash-form-row"><label>Тень свечи · рост / падение</label><div className="digash-color-pair"><input aria-label="Цвет тени растущей свечи" type="color" value={draft.wickUpColor} onChange={(event) => patch({ wickUpColor: event.target.value })} /><input aria-label="Цвет тени падающей свечи" type="color" value={draft.wickDownColor} onChange={(event) => patch({ wickDownColor: event.target.value })} /></div></div>
                </section>
                <section className="digash-form-group">
                  <div className="digash-form-group-title"><Activity size={15} /> Объём</div>
                  <div className="digash-form-row"><label>Объём</label><input type="checkbox" checked={draft.showVolume} onChange={(event) => patch({ showVolume: event.target.checked })} /></div>
                  <div className="digash-form-row"><label>Цвет объёма · рост / падение</label><div className="digash-color-pair"><input type="color" value={draft.upColor} onChange={(event) => patch({ upColor: event.target.value })} /><input type="color" value={draft.downColor} onChange={(event) => patch({ downColor: event.target.value })} /></div></div>
                </section>
              </div>
            ) : (
              <div className="digash-form-scroll">
                <section className="digash-form-group">
                  <div className="digash-form-group-title"><ChartNoAxesCombined size={15} /> Фон</div>
                  <div className="digash-form-row"><label>Фон графика</label><input type="color" value={draft.background} onChange={(event) => patch({ background: event.target.value })} /></div>
                  <div className="digash-form-row"><label>Показывать сетку</label><input type="checkbox" checked={draft.showGrid} onChange={(event) => patch({ showGrid: event.target.checked })} /></div>
                  <div className="digash-form-row"><label>Цвет сетки</label><input type="color" value={draft.gridColor} onChange={(event) => patch({ gridColor: event.target.value })} /></div>
                </section>
                <section className="digash-form-group">
                  <div className="digash-form-group-title"><Layers size={15} /> Линии</div>
                  <div className="digash-form-row"><label>Горизонтальные уровни</label><input type="color" value={draft.horizontalLevelColor} onChange={(event) => patch({ horizontalLevelColor: event.target.value })} /></div>
                  <div className="digash-form-row"><label>Трендовые уровни · рост</label><input type="color" value={draft.trendUpColor} onChange={(event) => patch({ trendUpColor: event.target.value })} /></div>
                  <div className="digash-form-row"><label>Трендовые уровни · падение</label><input type="color" value={draft.trendDownColor} onChange={(event) => patch({ trendDownColor: event.target.value })} /></div>
                </section>
                <section className="digash-form-group">
                  <div className="digash-form-group-title"><Gauge size={15} /> График</div>
                  <div className="digash-form-row"><label>Тип шкалы</label><select value={draft.scaleMode} onChange={(event) => patch({ scaleMode: event.target.value as ChartAppearance["scaleMode"] })}><option value="normal">Обычный</option><option value="logarithmic">Логарифмический</option></select></div>
                </section>
              </div>
            )}
          </div>
          <div className="digash-settings-preview">
            <div className="digash-preview-label">ОФОРМЛЕНИЕ ГРАФИКА</div>
            <div className="digash-preview-chart" style={{ background: draft.background, backgroundImage: draft.showGrid ? `linear-gradient(${draft.gridColor} 1px, transparent 1px), linear-gradient(90deg, ${draft.gridColor} 1px, transparent 1px)` : "none" }}>
              <div className="digash-preview-symbol">BTC/USDT · 5m</div>
              <svg viewBox="0 0 560 390" preserveAspectRatio="none" aria-hidden="true">
                {[[70,210,35,65],[110,185,28,58],[150,200,30,54],[190,140,26,52],[230,160,20,45],[270,112,22,47],[310,125,23,49],[350,91,19,44],[390,58,18,42],[430,77,18,46],[470,38,18,40]].map(([x,y,w,h],index)=><g key={x} stroke={index%4===0?draft.downColor:draft.upColor} fill={index%4===0?draft.downColor:draft.upColor}><path d={`M${x+w/2} ${y-25}V${y+h+22}`} strokeWidth="1.5"/><rect x={x} y={y} width={w} height={h} rx="1"/></g>)}
                <line x1="0" y1="250" x2="560" y2="250" stroke={draft.horizontalLevelColor} strokeWidth="1.5" strokeDasharray="7 6"/>
              </svg>
              {draft.showVolume && <div className="digash-preview-volume">{Array.from({length:18},(_,i)=><i key={i} style={{height: `${15+(i*17)%40}px`,background:i%4===0?draft.downColor:draft.upColor}} />)}</div>}
            </div>
          </div>
        </div>
        <footer className="digash-modal-footer"><button className="digash-button" onClick={() => { onReset(); onClose(); }}>Сбросить настройки</button><span /><button className="digash-button" onClick={onClose}>Отмена</button><button className="digash-button primary" onClick={() => onSave(draft)}>Сохранить</button></footer>
      </section>
    </div>
  );
}

const indicatorItems = [
  { id: "trades", title: "Мои сделки", description: "Показывает состояние слоя истории сделок. История появится после подключения или импорта.", available: true, icon: "◈" },
  { id: "technical", title: "Технические данные по монете", description: "Объём, волатильность, корреляция и изменение цены за выбранный период.", available: true, icon: "◉" },
  { id: "oi", title: "Открытый интерес (OI)", description: "Общее количество открытых деривативных контрактов.", available: false, icon: "◌" },
  { id: "rsi", title: "Индекс относительной силы (RSI)", description: "RSI определяет силу движения и вероятность его разворота.", available: true, icon: "⌁" },
  { id: "adx", title: "Средний направленный индекс (ADX)", description: "Показывает силу текущего направления движения цены.", available: false, icon: "⌇" },
  { id: "atr", title: "Средний истинный диапазон (ATR)", description: "Оценивает волатильность с учётом разрывов в движении цены.", available: false, icon: "⌖" },
  { id: "alerts", title: "Оповещения", description: "Показывает активные ценовые уведомления и быстрый переход к их настройке.", available: true, icon: "♧" },
  { id: "liquidations", title: "Ликвидации", description: "Пузырьки принудительных закрытий по публичному потоку Binance USD-M. Поток показывает крупнейший снимок по символу за интервал 1 секунду.", available: true, icon: "◉" },
  { id: "sessions", title: "Торговые сессии", description: "Временные зоны основных торговых сессий.", available: false, icon: "◷" },
  { id: "volume-profile", title: "Профиль объёма видимого диапазона", description: "Приближённое распределение свечного объёма по ценовым диапазонам видимой области (OHLCV).", available: true, icon: "▤" },
  { id: "sma", title: "Простая скользящая средняя (SMA)", description: "Среднее значение цены за выбранный период.", available: false, icon: "∿" },
  { id: "ema", title: "Экспоненциальная скользящая средняя (EMA)", description: "Скользящая средняя с повышенным весом последних свечей.", available: false, icon: "∽" },
  { id: "bollinger", title: "Полосы Боллинджера", description: "Канал волатильности вокруг скользящей средней.", available: false, icon: "◎" },
];

export function IndicatorCatalogModal({ active, onToggle, onClose }: { active: string[]; onToggle: (id: string) => void; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => indicatorItems.filter((item) => (item.title + " " + item.description).toLowerCase().includes(query.toLowerCase())), [query]);
  return (
    <div className="digash-modal-backdrop" onMouseDown={onClose}>
      <section className="digash-indicator-modal" role="dialog" aria-modal="true" aria-label="Индикаторы" onMouseDown={(event) => event.stopPropagation()}>
        <header className="digash-modal-header"><h2>Индикаторы</h2><button className="digash-close-button" onClick={onClose} aria-label="Закрыть"><X size={19} /></button></header>
        <div className="digash-indicator-search"><Search size={16} /><input autoFocus placeholder="Поиск индикаторов" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
        <div className="digash-indicator-list">
          {filtered.map((item) => {
            const selected = active.includes(item.id);
            return <button key={item.id} className={`digash-indicator-card ${selected ? "selected" : ""} ${!item.available ? "unavailable" : ""}`} onClick={() => item.available && onToggle(item.id)} title={item.available ? "Переключить индикатор" : "Источник данных ещё не подключён"}>
              <span className="digash-indicator-icon">{item.icon}</span>
              <span className="digash-indicator-copy"><strong>{item.title}</strong><em>{item.description}</em>{!item.available && <small>Источник данных пока не подключён</small>}</span>
              <span className={`digash-indicator-state ${selected ? "active" : ""}`}>{selected ? "✓" : item.available ? "+" : "—"}</span>
            </button>;
          })}
          {!filtered.length && <div className="digash-empty-state">Индикаторы не найдены</div>}
        </div>
      </section>
    </div>
  );
}

const columnGroups = [
  { id: "other", title: "Другое", options: [
    { id: "alerts", title: "Монеты с оповещениями" },
    { id: "favorites", title: "Избранные" },
  ] },
  { id: "volume", title: "Объём ($)", options: [{ id: "volume", title: "Объём 24ч" }] },
  { id: "spikes", title: "Всплеск объёмов", options: [{ id: "volumeSpike", title: "Всплеск объёма", disabled: true }] },
  { id: "change", title: "Изменение цены (%)", options: [{ id: "change", title: "Цена 24ч" }] },
  { id: "correlation", title: "Корреляций к BTC (%)", options: [{ id: "correlation", title: "Корреляция 24ч" }] },
  { id: "volatility", title: "Волатильность", options: [{ id: "volatility", title: "Волатильность 24ч" }] },
  { id: "trades", title: "Сделки", options: [{ id: "trades", title: "Сделки 24ч", disabled: true }] },
];

function ColumnMultiSelect({ title, options, selected, onToggle }: {
  title: string;
  options: Array<{ id: string; title: string; disabled?: boolean }>;
  selected: string[];
  onToggle: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="digash-column-group">
      <h3>{title}</h3>
      <div className="digash-column-select-row">
        <div className="digash-column-selected">
          {selected.length ? selected.map((id) => {
            const item = options.find((option) => option.id === id);
            return item ? <span className="digash-column-chip" key={id}>{item.title}<button title={`Убрать ${item.title}`} onClick={() => onToggle(id)}><X size={12} /></button></span> : null;
          }) : <span className="digash-column-placeholder">Выберите колонки</span>}
        </div>
        <button className={`digash-column-dropdown ${open ? "active" : ""}`} aria-label={`Выбрать колонки: ${title}`} onClick={() => setOpen(!open)}><ChevronDown size={17} /></button>
        {open && <div className="digash-column-options">{options.map((item) => <button key={item.id} disabled={item.disabled} className={selected.includes(item.id) ? "selected" : ""} onClick={() => !item.disabled && onToggle(item.id)}><span>{item.title}</span><span>{selected.includes(item.id) ? "✓" : item.disabled ? "—" : "+"}</span></button>)}</div>}
      </div>
    </div>
  );
}

interface WatchlistSettingsDrawerProps {
  columns: string[];
  onColumnsChange: (columns: string[]) => void;
  chartHistory: number;
  onChartHistoryChange: (value: number) => void;
  chartOffset: number;
  onChartOffsetChange: (value: number) => void;
  settings: StructureSettings;
  onSettingsChange: (patch: Partial<StructureSettings>) => void;
  levelsEnabled: boolean;
  onLevelsEnabledChange: (value: boolean) => void;
  trendlinesEnabled: boolean;
  onTrendlinesEnabledChange: (value: boolean) => void;
  filters: { blacklist: string; onlyFavorites: boolean; onlyActive: boolean; showHints: boolean };
  onFiltersChange: (filters: { blacklist: string; onlyFavorites: boolean; onlyActive: boolean; showHints: boolean }) => void;
  dailyHighLow: boolean;
  onDailyHighLowChange: (value: boolean) => void;
  densityVisible: boolean;
  densityWidget: boolean;
  source: string;
  onSourceChange: (value: string) => void;
  onClose: () => void;
}

export function WatchlistSettingsDrawer(props: WatchlistSettingsDrawerProps) {
  const [tab, setTab] = useState<"columns" | "filters" | "levels" | "densities" | "trendlines">("columns");
  const [blacklistDraft, setBlacklistDraft] = useState("");
  const toggleColumn = (id: string) => props.onColumnsChange(props.columns.includes(id) ? props.columns.filter((item) => item !== id) : [...props.columns, id]);
  const tabs: Array<{ id: typeof tab; title: string }> = [
    { id: "columns", title: "Колонки" }, { id: "filters", title: "Фильтры" }, { id: "levels", title: "Уровни" }, { id: "densities", title: "Плотности" }, { id: "trendlines", title: "Наклонки" },
  ];
  return (
    <div className="digash-drawer-backdrop" onMouseDown={props.onClose}>
      <aside className="digash-watch-settings-drawer" role="dialog" aria-modal="true" aria-label="Настройки списка монет" onMouseDown={(event) => event.stopPropagation()}>
        <header className="digash-tabs digash-drawer-tabs">
          {tabs.map((item) => <button key={item.id} className={tab === item.id ? "active" : ""} onClick={() => setTab(item.id)}>{item.title}</button>)}
          <button className="digash-close-button" onClick={props.onClose} aria-label="Закрыть"><X size={18} /></button>
        </header>
        <div className="digash-drawer-scroll">
          {tab === "columns" && <>
            <div className="digash-drawer-heading"><h2>Колонки <CircleHelp size={15} /></h2><button onClick={() => props.onColumnsChange(["alerts", "favorites", "volume", "change", "volatility"])}>Сбросить колонки</button></div>
            <p className="digash-free-note">Все настройки колонок доступны бесплатно в FoWi.</p>
            <div className="digash-column-groups">{columnGroups.map((group) => <ColumnMultiSelect key={group.id} title={group.title} options={group.options} selected={props.columns.filter((id) => group.options.some((option) => option.id === id))} onToggle={toggleColumn} />)}</div>
          </>}
          {tab === "filters" && <>
            <div className="digash-drawer-heading"><h2>Фильтры <CircleHelp size={15} /></h2><button onClick={() => { props.onFiltersChange({ blacklist: "", onlyFavorites: false, onlyActive: false, showHints: false }); setBlacklistDraft(""); }}>Сбросить все фильтры</button></div>
            <p className="digash-free-note">Все фильтры доступны бесплатно в FoWi.</p>
            <div className="digash-setting-section digash-filter-section"><div className="digash-form-group-title"><X size={14} /> ЧЁРНЫЙ СПИСОК</div><div className="digash-filter-add-row"><input value={blacklistDraft} onChange={(event) => setBlacklistDraft(event.target.value)} placeholder="Добавить монету" /><button onClick={() => { const items = blacklistDraft.split(/[\s,;]+/).map((value) => value.trim().toUpperCase()).filter(Boolean); if (items.length) props.onFiltersChange({ ...props.filters, blacklist: [...new Set([...props.filters.blacklist.split(/[\s,;]+/).filter(Boolean), ...items])].join(", ") }); setBlacklistDraft(""); }}>Вставить</button></div>{props.filters.blacklist && <div className="digash-filter-chips">{props.filters.blacklist.split(/[\s,;]+/).filter(Boolean).map((value) => <span key={value}>{value}<button onClick={() => props.onFiltersChange({ ...props.filters, blacklist: props.filters.blacklist.split(/[\s,;]+/).filter((item) => item && item.toUpperCase() !== value.toUpperCase()).join(", ") })}><X size={12}/></button></span>)}</div>}</div>
            <div className="digash-setting-section digash-filter-section"><div className="digash-form-group-title"><Activity size={14} /> АКТИВНОСТЬ</div><label className="digash-toggle-row"><span>Показывать только активные монеты</span><input type="checkbox" checked={props.filters.onlyActive} onChange={(event) => props.onFiltersChange({ ...props.filters, onlyActive: event.target.checked })} /></label><label className="digash-toggle-row"><span>Показывать подсказки для активных монет</span><input type="checkbox" checked={props.filters.showHints} onChange={(event) => props.onFiltersChange({ ...props.filters, showHints: event.target.checked })} /></label></div>
            <div className="digash-setting-section digash-filter-section"><div className="digash-form-group-title"><X size={14} /> ИСКЛЮЧИТЬ БИРЖИ</div><div className="digash-exchange-checkbox-grid">{["Binance Spot", "Binance Spot - Futures", "Binance Spot + Futures", "Bybit Spot", "Bybit Futures", "Bitget Futures", "Bitget Spot", "Gate Futures"].map((exchange) => <label key={exchange} title="Этот источник не подключён к текущему потоку FoWi"><input type="checkbox" disabled/><span className="digash-exchange-logo">✦</span>{exchange}</label>)}</div><p className="digash-muted-copy">Сейчас доступен Binance USD-M Futures. Остальные источники появятся после подключения соответствующих потоков.</p></div>
          </>}
          {tab === "levels" && <>
            <div className="digash-drawer-heading"><h2>Уровни <CircleHelp size={15} /></h2><button onClick={() => { props.onChartHistoryChange(2000); props.onChartOffsetChange(50); props.onSettingsChange({ lookbackBars: 240, pivotLeftBars: 3, pivotRightBars: 3, minimumTouches: 2, toleranceAtr: 0.35, levelsPerSide: 4, visualLevelMode: "fowi-atr", digashLevelPeriod: 20, digashLevelTolerancePercent: 0.5, digashLevelMinimumTouches: 0, digashLevelMinimumAgeHours: 0, digashLevelHistoryBars: 400, trendlinePeriod: 20, trendlineHistoryBars: 400 }); props.onLevelsEnabledChange(false); }}>Сбросить настройки уровней</button></div>
            <p className="digash-free-note">Настройки структуры открыты без ограничений.</p>
            <div className="digash-setting-section"><h3>Настройки графика</h3><div className="digash-number-grid"><label>Количество свечей на графике<input type="number" min="100" max="2500" step="100" value={props.chartHistory} onChange={(event) => props.onChartHistoryChange(Number(event.target.value))} /></label><label>Отступ графика (свечей)<input type="number" min="0" max="200" step="5" value={props.chartOffset} onChange={(event) => props.onChartOffsetChange(Number(event.target.value))} /></label></div></div>
            <div className="digash-setting-section"><h3>Показывать горизонтальные уровни</h3><div className="digash-number-grid"><label className="digash-toggle-row"><span>Автоматические уровни</span><input type="checkbox" checked={props.levelsEnabled} onChange={(event) => props.onLevelsEnabledChange(event.target.checked)} /></label><label className="digash-toggle-row"><span>Дневные лои и хаи</span><input type="checkbox" checked={props.dailyHighLow} onChange={(event) => props.onDailyHighLowChange(event.target.checked)} /></label><label>Алгоритм визуальных уровней<select value={props.settings.visualLevelMode} onChange={(event) => props.onSettingsChange({ visualLevelMode: event.target.value as StructureSettings["visualLevelMode"] })}><option value="fowi-atr">FoWi · ATR-кластеры</option><option value="digash">Digash · локальные экстремумы</option></select></label></div></div>
            {props.settings.visualLevelMode === "digash" ? <div className="digash-setting-section"><h3>Digash-style · параметры</h3><div className="digash-number-grid"><label>Радиус поиска (свечей в каждую сторону)<select value={props.settings.digashLevelPeriod} onChange={(event) => props.onSettingsChange({ digashLevelPeriod: Number(event.target.value) })}>{[10,15,20,25,30,40,50,60,80].map((value) => <option key={value} value={value}>{value} + {value}</option>)}</select></label><label>Допуск между экстремумами (%)<input type="number" min="0.05" max="5" step="0.05" value={props.settings.digashLevelTolerancePercent} onChange={(event) => props.onSettingsChange({ digashLevelTolerancePercent: Number(event.target.value) })} /></label><label>Минимум соседних касаний<select value={props.settings.digashLevelMinimumTouches} onChange={(event) => props.onSettingsChange({ digashLevelMinimumTouches: Number(event.target.value) })}><option value={0}>0 · показывать одиночные</option><option value={1}>1</option><option value={2}>2</option><option value={3}>3</option><option value={4}>4</option><option value={5}>5</option></select></label><label>История поиска уровней (свечей)<select value={props.settings.digashLevelHistoryBars} onChange={(event) => props.onSettingsChange({ digashLevelHistoryBars: Number(event.target.value) })}>{[200,400,600,800,1000].map((value) => <option key={value} value={value}>{value}</option>)}</select></label><label>Минимальный возраст уровня (часы)<input type="number" min="0" max="1000" step="0.1" value={props.settings.digashLevelMinimumAgeHours} onChange={(event) => props.onSettingsChange({ digashLevelMinimumAgeHours: Number(event.target.value) })} /></label></div><p className="digash-muted-copy">Сохраняются точные цены фитилей. Более поздний экстремум, превысивший прежний хай или лой, снимает старый уровень. Режим влияет только на отображение, не меняет ATR-детекторы формаций.</p></div> : <div className="digash-setting-section"><h3>FoWi · параметры ATR-движка</h3><div className="digash-number-grid"><label>История расчёта (свечей)<select value={props.settings.lookbackBars} onChange={(event) => props.onSettingsChange({ lookbackBars: Number(event.target.value) })}><option value={120}>120</option><option value={240}>240</option><option value={360}>360</option><option value={600}>600</option><option value={800}>800</option></select></label><label>Подтверждённые касания<select value={props.settings.minimumTouches} onChange={(event) => props.onSettingsChange({ minimumTouches: Number(event.target.value) })}><option value={2}>2</option><option value={3}>3</option><option value={4}>4</option><option value={5}>5</option></select></label><label>Допуск кластеризации (ATR)<input type="number" min="0.1" max="1.2" step="0.05" value={props.settings.toleranceAtr} onChange={(event) => props.onSettingsChange({ toleranceAtr: Number(event.target.value) })} /></label><label>Уровней на сторону<select value={props.settings.levelsPerSide} onChange={(event) => props.onSettingsChange({ levelsPerSide: Number(event.target.value) })}><option value={2}>2</option><option value={4}>4</option><option value={6}>6</option><option value={8}>8</option></select></label></div></div>}
            <div className="digash-setting-section"><h3>Таймфреймы</h3><p className="digash-muted-copy">Межтаймфреймовые уровни появятся после подключения MTF-расчёта.</p><div className="digash-disabled-chips">1m · 5m · 15m · 1h · 4h · 1d</div></div>
          </>}
          {tab === "densities" && <>
            <div className="digash-drawer-heading"><h2>Плотности <CircleHelp size={15} /></h2><button disabled title="Параметры будут доступны после подключения данных стакана">Сбросить настройки плотностей</button></div>
            <p className="digash-free-note">Карта плотностей будет бесплатным инструментом FoWi после подключения биржевого стакана.</p>
            <div className="digash-setting-section digash-filter-section"><div className="digash-form-group-title"><Activity size={14} /> ОТОБРАЖЕНИЕ</div><div className="digash-number-grid"><label className="digash-toggle-row"><span>Показывать плотности на графике</span><input type="checkbox" checked={props.densityVisible} disabled /></label><label className="digash-toggle-row"><span>Показывать виджет с плотностями</span><input type="checkbox" checked={props.densityWidget} disabled /></label></div></div>
            <div className="digash-setting-section digash-filter-section"><div className="digash-form-group-title"><Gauge size={14} /> ПАРАМЕТРЫ ФИЛЬТРАЦИИ</div><div className="digash-number-grid"><label>Объём плотности ($)<input disabled value="50K" readOnly /></label><label>Расстояние до плотности (%)<div className="digash-stepper"><button disabled>−</button><input disabled value="—" readOnly/><button disabled>+</button></div></label><label>Время жизни плотности в стакане (мин.)<div className="digash-stepper"><button disabled>−</button><input disabled value="—" readOnly/><button disabled>+</button></div></label><label>Время исчезновения (минуты)<div className="digash-stepper"><button disabled>−</button><input disabled value="—" readOnly/><button disabled>+</button></div></label></div></div>
            <button className="digash-column-settings-link" onClick={() => setTab("columns")}><span className="digash-column-settings-icon">▦</span><span><strong>Настройки колонок</strong><small>Этот блок относится к панели с плотностями</small></span><ChevronDown size={16}/></button>
            <div className="digash-data-note"><Droplets size={18} /><div><strong>Источник данных стакана не подключён</strong><span>Плотности и время жизни лимитных заявок станут доступны после подключения биржевого depth-потока. Пустые данные не подменяются примерными значениями.</span></div></div>
          </>}
          {tab === "trendlines" && <>
            <div className="digash-drawer-heading"><h2>Наклонки <CircleHelp size={15} /></h2><button onClick={() => { props.onTrendlinesEnabledChange(false); props.onSourceChange("High/Low"); props.onSettingsChange({ trendlinePeriod: 20, trendlineHistoryBars: 400 }); }}>Сбросить настройки наклонок</button></div>
            <p className="digash-free-note">Параметры наклонок доступны бесплатно.</p>
            <div className="digash-setting-section digash-filter-section"><div className="digash-form-group-title"><Activity size={14}/> ОТОБРАЖЕНИЕ</div><label className="digash-toggle-row"><span>Показывать трендовые уровни</span><input type="checkbox" checked={props.trendlinesEnabled} onChange={(event) => props.onTrendlinesEnabledChange(event.target.checked)} /></label></div>
            <div className="digash-setting-section"><h3>Параметры</h3><label className="digash-number-row"><span>История поиска трендовых линий</span><select value={props.settings.trendlineHistoryBars} onChange={(event) => props.onSettingsChange({ trendlineHistoryBars: Number(event.target.value) })}>{[200,400,600,800,1000].map((value) => <option key={value} value={value}>{value} свечей</option>)}</select></label><label className="digash-number-row"><span>Радиус подтверждения pivot (свечей)</span><select value={props.settings.trendlinePeriod} onChange={(event) => props.onSettingsChange({ trendlinePeriod: Number(event.target.value) })}>{[10,15,20,25,30,40,50,60,80].map((value) => <option key={value} value={value}>{value} + {value}</option>)}</select></label><label className="digash-number-row"><span>Источник данных</span><select value={props.source} onChange={(event) => props.onSourceChange(event.target.value)}><option>High/Low</option><option disabled>Open/Close · скоро</option></select></label><p className="digash-muted-copy">Линия строится по трём последовательным pivot-точкам и отбрасывается, если фитиль свечи прошивает её сильнее допуска текущего таймфрейма.</p></div>
          </>}
        </div>
        <footer className="digash-drawer-footer"><span>Изменения применяются сразу</span><button className="digash-button primary" onClick={props.onClose}>Готово</button></footer>
      </aside>
    </div>
  );
}
