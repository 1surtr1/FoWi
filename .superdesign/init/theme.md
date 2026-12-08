# Theme tokens

## Compact token summary

- Mode: dark only (`color-scheme: dark`).
- Background: `#08090c`; base panel: `#11131a`; secondary panel: `#151821`; raised surface: `#1b1f29`; hover: `#202532`.
- Borders: `#252a35` and `rgba(255,255,255,.065)`.
- Text: `#e8eaf0`; muted: `#8b93a3`; secondary muted: `#626b7a`.
- Brand/interactive accent: muted violet `#947cf0`; translucent accent `rgba(148,124,240,.12)`.
- Positive: `#38b98c`; negative: `#e06b7d`; caution: `#d7a84f`.
- Font: Inter, then system UI fallbacks.
- Radius token: `8px`; typical UI radii 4–8px.
- Layout: dense data-first trading workstation; thin separators; minimal shadows.
- Chart: near-black chart canvas, green/red candles, low-contrast grid, compact axis typography.

## Raw CSS source (`src/styles.css`)

```css
@import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap");

:root {
  color-scheme: dark;
  --bg: #08090c;
  --surface: #11131a;
  --surface-2: #151821;
  --surface-3: #1b1f29;
  --surface-hover: #202532;
  --border: #252a35;
  --border-soft: rgba(255,255,255,.065);
  --text: #e8eaf0;
  --muted: #8b93a3;
  --muted-2: #626b7a;
  --purple: #947cf0;
  --purple-soft: rgba(148,124,240,.12);
  --green: #38b98c;
  --green-soft: rgba(56,185,140,.12);
  --red: #e06b7d;
  --red-soft: rgba(224,107,125,.12);
  --amber: #d7a84f;
  --radius: 8px;
}
* { box-sizing: border-box; }
html, body, #root { min-height: 100%; margin: 0; }
body {
  background: var(--bg);
  color: var(--text);
  font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 13px;
  -webkit-font-smoothing: antialiased;
  font-variant-numeric: tabular-nums;
}
button, input, select { font: inherit; }
button { color: inherit; cursor: pointer; }
button:focus-visible, input:focus-visible, select:focus-visible {
  outline: 1px solid var(--purple);
  outline-offset: 2px;
}
.app-shell { min-height: 100vh; display: flex; flex-direction: column; }
.app-topbar {
  height: 58px; flex: 0 0 58px; display: flex; align-items: center;
  padding: 0 22px; background: #0d0f14; border-bottom: 1px solid var(--border);
  gap: 30px; position: sticky; top: 0; z-index: 20;
}
.brand-lockup { border: 0; background: transparent; padding: 0; display: flex; align-items: center; gap: 10px; min-width: 144px; text-align: left; }
.brand-mark { width: 25px; height: 25px; border: 1px solid rgba(148,124,240,.55); border-radius: 7px; display: grid; grid-template-columns: repeat(2, 1fr); gap: 3px; padding: 4px; background: linear-gradient(145deg, rgba(148,124,240,.16), rgba(148,124,240,.02)); }
.brand-mark i { display: block; border-radius: 2px; background: #a48df8; }
.brand-mark i:nth-child(2), .brand-mark i:nth-child(3) { opacity: .48; }
.brand-name { display: flex; flex-direction: column; font-size: 18px; font-weight: 700; line-height: 17px; letter-spacing: -.8px; }
.brand-name > span { color: var(--muted-2); font-size: 8px; letter-spacing: 1.55px; font-weight: 600; margin-top: 4px; }
.main-nav { height: 100%; display: flex; align-items: center; gap: 4px; flex: 1; }
.nav-item { background: transparent; border: 0; height: 34px; padding: 0 12px; display: inline-flex; gap: 7px; align-items: center; color: #9098a8; font-size: 12px; font-weight: 500; border-radius: 5px; transition: background .12s, color .12s; }
.nav-item:hover { background: rgba(255,255,255,.04); color: var(--text); }
.nav-item.active { background: var(--purple-soft); color: #c2b5ff; box-shadow: inset 0 0 0 1px rgba(148,124,240,.18); }
.topbar-actions { display: flex; align-items: center; gap: 10px; }
.exchange-selector { height: 31px; border: 1px solid var(--border); background: #12151c; padding: 0 9px; border-radius: 5px; display: flex; gap: 7px; align-items: center; color: #c6cad4; font-size: 10px; font-weight: 600; letter-spacing: .45px; white-space: nowrap; }
.exchange-dot { width: 7px; height: 7px; display: inline-block; border-radius: 50%; background: #d7a84f; box-shadow: 0 0 0 3px rgba(215,168,79,.12); }
.connection-badge { height: 26px; display: inline-flex; gap: 6px; align-items: center; padding: 0 8px; border-radius: 4px; border: 1px solid var(--border); color: var(--muted); font-size: 9px; letter-spacing: .7px; font-weight: 700; white-space: nowrap; }
.connection-badge.live { color: #6fd6b2; border-color: rgba(56,185,140,.28); background: rgba(56,185,140,.07); }
.connection-badge.connecting, .connection-badge.reconnecting { color: #d6ad61; border-color: rgba(215,168,79,.25); }
.connection-badge svg { opacity: .9; }
.icon-button { position: relative; border: 1px solid var(--border); background: #151820; color: #929aaa; width: 30px; height: 30px; display: inline-grid; place-items: center; border-radius: 5px; padding: 0; }
.icon-button:hover { border-color: #444958; color: var(--text); background: #1d222d; }
.topbar-icon { background: transparent; border: 0; width: 28px; }
.notification-dot { position: absolute; width: 5px; height: 5px; border-radius: 50%; right: 6px; top: 5px; background: var(--red); box-shadow: 0 0 0 2px #0d0f14; }
.market-ribbon { height: 48px; border-bottom: 1px solid var(--border); background: #0c0e13; display: flex; align-items: center; padding: 0 22px; gap: 0; overflow-x: auto; }
.ribbon-item { height: 28px; min-width: 166px; display: flex; align-items: center; gap: 11px; padding: 0 15px; border-right: 1px solid var(--border-soft); }
.ribbon-symbol { font-size: 11px; font-weight: 700; color: #d1d5df; }
.ribbon-symbol span { color: #747d8e; font-weight: 500; }
.ribbon-item strong { font-size: 12px; font-weight: 600; margin-left: auto; }
.ribbon-item > span { font-size: 10px; min-width: 49px; text-align: right; }
.ribbon-tail { margin-left: auto; display: inline-flex; align-items: center; gap: 7px; color: #747d8e; font-size: 10px; white-space: nowrap; padding-left: 18px; }
.ribbon-dot { display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: #d7a84f; }
.ribbon-loading { font-size: 11px; color: var(--muted); padding-left: 10px; }
.positive, .price-positive { color: var(--green) !important; }
.negative, .price-negative { color: var(--red) !important; }
.status-dot { width: 6px; height: 6px; border-radius: 50%; display: inline-block; background: #707786; }
.status-dot.good { background: var(--green); box-shadow: 0 0 0 3px rgba(56,185,140,.1); }
.page-content { width: 100%; max-width: 1920px; margin: 0 auto; padding: 18px 22px 26px; flex: 1; }
.page-heading-row { display: flex; align-items: center; justify-content: space-between; gap: 20px; margin: 3px 0 16px; }
.eyebrow { display: inline-flex; align-items: center; gap: 6px; color: #858e9f; font-size: 9px; letter-spacing: 1.1px; font-weight: 700; }
.page-heading-row h1 { margin: 5px 0 3px; font-size: 22px; line-height: 1.1; font-weight: 650; letter-spacing: -.65px; }
.page-heading-row p { margin: 0; color: var(--muted); font-size: 11px; }
.page-heading-actions { display: flex; gap: 10px; align-items: center; }
.dashboard-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 9px; margin-bottom: 12px; }
.dash-stat { min-height: 65px; border: 1px solid var(--border); background: linear-gradient(120deg, #12151c, #10131a); border-radius: 6px; padding: 9px 12px; position: relative; overflow: hidden; }
.dash-stat > span { display: block; font-size: 9px; letter-spacing: .8px; color: var(--muted); font-weight: 600; }
.dash-stat strong { display: block; font-size: 15px; margin-top: 5px; font-weight: 650; }
.dash-stat small { color: #687283; font-size: 9px; position: absolute; right: 12px; bottom: 11px; }
.dash-stat .status-dot { vertical-align: 2px; margin-right: 3px; }
.stat-muted { color: #697283; font-size: 11px; }
.workspace-toolbar { height: 46px; background: #12151c; border: 1px solid var(--border); border-radius: 6px; display: flex; justify-content: space-between; align-items: center; padding: 0 10px; margin-bottom: 12px; gap: 12px; }
.toolbar-leading, .toolbar-trailing { display: flex; align-items: center; gap: 10px; min-width: 0; }
.workspace-selector { height: 29px; padding: 0 8px; display: flex; align-items: center; gap: 8px; border: 1px solid #303543; background: #171b25; border-radius: 4px; color: #d0d5df; }
.workspace-selector select { appearance: none; background: transparent; border: 0; outline: 0; color: inherit; font-size: 11px; font-weight: 600; width: 130px; cursor: pointer; }
.workspace-selector option { background: #171b25; }
.workspace-color { width: 7px; height: 7px; background: var(--purple); border-radius: 2px; }
.toolbar-divider { width: 1px; height: 20px; background: var(--border); }
.toolbar-search, .watch-search, .formation-search { display: flex; gap: 7px; align-items: center; color: #737d8e; }
.toolbar-search input, .watch-search input, .formation-search input { border: 0; background: transparent; color: var(--text); outline: 0; width: 160px; font-size: 11px; }
.toolbar-search input::placeholder, .watch-search input::placeholder, .formation-search input::placeholder { color: #687283; }
.toolbar-toggle { height: 28px; background: transparent; border: 1px solid transparent; border-radius: 4px; color: #8790a0; display: flex; align-items: center; gap: 7px; font-size: 10px; padding: 0 8px; }
.toolbar-toggle.active { color: #bfb1ff; border-color: rgba(148,124,240,.25); background: rgba(148,124,240,.08); }
.toggle-dot { width: 6px; height: 6px; background: #6c7484; border-radius: 50%; }
.toolbar-toggle.active .toggle-dot { background: var(--green); box-shadow: 0 0 0 3px rgba(56,185,140,.11); }
.layout-switcher { display: flex; align-items: center; gap: 3px; }
.layout-switcher button { background: transparent; border: 0; border-radius: 4px; width: 28px; height: 27px; color: #788294; display: grid; place-items: center; }
.layout-switcher button:hover { color: var(--text); background: rgba(255,255,255,.04); }
.layout-switcher button.active { background: rgba(148,124,240,.13); color: #c6baff; }
.screener-columns { display: grid; grid-template-columns: minmax(0, 1fr) 286px; align-items: start; gap: 12px; }
.screener-main { min-width: 0; }
.chart-grid-heading { height: 33px; display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
.chart-grid-title { display: flex; align-items: center; gap: 10px; }
.chart-grid-title > strong { color: #d9dce4; font-size: 11px; font-weight: 600; }
.chart-count { border-radius: 3px; background: #1b202b; color: #818a9b; padding: 3px 5px; font-size: 8px; letter-spacing: .6px; }
.chart-grid-actions { display: flex; align-items: center; gap: 12px; }
.small-muted { color: #717a8a; font-size: 9px; }
.add-chart-button { border: 1px solid #363b49; background: #171b24; color: #b9beca; border-radius: 4px; font-size: 10px; height: 25px; padding: 0 8px; }
.add-chart-button:hover { border-color: #7463bf; color: #d0c7ff; }
.chart-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.chart-grid.single { grid-template-columns: minmax(0, 1fr); }
.chart-card { min-width: 0; position: relative; overflow: hidden; border: 1px solid #292e3a; background: #10131a; border-radius: 7px; display: flex; flex-direction: column; transition: border-color .12s; }
.chart-card:hover { border-color: #3a4050; }
.chart-card-head { height: 40px; padding: 0 10px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid rgba(255,255,255,.045); }
.chart-title-cluster { display: flex; align-items: center; min-width: 0; gap: 8px; }
.symbol-mark { width: 23px; height: 23px; display: grid; place-items: center; border-radius: 6px; background: #222638; color: #c1b6ff; font-weight: 700; font-size: 10px; }
.chart-title-copy { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.chart-symbol-line { display: flex; align-items: center; gap: 7px; }
.chart-symbol-line strong { font-size: 11px; font-weight: 700; color: #e3e6ee; }
.chart-interval { background: #262a37; color: #b4a7ff; padding: 2px 5px; border-radius: 3px; font-size: 9px; }
.chart-market-label { color: #677183; font-size: 8px; letter-spacing: .55px; font-weight: 600; }
.chart-head-actions { display: flex; align-items: center; gap: 5px; }
.chart-feed-dot { width: 6px; height: 6px; border-radius: 50%; background: #727b8b; margin-right: 3px; }
.chart-feed-dot.is-live { background: var(--green); box-shadow: 0 0 0 3px rgba(56,185,140,.1); }
.chart-action { height: 24px; width: 24px; border: 0; background: transparent; color: #687283; }
.chart-action:hover { background: #202532; }
.chart-price-row { display: flex; align-items: baseline; gap: 9px; height: 33px; padding: 3px 11px 0; }
.chart-price { font-size: 17px; line-height: 20px; font-weight: 650; letter-spacing: -.4px; color: #e9ebf1; }
.chart-price-row .price-positive, .chart-price-row .price-negative { font-size: 10px; font-weight: 600; }
.chart-price-meta { color: #687283; font-size: 9px; margin-left: auto; }
.chart-quick-intervals { display: flex; align-items: center; gap: 3px; padding: 0 10px 4px; }
.interval-chip { height: 19px; min-width: 27px; border: 0; border-radius: 3px; color: #747e8f; background: transparent; font-size: 9px; padding: 0 5px; }
.interval-chip:hover { background: #1b202a; color: #b3bac9; }
.interval-chip.active { color: #c5baff; background: rgba(148,124,240,.15); box-shadow: inset 0 0 0 1px rgba(148,124,240,.2); }
.chart-plot-wrap { height: 161px; position: relative; min-height: 115px; }
.chart-plot { height: 100%; width: 100%; }
.chart-overlay { position: absolute; inset: 0; background: rgba(11,13,18,.84); display: flex; flex-direction: column; gap: 8px; align-items: center; justify-content: center; color: #8e97a7; font-size: 10px; z-index: 3; }
.chart-error { color: #e18b98; padding: 16px; text-align: center; }
.spin { animation: spin 1.4s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.chart-card-foot { height: 30px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; padding: 0 10px; align-items: center; border-top: 1px solid rgba(255,255,255,.04); }
.chart-stat { display: flex; align-items: center; gap: 5px; min-width: 0; }
.chart-stat span { color: #616b7b; font-size: 8px; letter-spacing: .45px; white-space: nowrap; }
.chart-stat strong { font-size: 9px; color: #b8bfca; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.chart-level-strip { display: flex; gap: 7px; align-items: center; height: 25px; border-top: 1px solid rgba(255,255,255,.035); padding: 0 10px; }
.level-strip-label { color: #687283; font-size: 8px; letter-spacing: .55px; font-weight: 700; margin-right: 3px; }
.level-mini { font-size: 9px; padding: 2px 5px; border-radius: 3px; }
.support-mini { color: #6bc9a8; background: rgba(56,185,140,.09); }
.resistance-mini { color: #e28a98; background: rgba(224,107,125,.09); }
.no-levels { color: #6c7585; font-size: 9px; }
.chart-settings-popover { position: absolute; z-index: 8; top: 38px; right: 9px; width: 190px; background: #191d27; border: 1px solid #373d4d; box-shadow: 0 10px 30px rgba(0,0,0,.4); border-radius: 6px; padding: 10px; display: flex; flex-direction: column; gap: 9px; }
.popover-head { color: #e0e3eb; font-size: 11px; font-weight: 650; padding-bottom: 6px; border-bottom: 1px solid var(--border); }
.chart-settings-popover label { display: flex; gap: 8px; align-items: center; color: #aeb5c2; font-size: 10px; }
.chart-settings-popover input { accent-color: var(--purple); }
.popover-foot { color: #737d8e; font-size: 9px; border-top: 1px solid var(--border); padding-top: 7px; }
.watch-panel { border: 1px solid var(--border); background: #11141b; border-radius: 7px; min-width: 0; overflow: hidden; }
.panel-title-row { height: 54px; padding: 0 12px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--border-soft); }
.panel-title-row h3 { margin: 3px 0 0; font-size: 14px; font-weight: 650; }
.panel-title-row .eyebrow { font-size: 8px; }
.watch-search { margin: 10px 10px 9px; padding: 0 8px; height: 29px; border: 1px solid var(--border); border-radius: 4px; background: #0c0f15; }
.watch-search input { width: 100%; }
.watch-search kbd { color: #747d8c; font-size: 9px; border: 1px solid #343a47; border-radius: 3px; padding: 1px 5px; }
.watch-table-head { display: grid; grid-template-columns: minmax(80px, 1fr) 76px 52px; gap: 4px; padding: 0 11px 7px; color: #657082; font-size: 8px; font-weight: 700; letter-spacing: .6px; }
.watch-table-head span:nth-child(2), .watch-table-head span:nth-child(3) { text-align: right; }
.watch-rows { max-height: 510px; overflow-y: auto; }
.watch-row { width: 100%; height: 43px; display: grid; grid-template-columns: minmax(80px, 1fr) 76px 52px; gap: 4px; align-items: center; padding: 0 11px; background: transparent; border: 0; border-top: 1px solid rgba(255,255,255,.035); text-align: left; }
.watch-row:hover { background: #1a1f2a; }
.watch-symbol { display: flex; align-items: center; gap: 7px; min-width: 0; }
.coin-initial { width: 22px; height: 22px; display: inline-grid; flex: 0 0 22px; place-items: center; border-radius: 50%; background: #252b3a; color: #d0c4ff; font-size: 9px; font-weight: 700; font-style: normal; }
.coin-1 { background: #19362f; color: #66d2ad; }
.coin-2 { background: #382d20; color: #e5ba72; }
.coin-3 { background: #332c4b; color: #c1b1ff; }
.coin-4 { background: #3a2531; color: #e99aaa; }
.watch-symbol span:last-child { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.watch-symbol strong { color: #dce0e8; font-size: 10px; }
.watch-symbol small { color: #687283; font-size: 8px; }
.watch-price { text-align: right; color: #c6cbd6; font-size: 9px; font-weight: 600; white-space: nowrap; }
.watch-change { text-align: right; font-size: 9px; font-weight: 600; white-space: nowrap; }
.watch-empty { color: var(--muted); font-size: 10px; padding: 16px 12px; text-align: center; }
.watch-panel-foot { height: 37px; border-top: 1px solid var(--border); background: #0e1117; display: flex; align-items: center; justify-content: space-between; padding: 0 11px; }
.watch-panel-foot span { color: #687283; font-size: 8px; letter-spacing: .6px; }
.watch-panel-foot strong { color: #c6cbd6; font-size: 10px; }
.formation-preview-wrap { margin-top: 14px; }
.formation-browser { border: 1px solid var(--border); background: #11141b; border-radius: 7px; padding: 15px; }
.formation-browser-compact { padding: 13px 12px 10px; }
.section-heading { display: flex; justify-content: space-between; align-items: flex-start; gap: 18px; }
.section-heading h2 { font-size: 16px; margin: 4px 0 3px; font-weight: 650; letter-spacing: -.3px; }
.section-heading p { color: var(--muted); font-size: 10px; margin: 0; }
.formation-heading { margin-bottom: 13px; }
.formation-heading .eyebrow { font-size: 8px; }
.formation-summary-stats { display: flex; align-items: center; gap: 23px; padding-top: 3px; }
.formation-summary-stats div { display: flex; flex-direction: column; gap: 4px; text-align: right; }
.formation-summary-stats span { color: #697384; font-size: 8px; letter-spacing: .6px; }
.formation-summary-stats strong { color: #dce0e8; font-size: 14px; }
.formation-toolbar { min-height: 38px; border-top: 1px solid var(--border-soft); border-bottom: 1px solid var(--border-soft); display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 2px; }
.formation-tabs { display: flex; align-items: center; gap: 3px; overflow-x: auto; min-width: 0; padding: 5px 0; }
.formation-tab { white-space: nowrap; height: 23px; background: transparent; border: 1px solid transparent; border-radius: 4px; padding: 0 8px; color: #818b9b; font-size: 9px; }
.formation-tab:hover { color: #d4d9e3; background: rgba(255,255,255,.035); }
.formation-tab.active { background: rgba(148,124,240,.12); color: #c6baff; border-color: rgba(148,124,240,.2); }
.formation-filters { display: flex; align-items: center; gap: 7px; flex-shrink: 0; }
.formation-search { height: 25px; padding: 0 7px; border-radius: 4px; border: 1px solid var(--border); background: #0e1117; }
.formation-search input { width: 120px; font-size: 9px; }
.formation-filters select { height: 25px; border: 1px solid var(--border); background: #0e1117; color: #9099a9; border-radius: 4px; padding: 0 7px; font-size: 9px; }
.formation-row { min-height: 72px; border-bottom: 1px solid var(--border-soft); display: grid; grid-template-columns: 28px minmax(170px, 1fr) minmax(230px, 1.3fr) 104px; gap: 10px; align-items: center; padding: 9px 2px; }
.formation-row:last-child { border-bottom: 0; }
.formation-direction { width: 24px; height: 24px; display: grid; place-items: center; border-radius: 5px; }
.formation-direction.long { color: var(--green); background: var(--green-soft); }
.formation-direction.short { color: var(--red); background: var(--red-soft); }
.formation-main { min-width: 0; }
.formation-symbol-line { display: flex; align-items: center; gap: 7px; }
.formation-symbol-line strong { font-size: 11px; }
.formation-timeframe { padding: 2px 4px; border-radius: 3px; background: #252a36; color: #aeb8c9; font-size: 8px; }
.formation-exchange { color: #697384; font-size: 8px; }
.formation-type { margin-top: 4px; color: #c7cbd4; font-size: 10px; font-weight: 600; }
.formation-description { color: #748092; font-size: 9px; margin-top: 3px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.formation-levels { display: grid; grid-template-columns: repeat(4, minmax(0,1fr)); gap: 8px; }
.formation-levels div { min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.formation-levels span { color: #687283; font-size: 7px; letter-spacing: .5px; }
.formation-levels strong { color: #c5cbd6; font-size: 9px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.formation-status { display: flex; flex-direction: column; align-items: flex-end; gap: 7px; }
.status-pill { border-radius: 4px; padding: 4px 6px; font-size: 7px; font-weight: 700; letter-spacing: .5px; }
.status-pill.confirmed { color: #6ed2af; background: rgba(56,185,140,.1); }
.status-pill.forming { color: #d6ad61; background: rgba(215,168,79,.1); }
.status-pill.target_reached { color: #8fc1ff; background: rgba(91,147,225,.12); }
.status-pill.invalidated, .status-pill.expired { color: #e28c9a; background: rgba(224,107,125,.1); }
.formation-detected { color: #6c7584; font-size: 8px; white-space: nowrap; }
.formation-empty { min-height: 155px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 6px; padding: 18px; }
.formation-empty-icon { width: 36px; height: 36px; display: grid; place-items: center; border: 1px solid #313646; border-radius: 9px; color: #9281e0; background: rgba(148,124,240,.07); margin-bottom: 2px; }
.formation-empty strong { font-size: 11px; color: #cbd0da; }
.formation-empty span { color: #737d8c; font-size: 9px; max-width: 460px; line-height: 1.6; }
.detector-stats { margin-top: 17px; padding-top: 13px; border-top: 1px solid var(--border); }
.detector-stats-head { display: flex; align-items: flex-end; justify-content: space-between; margin-bottom: 10px; }
.detector-stats-head h3 { font-size: 13px; margin: 4px 0 0; }
.stats-note { color: #707a8b; font-size: 9px; }
.detector-stats-grid { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: 7px; }
.detector-stat-card { border: 1px solid var(--border); background: #0f1218; border-radius: 5px; padding: 9px 10px; min-width: 0; }
.detector-stat-card span { display: block; color: #9ca5b4; font-size: 9px; }
.detector-stat-card strong { display: block; color: #e1e4eb; font-size: 17px; margin-top: 5px; }
.detector-stat-card small { display: block; color: #707a8b; font-size: 8px; margin-top: 4px; }
.formation-browser-compact .formation-heading { margin-bottom: 8px; }
.formation-browser-compact .section-heading h2 { font-size: 14px; }
.formation-browser-compact .section-heading p { font-size: 9px; }
.formation-browser-compact .formation-toolbar { border-top: 0; }
.formation-browser-compact .formation-row { min-height: 61px; grid-template-columns: 26px minmax(130px,1fr) minmax(200px,1.3fr) 92px; }
.formation-browser-compact .formation-description { display: none; }
.workspace-footer { display: flex; justify-content: space-between; margin-top: 13px; color: #657082; font-size: 8px; }
.workspace-footer span { display: inline-flex; align-items: center; gap: 6px; }
.app-footer { border-top: 1px solid var(--border-soft); min-height: 30px; padding: 0 22px; display: flex; align-items: center; justify-content: space-between; color: #626c7c; font-size: 8px; letter-spacing: .45px; }
.app-footer b { color: #929bad; font-weight: 600; margin-left: 4px; }
.app-footer span:nth-child(2) { display: flex; align-items: center; gap: 7px; }
.market-page-toolbar { display: flex; justify-content: space-between; align-items: center; margin: 16px 0 10px; }
.market-page-toolbar .formation-search { width: 240px; height: 31px; }
.market-page-toolbar .formation-search input { width: 100%; font-size: 11px; }
.sort-tabs { display: flex; gap: 3px; }
.sort-tabs button { border: 1px solid transparent; background: transparent; color: #8b95a5; font-size: 10px; border-radius: 4px; padding: 6px 9px; }
.sort-tabs button.active { background: var(--purple-soft); color: #c6baff; border-color: rgba(148,124,240,.2); }
.market-table { border: 1px solid var(--border); border-radius: 7px; overflow: hidden; background: #11141b; }
.market-table-head, .market-table-row { display: grid; grid-template-columns: minmax(150px,1.5fr) repeat(5,minmax(110px,1fr)) minmax(100px,.8fr); gap: 10px; align-items: center; }
.market-table-head { min-height: 38px; padding: 0 15px; background: #151923; color: #758092; font-size: 8px; letter-spacing: .7px; font-weight: 700; }
.market-table-row { width: 100%; text-align: left; min-height: 46px; padding: 0 15px; background: transparent; border: 0; border-top: 1px solid var(--border-soft); color: #bec5d0; font-size: 10px; }
.market-table-row:hover { background: #1a1f29; }
.market-contract { display: flex; gap: 8px; align-items: center; }
.market-contract strong { color: #e0e4eb; font-size: 10px; }
.market-contract small { color: #6f798a; font-size: 8px; }
.volatility-cell { color: #a6aebc; }
.engine-pill { display: inline-flex; align-items: center; gap: 8px; color: #a1aaba; font-size: 9px; letter-spacing: .7px; font-weight: 700; border: 1px solid var(--border); padding: 8px 10px; border-radius: 5px; background: #11151c; }
.engine-explainer { display: flex; gap: 13px; align-items: flex-start; padding: 15px; background: #12151d; border: 1px solid var(--border); border-radius: 7px; margin: 17px 0 12px; }
.engine-icon { width: 36px; height: 36px; border: 1px solid rgba(148,124,240,.25); background: var(--purple-soft); color: #b8aaff; display: grid; place-items: center; border-radius: 7px; flex: 0 0 36px; }
.engine-explainer strong { font-size: 12px; }
.engine-explainer p { color: #8b95a4; font-size: 10px; line-height: 1.6; max-width: 850px; margin: 5px 0 0; }
.level-snapshot-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 10px; }
.level-snapshot-card { border: 1px solid var(--border); border-radius: 7px; background: #11141b; overflow: hidden; }
.level-card-head { height: 40px; display: flex; align-items: center; gap: 8px; padding: 0 12px; border-bottom: 1px solid var(--border-soft); }
.level-card-head strong { font-size: 11px; }
.level-card-head > span { color: #b5a7ff; background: var(--purple-soft); border-radius: 3px; padding: 2px 5px; font-size: 8px; }
.level-card-head small { margin-left: auto; color: #818b9b; font-size: 9px; }
.level-columns { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; padding: 12px; min-height: 95px; }
.level-column-title { display: block; font-size: 8px; font-weight: 700; letter-spacing: .7px; margin-bottom: 8px; }
.support-title { color: var(--green); }
.resistance-title { color: var(--red); }
.level-entry { padding: 4px 0; display: flex; flex-direction: column; gap: 3px; border-top: 1px solid var(--border-soft); }
.level-entry strong { font-size: 10px; color: #d7dbe4; }
.level-entry small { color: #737e8e; font-size: 8px; }
.level-card-foot { padding: 8px 12px; border-top: 1px solid var(--border-soft); color: #707a8b; font-size: 8px; }
.empty-panel { border: 1px dashed #303646; color: #808a9a; text-align: center; padding: 35px; border-radius: 7px; font-size: 10px; }
.alerts-coming { min-height: 300px; margin-top: 18px; background: #11141b; border: 1px solid var(--border); border-radius: 7px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 30px; }
.alerts-icon { width: 44px; height: 44px; display: grid; place-items: center; color: #b9aaff; border-radius: 11px; border: 1px solid rgba(148,124,240,.25); background: var(--purple-soft); }
.alerts-coming h2 { font-size: 16px; margin: 13px 0 5px; }
.alerts-coming p { max-width: 520px; color: #7e8999; font-size: 10px; line-height: 1.65; }
@media (min-width: 1500px) {
  .chart-plot-wrap { height: 180px; }
  .chart-card-foot { height: 33px; }
}
@media (max-width: 1250px) {
  .screener-columns { grid-template-columns: minmax(0,1fr) 250px; gap: 9px; }
  .chart-grid { gap: 8px; }
  .chart-plot-wrap { height: 145px; }
  .chart-stat { gap: 3px; }
  .chart-stat span { font-size: 7px; }
  .watch-panel { width: 250px; }
  .formation-row { grid-template-columns: 26px minmax(145px,1fr) minmax(210px,1.2fr) 92px; }
}
@media (max-width: 1050px) {
  .app-topbar { gap: 12px; padding: 0 13px; }
  .brand-lockup { min-width: 110px; }
  .nav-item { padding: 0 8px; }
  .topbar-actions .exchange-selector { display: none; }
  .page-content { padding: 14px; }
  .screener-columns { grid-template-columns: minmax(0,1fr); }
  .watch-panel { width: 100%; }
  .watch-rows { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); }
  .watch-row:nth-child(even) { border-left: 1px solid var(--border-soft); }
}
@media (max-width: 740px) {
  .app-topbar { height: auto; min-height: 58px; flex-wrap: wrap; padding: 9px 12px 0; gap: 7px; }
  .brand-lockup { min-width: 90px; }
  .main-nav { order: 3; width: 100%; overflow-x: auto; height: 36px; flex: 1 1 100%; }
  .nav-item { flex: 0 0 auto; font-size: 10px; }
  .topbar-actions { margin-left: auto; }
  .connection-badge { font-size: 8px; }
  .market-ribbon { padding: 0 8px; }
  .ribbon-item { min-width: 144px; padding: 0 10px; }
  .page-heading-row { align-items: flex-start; }
  .dashboard-stats { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .workspace-toolbar { height: auto; min-height: 45px; flex-wrap: wrap; padding: 8px; }
  .toolbar-leading { width: 100%; }
  .toolbar-search { flex: 1; }
  .toolbar-search input { width: 100%; }
  .toolbar-trailing { justify-content: space-between; width: 100%; }
  .chart-grid { grid-template-columns: minmax(0,1fr); }
  .chart-grid.single { grid-template-columns: minmax(0,1fr); }
  .chart-plot-wrap { height: 190px; }
  .formation-toolbar { flex-direction: column; align-items: stretch; padding: 5px 0; }
  .formation-filters { justify-content: space-between; }
  .formation-row { grid-template-columns: 25px minmax(0,1fr) 92px; gap: 7px; }
  .formation-levels { grid-column: 2 / 4; grid-template-columns: repeat(4,minmax(0,1fr)); }
  .formation-status { grid-column: 3; grid-row: 1; }
  .formation-description { white-space: normal; }
  .formation-summary-stats { display: none; }
  .detector-stats-grid { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .market-table { overflow-x: auto; }
  .market-table-head, .market-table-row { min-width: 850px; }
  .level-snapshot-grid { grid-template-columns: minmax(0,1fr); }
  .market-page-toolbar { flex-wrap: wrap; gap: 10px; }
  .app-footer { padding: 0 12px; }
  .app-footer span:last-child { display: none; }
}
.structure-settings-panel { margin: 13px 0 12px; padding: 14px; border: 1px solid var(--border); border-radius: 7px; background: #11141b; }
.structure-settings-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.structure-settings-heading h3 { margin: 4px 0 0; color: #e0e4eb; font-size: 13px; }
.reset-settings-button { border: 1px solid #343a48; background: #171b24; color: #9da6b6; border-radius: 4px; padding: 6px 9px; font-size: 9px; }
.reset-settings-button:hover { border-color: #7866c3; color: #cabfff; }
.structure-settings-grid { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 11px; }
.structure-settings-grid label { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.structure-settings-grid label > span { color: #828c9d; font-size: 9px; }
.structure-settings-grid select { height: 29px; width: 100%; background: #0c0f15; border: 1px solid #2c3240; border-radius: 4px; color: #c9cfda; padding: 0 8px; font-size: 10px; }
.structure-settings-grid .tolerance-setting { grid-column: span 2; }
.tolerance-setting > span { display: flex; justify-content: space-between; gap: 8px; }
.tolerance-setting > span strong { color: #c1b4ff; font-weight: 600; }
.structure-settings-grid input[type=range] { width: 100%; accent-color: var(--purple); height: 29px; }
.settings-footnote { margin-top: 11px; padding-top: 9px; border-top: 1px solid var(--border-soft); color: #707b8b; font-size: 9px; line-height: 1.5; }
@media (max-width: 740px) { .structure-settings-grid { grid-template-columns: repeat(2,minmax(0,1fr)); } .structure-settings-grid .tolerance-setting { grid-column: span 2; } }
.page-view.hidden { display: none; }
.page-view.active { display: block; }

.formation-event-grid { display: grid; grid-template-columns: repeat(auto-fill,minmax(300px,1fr)); gap: 10px; padding: 11px 0 3px; }
.formation-event-card { border: 1px solid #2a303d; border-radius: 6px; background: #0e1118; overflow: hidden; min-width: 0; transition: border-color .12s, transform .12s; }
.formation-event-card:hover { border-color: #49425f; transform: translateY(-1px); }
.formation-event-card-chart { position: relative; height: 110px; background: #090c12; border-bottom: 1px solid var(--border-soft); overflow: hidden; }
.formation-mini-chart { width: 100%; height: 100%; display: block; }
.formation-chart-direction, .formation-chart-timeframe { position: absolute; top: 8px; height: 20px; display: inline-flex; gap: 4px; align-items: center; padding: 0 6px; border-radius: 3px; font-size: 8px; font-weight: 700; letter-spacing: .45px; background: rgba(8,10,15,.84); }
.formation-chart-direction { left: 9px; }
.formation-chart-direction.long { color: #63d1ae; }
.formation-chart-direction.short { color: #e58b9b; }
.formation-chart-timeframe { right: 9px; color: #c3b7ff; }
.formation-chart-empty { height: 100%; display: grid; place-items: center; color: #727d8e; font-size: 9px; }
.formation-event-card-body { padding: 11px 11px 8px; }
.formation-card-meta { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
.formation-card-symbol { display: flex; gap: 8px; align-items: baseline; min-width: 0; }
.formation-card-symbol strong { color: #e1e4eb; font-size: 12px; }
.formation-card-symbol span { color: #748092; font-size: 8px; }
.formation-event-title { color: #d3d8e2; font-size: 10px; font-weight: 650; margin-top: 8px; }
.formation-event-description { color: #788394; font-size: 9px; line-height: 1.5; min-height: 27px; margin: 4px 0 9px; }
.formation-event-card .formation-levels { grid-template-columns: repeat(4,minmax(0,1fr)); gap: 5px; padding-top: 8px; border-top: 1px solid var(--border-soft); }
.formation-event-card .formation-levels strong { font-size: 8px; }
.formation-card-footer { display: flex; justify-content: space-between; align-items: center; border-top: 1px solid var(--border-soft); margin-top: 9px; padding-top: 7px; color: #697384; font-size: 8px; }
@media (max-width: 740px) { .formation-event-grid { grid-template-columns: minmax(0,1fr); } }

.formation-row-clickable { width: 100%; border-left: 0; border-right: 0; border-top: 0; background: transparent; color: inherit; text-align: left; font: inherit; cursor: pointer; }
.formation-row-clickable:hover { background: rgba(148,124,240,.055); }
.formation-event-card-clickable { display: block; width: 100%; padding: 0; border: 1px solid #2a303d; text-align: left; color: inherit; font: inherit; cursor: pointer; }
.formation-event-card-clickable:hover { border-color: #7262b4; background: #10131b; }
.formation-chart-open { position: absolute; right: 9px; bottom: 8px; display: inline-flex; gap: 5px; align-items: center; padding: 4px 6px; border: 1px solid rgba(148,124,240,.24); border-radius: 3px; background: rgba(8,10,15,.86); color: #bfb2ff; font-size: 7px; letter-spacing: .55px; font-weight: 700; opacity: 0; transform: translateY(3px); transition: opacity .12s, transform .12s; }
.formation-event-card-clickable:hover .formation-chart-open { opacity: 1; transform: translateY(0); }
.formation-detail-backdrop { position: fixed; inset: 0; z-index: 100; display: flex; align-items: center; justify-content: center; padding: 22px; background: rgba(3,5,9,.82); backdrop-filter: blur(8px); }
.formation-detail-modal { width: min(1180px, 100%); max-height: min(94vh, 1050px); overflow-y: auto; border: 1px solid #353b4b; border-radius: 9px; background: #11141b; box-shadow: 0 24px 90px rgba(0,0,0,.62); padding: 15px; }
.formation-detail-header { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding-bottom: 12px; border-bottom: 1px solid var(--border); }
.formation-detail-heading { display: flex; gap: 10px; align-items: center; min-width: 0; }
.formation-detail-title-line { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.formation-detail-title-line > strong { color: #e7eaf0; font-size: 15px; }
.formation-detail-subtitle { color: #7d8798; font-size: 9px; margin-top: 4px; }
.formation-detail-close { flex: 0 0 32px; width: 32px; height: 32px; }
.formation-detail-toolbar { height: 35px; display: flex; align-items: center; gap: 15px; color: #727d8d; font-size: 9px; }
.formation-detail-toolbar span { display: inline-flex; align-items: center; gap: 5px; }
.formation-detail-toolbar span:first-child { color: #b6a8ff; font-size: 8px; letter-spacing: .6px; font-weight: 700; }
.formation-detail-toolbar span:nth-child(2) { margin-left: auto; }
.formation-detail-chart-shell { position: relative; border: 1px solid #282e39; border-radius: 6px; background: #0b0d12; overflow: hidden; }
.formation-detail-chart { height: 440px; width: 100%; }
.formation-detail-no-data { min-height: 180px; display: grid; place-items: center; color: #818b9b; font-size: 10px; }
.formation-chart-legend { min-height: 31px; border-top: 1px solid var(--border-soft); display: flex; align-items: center; flex-wrap: wrap; gap: 14px; padding: 0 10px; color: #7d8796; font-size: 8px; }
.formation-chart-legend span { display: inline-flex; align-items: center; gap: 5px; }
.formation-chart-legend span::before { content: ""; width: 13px; height: 2px; border-radius: 2px; background: currentColor; }
.formation-chart-legend .legend-support { color: #38b98c; }
.formation-chart-legend .legend-resistance { color: #e06b7d; }
.formation-chart-legend .legend-trend { color: #b2a1ff; }
.formation-chart-legend .legend-plan { color: #939aaa; }
.formation-detail-plan { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 9px; margin-top: 11px; }
.formation-detail-plan div { display: flex; flex-direction: column; gap: 5px; border: 1px solid var(--border); border-radius: 5px; background: #0e1117; padding: 9px 10px; min-width: 0; }
.formation-detail-plan span { color: #707b8b; font-size: 8px; letter-spacing: .55px; }
.formation-detail-plan strong { color: #d7dce5; font-size: 12px; overflow: hidden; text-overflow: ellipsis; }
.formation-detail-description { margin: 10px 1px 1px; color: #8490a0; font-size: 9px; line-height: 1.55; }
@media (max-width: 740px) {
  .formation-detail-backdrop { padding: 6px; align-items: stretch; }
  .formation-detail-modal { max-height: 100%; padding: 9px; }
  .formation-detail-chart { height: 340px; }
  .formation-detail-plan { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .formation-detail-toolbar { gap: 8px; font-size: 8px; }
}

```

## Vite config

```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8787",
        changeOrigin: true,
      },
    },
  },
  build: {
    target: "es2022",
  },
});
```
