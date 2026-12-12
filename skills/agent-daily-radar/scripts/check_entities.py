#!/usr/bin/env python3
"""实体库 diff：把 assets/entities.json 和线上 GitHub 数据对一遍。

用法:
    python scripts/check_entities.py            # 只看差异
    python scripts/check_entities.py --write    # 把新数据写回 entities.json
    python scripts/check_entities.py --domain product-eng
    python scripts/check_entities.py --json     # 机器可读输出（给 agent 用）

只用标准库；无需 token。优先 ungh.cc（不限额），失败降级 api.github.com。

注意 · 同源原则：两个源的 star 计数有缓存时差（实测 ±100~500），跨源算 delta 会造出假的
「全线下滑」。因此 stars_history 一旦由某个源建立，后续固定用同一源；本脚本的 Δ 仅在连续
多次同源快照之间才有意义，单次运行的 Δ 只是噪声，不要直接写进日报。
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENTITIES = ROOT / "assets" / "entities.json"

SOURCES = (
    ("ungh", "https://ungh.cc/repos/{name}"),
    ("api", "https://api.github.com/repos/{name}"),
)

UA = "agent-daily-radar/2.0 (+https://github.com/)"


def _get(url: str, timeout: int = 20) -> dict:
    req = urllib.request.Request(
        url, headers={"User-Agent": UA, "Accept": "application/json"}
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.load(resp)


def fetch(name: str) -> dict | None:
    """返回 {stars, forks, pushed, created, source}，全失败返回 None。"""
    for tag, tpl in SOURCES:
        try:
            raw = _get(tpl.format(name=name))
        except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, ValueError):
            continue
        if tag == "ungh":
            repo = raw.get("repo") or {}
            if not repo:
                continue
            return {
                "stars": repo.get("stars"),
                "forks": repo.get("forks"),
                "pushed": (repo.get("pushedAt") or "")[:10] or None,
                "created": (repo.get("createdAt") or "")[:10] or None,
                "source": "ungh",
            }
        if "full_name" in raw:
            return {
                "stars": raw.get("stargazers_count"),
                "forks": raw.get("forks_count"),
                "pushed": (raw.get("pushed_at") or "")[:10] or None,
                "created": (raw.get("created_at") or "")[:10] or None,
                "source": "api",
            }
    return None


def days_since(date_str: str | None) -> int | None:
    if not date_str:
        return None
    try:
        d = dt.date.fromisoformat(date_str)
    except ValueError:
        return None
    return (dt.date.today() - d).days


def flag(delta: int | None, age: int | None) -> str:
    marks = []
    if delta is not None and delta > 500:
        marks.append("HOT")
    elif delta is not None and delta > 100:
        marks.append("up")
    if age is not None and age <= 7:
        marks.append("pushed<7d")
    elif age is not None and age > 30:
        marks.append("STALE")
    return ",".join(marks)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true", help="写回 entities.json")
    ap.add_argument("--domain", help="只查某个领域")
    ap.add_argument("--json", action="store_true", help="输出 JSON")
    ap.add_argument("--sleep", type=float, default=0.25, help="请求间隔秒数")
    args = ap.parse_args()

    data = json.loads(ENTITIES.read_text(encoding="utf-8"))
    entities = data["entities"]
    if args.domain:
        entities = [e for e in entities if e.get("domain") == args.domain]

    rows, failed = [], []
    for ent in entities:
        name = ent["full_name"]
        live = fetch(name)
        time.sleep(args.sleep)
        if not live:
            failed.append(name)
            rows.append(
                {
                    "full_name": name,
                    "domain": ent.get("domain"),
                    "stars": None,
                    "delta": None,
                    "pushed": None,
                    "age": None,
                    "flags": "FETCH_FAIL",
                    "source": None,
                }
            )
            continue

        old_stars = ent.get("stars")
        delta = None
        if isinstance(old_stars, int) and isinstance(live["stars"], int):
            delta = live["stars"] - old_stars
        age = days_since(live["pushed"])
        rows.append(
            {
                "full_name": name,
                "domain": ent.get("domain"),
                "stars": live["stars"],
                "delta": delta,
                "pushed": live["pushed"],
                "age": age,
                "flags": flag(delta, age),
                "source": live["source"],
            }
        )

        if args.write:
            ent["stars"] = live["stars"]
            ent["forks"] = live["forks"]
            ent["pushed"] = live["pushed"]
            ent["created"] = ent.get("created") or live["created"]
            ent["verified_at"] = dt.date.today().isoformat()
            hist = ent.setdefault("stars_history", [])
            hist.append({"date": dt.date.today().isoformat(), "stars": live["stars"]})
            ent["stars_history"] = hist[-30:]

    if args.write:
        data["meta"]["updated_at"] = dt.date.today().isoformat()
        ENTITIES.write_text(
            json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )

    if args.json:
        print(json.dumps({"rows": rows, "failed": failed}, ensure_ascii=False, indent=2))
        return 0

    w = max((len(r["full_name"]) for r in rows), default=10)
    print(f"{'repo'.ljust(w)}  {'domain':<12} {'stars':>8} {'Δ':>7} {'pushed':<10} {'age':>4}  flags")
    print("-" * (w + 55))
    for r in sorted(rows, key=lambda x: (x["domain"] or "", -(x["stars"] or 0))):
        d = "" if r["delta"] is None else f"{r['delta']:+d}"
        print(
            f"{r['full_name'].ljust(w)}  {(r['domain'] or '-'):<12} "
            f"{('' if r['stars'] is None else r['stars']):>8} {d:>7} "
            f"{(r['pushed'] or '-'):<10} {('' if r['age'] is None else r['age']):>4}  {r['flags']}"
        )

    if failed:
        print(f"\n! {len(failed)} 个拉取失败：{', '.join(failed)}", file=sys.stderr)

    # 提醒：本周该复核但库里缺 growth 的项
    stale = [r for r in rows if r["age"] is not None and r["age"] > 7]
    if stale:
        print(f"\n提醒：{len(stale)} 个项目近 7 天无 push（已在 flags 标 STALE）")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
