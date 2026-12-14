import datetime
import json
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
JSON_PATH = ROOT / "docs/research/level-breakout-backtest-2026-12-14.json"
MD_PATH = ROOT / "docs/research/level-breakout-backtest-2026-12-14.md"
REPS = 12000
BLOCK_DAYS = 7
SEED = 314159


def quantile(values, probability):
    ordered = sorted(values)
    index = min(len(ordered) - 1, int((len(ordered) - 1) * probability))
    return ordered[index]


def main():
    report = json.loads(JSON_PATH.read_text())
    selected = report["selected"]
    rows = [row for row in selected["trades"] if row["split"] == "holdout"]
    if not rows:
        raise SystemExit("No selected-strategy holdout trades to bootstrap")

    holdout_from = datetime.datetime.fromisoformat(
        report["settings"]["holdoutFrom"].replace("Z", "+00:00")
    ).date()
    # Include the full holdout archive window, including dates with zero trades.
    coverage_end = max(
        datetime.datetime.fromisoformat(item["to"].replace("Z", "+00:00")).date()
        for item in report["coverage"]
    )
    holdout_to = coverage_end
    day_keys = []
    day = holdout_from
    while day <= holdout_to:
        day_keys.append(day.isoformat())
        day += datetime.timedelta(days=1)

    daily = {key: [0.0, 0.0, 0] for key in day_keys}
    for row in rows:
        key = datetime.datetime.fromtimestamp(
            row["entryTime"], datetime.timezone.utc
        ).date().isoformat()
        daily[key][0] += row["netR"]
        daily[key][1] += row["grossR"]
        daily[key][2] += 1

    rng = random.Random(SEED)
    block_count = (len(day_keys) + BLOCK_DAYS - 1) // BLOCK_DAYS
    net_samples = []
    gross_samples = []
    for _ in range(REPS):
        total_net = 0.0
        total_gross = 0.0
        total_count = 0
        for _block in range(block_count):
            start = rng.randrange(0, len(day_keys) - BLOCK_DAYS + 1)
            for key in day_keys[start:start + BLOCK_DAYS]:
                net_sum, gross_sum, count = daily[key]
                total_net += net_sum
                total_gross += gross_sum
                total_count += count
        if total_count:
            net_samples.append(total_net / total_count)
            gross_samples.append(total_gross / total_count)

    net_mean = sum(row["netR"] for row in rows) / len(rows)
    gross_mean = sum(row["grossR"] for row in rows) / len(rows)
    result = {
        "strategy": selected["id"],
        "trades": len(rows),
        "holdoutDays": len(day_keys),
        "method": "Seven-day moving-block bootstrap over synchronous UTC calendar-day clusters; all six symbols and both chart timeframes remain together within each day.",
        "blockDays": BLOCK_DAYS,
        "replicates": len(net_samples),
        "seed": SEED,
        "netExpectancyR": net_mean,
        "netCi95LowerR": quantile(net_samples, 0.025),
        "netCi95UpperR": quantile(net_samples, 0.975),
        "grossExpectancyR": gross_mean,
        "grossCi95LowerR": quantile(gross_samples, 0.025),
        "grossCi95UpperR": quantile(gross_samples, 0.975),
        "bootstrapProbabilityNetPositive": sum(value > 0 for value in net_samples) / len(net_samples),
        "caveat": "This is a robustness interval, not an independence-based p-value. It retains short weekly clustering and same-day cross-asset dependence, but cannot remove overlap dependence, model error or unobserved market regimes.",
    }
    selected["holdoutBootstrap"] = result
    report["selected"] = selected
    JSON_PATH.write_text(json.dumps(report, indent=2) + "\n")

    lines = [
        "## Holdout robustness — 7-day moving-block bootstrap",
        "",
        f"- Strategy: {selected['id']}.",
        f"- {len(day_keys)} UTC calendar days; {REPS:,} replicates; 7-day moving blocks.",
        "- All six contracts and both chart timeframes are resampled together by day.",
        "- Confidence intervals are for mean R per trade; P(net > 0) is the bootstrap share of positive-expectancy samples, not a p-value.",
        "",
        "| Holdout trades | Net exp. | Net 95% CI | Gross exp. | Gross 95% CI | P(net > 0) |",
        "|---:|---:|---:|---:|---:|---:|",
        f"| {len(rows)} | {net_mean:+.3f}R | [{result['netCi95LowerR']:+.3f}, {result['netCi95UpperR']:+.3f}] | {gross_mean:+.3f}R | [{result['grossCi95LowerR']:+.3f}, {result['grossCi95UpperR']:+.3f}] | {result['bootstrapProbabilityNetPositive']:.3f} |",
        "",
        result["caveat"],
        "",
    ]
    markdown = MD_PATH.read_text()
    marker = "## Limitations"
    if marker not in markdown:
        raise SystemExit("Cannot find Limitations section in report")
    before, after = markdown.split(marker, 1)
    bootstrap_marker = "## Holdout robustness — 7-day moving-block bootstrap"
    if bootstrap_marker in before:
        before = before[:before.index(bootstrap_marker)]
    MD_PATH.write_text(before + "\n".join(lines) + marker + after)

    print(json.dumps({"bootstrap": result, "markdown": str(MD_PATH), "json": str(JSON_PATH)}, indent=2))


if __name__ == "__main__":
    main()
