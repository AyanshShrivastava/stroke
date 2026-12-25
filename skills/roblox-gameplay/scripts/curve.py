"""Normalize a single reference segment and compare it with measured strategy runs."""

import argparse
import csv
import math
import statistics
from pathlib import Path

IGNORE = {
    "cut",
    "edit",
    "prompt",
    "offer",
    "shop",
    "declined",
    "dismiss",
    "stat",
    "start",
    "world",
    "loss",
}


def read(path, required):
    with Path(path).open(encoding="utf-8-sig", newline="") as f:
        data = csv.DictReader(f)
        if not required.issubset(data.fieldnames or []):
            raise ValueError(
                "Missing columns: "
                + ", ".join(sorted(required - set(data.fieldnames or [])))
            )
        return list(data)


def seconds(s):
    n = float(s)
    if not math.isfinite(n) or n < 0:
        raise ValueError("Expected finite nonnegative time")
    return n


def choose(available, choice, flag):
    if choice is None and len(available) == 1:
        return next(iter(available))
    if choice not in available:
        raise ValueError(f"Select {flag} from {sorted(available)}")
    return choice


def targets(path, run=None, segment=None):
    data = read(path, {"video_seconds", "event", "item", "evidence"})

    def identity(r):
        return r.get("run_id") or r.get("source") or "single"

    run = choose({identity(r) for r in data}, run, "--run")
    rows = [r for r in data if identity(r) == run]
    if len({r.get("game_url") for r in rows}) > 1:
        raise ValueError("Multiple games in a single run")
    if any(r.get("schema_version", "1") != "1" for r in rows):
        raise ValueError("Unsupported CSV version")
    group = 1
    segments = {}
    for row in rows:
        if row["event"] in ("cut", "edit"):
            group += 1
        key = row.get("segment") or str(group)
        segments.setdefault(key, []).append(row)
    segment = choose(set(segments), segment, "--segment")
    rows = segments[segment]
    ts = [seconds(r["video_seconds"]) for r in rows]
    if sorted(ts) != ts:
        raise ValueError("Unordered recording")
    start = ts[0]
    if any(r["event"] in ("cut", "edit") for r in rows[1:]):
        raise ValueError("Internal cut in segment")
    anchors = [seconds(r["video_seconds"]) for r in rows if r["event"] == "start"]
    if anchors:
        start = anchors[0]
        anchor = "visible start"
    else:
        anchor = "relative only"
    result = []
    prev = 0
    for i, (t, r) in enumerate(zip(ts, rows), 1):
        event = r["event"]
        if t < start or event in IGNORE:
            continue
        elapsed = t - start
        result.append(
            dict(
                target_id=f"s{segment}-r{i}",
                source_seconds=t,
                target_seconds=elapsed,
                interval_seconds=round(elapsed - prev, 4),
                event=event,
                item=r["item"],
                amount=r.get("amount", r.get("game_cash_spent", "")),
                currency=r.get("currency", "Cash" if r.get("game_cash_spent") else ""),
                evidence=r["evidence"],
                status=r.get("status", "reviewed" if r.get("source") else "unknown"),
                anchor=anchor,
            )
        )
        prev = elapsed
    if not result:
        raise ValueError("No milestone candidates. Inspect the source before fitting.")
    return result


def compare(target, mapping, observed):
    links = read(mapping, {"target_id", "game_event"})
    names = {r["target_id"]: r["game_event"] for r in links}
    if (
        not names
        or len(names) != len(links)
        or len(set(names.values())) != len(links)
        or not all(names.values())
        or not set(names) <= {t["target_id"] for t in target}
    ):
        raise ValueError("Map valid target IDs to unique, nonempty event keys")
    trials = {}
    for r in read(observed, {"strategy", "run_id", "game_event", "seconds"}):
        if not all(r[k] for k in ("strategy", "run_id", "game_event")):
            raise ValueError("Incomplete trial")
        trial = trials.setdefault(r["strategy"], {}).setdefault(r["run_id"], {})
        key = r["game_event"]
        if key in trial:
            raise ValueError("Duplicate event key. Number repeated actions.")
        trial[key] = seconds(r["seconds"])
    if not trials or any(
        run.get("start") != 0 for runs in trials.values() for run in runs.values()
    ):
        raise ValueError("Every trial needs start at zero")
    out = []
    for strategy, runs in trials.items():
        for t in target:
            key = names.get(t["target_id"])
            if not key:
                continue
            hits = [r[key] for r in runs.values() if key in r]
            mid = statistics.median(hits) if hits else None
            out.append(
                {
                    **t,
                    "strategy": strategy,
                    "game_event": key,
                    "reached": len(hits),
                    "trials": len(runs),
                    "median_s": mid,
                    "min_s": min(hits, default=None),
                    "max_s": max(hits, default=None),
                    "delta_s": round(mid - t["target_seconds"], 4) if hits else None,
                }
            )
    return out


def safe(v):
    if isinstance(v, str) and v.lstrip().startswith(
        ("=", "+", "-", "@", "＝", "＋", "－", "＠")
    ):
        return "'" + v
    return v


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("reference", type=Path)
    for key in ("segment", "run", "mapping", "observed"):
        p.add_argument("--" + key)
    p.add_argument("--out", type=Path, required=True)
    a = p.parse_args()
    if bool(a.mapping) != bool(a.observed):
        p.error("Provide --mapping and --observed together")
    try:
        result = targets(a.reference, a.run, a.segment)
        if a.mapping:
            result = compare(result, a.mapping, a.observed)
        with a.out.open("x", encoding="utf-8-sig", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=list(result[0]))
            writer.writeheader()
            writer.writerows({k: safe(v) for k, v in row.items()} for row in result)
    except (ValueError, OSError, csv.Error) as e:
        p.error(str(e))
    print(
        f"{len(result)} rows. Anchor: {result[0]['anchor']}. Review evidence before using model estimates."
    )


if __name__ == "__main__":
    main()
