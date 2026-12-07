# FoWi

FoWi is an independent market-formation scanner and chart workspace inspired by the observable workflows of professional crypto screeners.

## Project goal

Build a scanner that continuously detects actionable market structures across exchanges and symbols, draws the source levels/lines/zones on a linked chart, records the original detection snapshot, and sends concise Telegram/Desktop alerts.

## Current status

- Research baseline and reference screenshots are stored in [`docs/research/`](docs/research/).
- The Digash visual/functional reference index is [`docs/research/digash-reference-index.md`](docs/research/digash-reference-index.md).
- Formation detector requirements are outlined in [`docs/research/formation-detectors.md`](docs/research/formation-detectors.md).
- No live scanner, trading execution, or signal engine is implemented yet.

## Guiding principle

Recreate the observable workflow and convenience, not proprietary source code. Formation rules in FoWi must be explicit, testable, configurable, and tracked against historical outcomes. Signals are analytical events, not trading instructions.
