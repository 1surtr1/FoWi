import json
import random
import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
JSON_PATH = ROOT / "docs/research/formation-backtest-v2-2026-12-14.json"
MD_PATH = ROOT / "docs/research/formation-backtest-v2-2026-12-14.md"
REPS = 12000
BLOCK_DAYS = 7
SEED = 271828

def quantile(values, p):
    ordered = sorted(values)
    index = min(len(ordered) - 1, int((len(ordered) - 1) * p))
    return ordered[index]

def main():
    report = json.loads(JSON_PATH.read_text())
    rows = [row for row in report["trades"] if row["split"] == "holdout"]
    holdout_from = datetime.datetime.fromisoformat(report["settings"]["holdoutFrom"].replace("Z", "+00:00")).date()
    holdout_to = max(datetime.datetime.fromtimestamp(row["triggerTime"], datetime.timezone.utc).date() for row in rows)
    day_keys = []
    day = holdout_from
    while day <= holdout_to:
        day_keys.append(day.isoformat())
        day += datetime.timedelta(days=1)

    kinds = ["ALL", "Level bounce", "Level fakeout", "Retest", "MSS", "BOS", "Trendline", "Trendline break", "Consolidation"]
    results = []
    for kind_index, kind in enumerate(kinds):
        selected = [row for row in rows if kind == "ALL" or row["kind"] == kind]
        daily = {day: [0.0, 0.0, 0] for day in day_keys}
        for row in selected:
            day = datetime.datetime.fromtimestamp(row["triggerTime"], datetime.timezone.utc).date().isoformat()
            daily[day][0] += row["netR"]
            daily[day][1] += row["grossR"]
            daily[day][2] += 1

        rng = random.Random(SEED + kind_index)
        block_count = (len(day_keys) + BLOCK_DAYS - 1) // BLOCK_DAYS
        net_samples = []
        gross_samples = []
        for _ in range(REPS):
            total_net = 0.0
            total_gross = 0.0
            total_count = 0
            for _block in range(block_count):
                start_index = rng.randrange(0, len(day_keys) - BLOCK_DAYS + 1)
                for day in day_keys[start_index:start_index + BLOCK_DAYS]:
                    net_sum, gross_sum, count = daily[day]
                    total_net += net_sum
                    total_gross += gross_sum
                    total_count += count
            if total_count:
                net_samples.append(total_net / total_count)
                gross_samples.append(total_gross / total_count)

        count = len(selected)
        result = {
            "formation": kind,
            "trades": count,
            "netExpectancyR": sum(row["netR"] for row in selected) / count if count else None,
            "netCi95LowerR": quantile(net_samples, 0.025),
            "netCi95UpperR": quantile(net_samples, 0.975),
            "grossExpectancyR": sum(row["grossR"] for row in selected) / count if count else None,
            "grossCi95LowerR": quantile(gross_samples, 0.025),
            "grossCi95UpperR": quantile(gross_samples, 0.975),
            "bootstrapProbabilityNetPositive": sum(value > 0 for value in net_samples) / len(net_samples),
            "replicates": len(net_samples),
            "blockDays": BLOCK_DAYS,
        }
        results.append(result)

    report["holdoutBlockBootstrap"] = {
        "method": "Moving-block bootstrap over synchronous UTC calendar-day clusters; all symbols/timeframes are kept together within each day.",
        "blockDays": BLOCK_DAYS,
        "replicates": REPS,
        "seed": SEED,
        "holdoutDays": len(day_keys),
        "results": results,
        "caveat": "This is a robustness interval, not a formal independence-based p-value. It preserves cross-asset same-day dependence and short weekly clustering, but cannot eliminate dependence from overlapping trade horizons or unobserved market regimes.",
    }
    JSON_PATH.write_text(json.dumps(report, indent=2) + "\n")

    lines = [
        "## Holdout robustness — 7-day moving-block bootstrap",
        "",
        f"- {len(day_keys)} UTC calendar days; {REPS:,} replicates; 7-day moving blocks.",
        "- All contracts and both timeframes are resampled together by day to preserve same-day cross-asset dependence.",
        "- Confidence intervals are for mean R per trade; P(net > 0) is the share of bootstrap replicates with positive net expectancy, not a p-value.",
        "",
        "| Formation | Trades | Net exp. | Net 95% CI | Gross exp. | Gross 95% CI | P(net > 0) |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    for row in results:
        lines.append(
            f"| {row['formation']} | {row['trades']} | {row['netExpectancyR']:+.3f}R "
            f"| [{row['netCi95LowerR']:+.3f}, {row['netCi95UpperR']:+.3f}] "
            f"| {row['grossExpectancyR']:+.3f}R "
            f"| [{row['grossCi95LowerR']:+.3f}, {row['grossCi95UpperR']:+.3f}] "
            f"| {row['bootstrapProbabilityNetPositive']:.3f} |"
        )
    lines += [
        "",
        "The block bootstrap accounts for some serial and cross-asset clustering. It does not make the trades independent and cannot correct for the restricted six-contract universe, the one-year sample, or unobserved execution conditions.",
        "",
    ]
    markdown = MD_PATH.read_text()
    marker = "## Limitations"
    if marker not in markdown:
        raise SystemExit("Cannot find Limitations section in report")
    before, after = markdown.split(marker, 1)
    if "## Holdout robustness — 7-day moving-block bootstrap" in before:
        before = before[:before.index("## Holdout robustness — 7-day moving-block bootstrap")]
    MD_PATH.write_text(before + "\n".join(lines) + marker + after)

    print(json.dumps({"bootstrap": report["holdoutBlockBootstrap"], "markdown": str(MD_PATH), "json": str(JSON_PATH)}, indent=2))

if __name__ == "__main__":
    main()
