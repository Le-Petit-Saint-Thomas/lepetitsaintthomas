#!/usr/bin/env python3
"""Repeatable weekly AEO (AI Search Share-of-Voice) benchmark runner via `treg`.

Runs the fixed 28-prompt Vendée benchmark (2 runs per tool across ChatGPT,
Gemini, Google AI Mode, Google AI Overview, and Perplexity) in under ~$1/run,
scores unbranded share of voice, synergy & English tourist visibility, and
flags branded factual hallucinations against the Dec 2026 baseline.

Usage:
  # Dry run (validates prompt catalog, checks `treg` CLI, zero spend):
  python3 scripts/check-aeo.py --dry-run

  # Score an existing raw answers folder without making new API calls:
  python3 scripts/check-aeo.py --score-only /Users/maximebourmaud/Work/lepetitsaintthomas/rea/raw/answers

  # Full benchmark run (2 runs x 5 tools x 28 prompts = 280 calls, ~<$1):
  python3 scripts/check-aeo.py --output-dir reports/aeo/$(date +%Y-%m-%d)
"""

from __future__ import annotations

import argparse
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
from typing import Any

TOOLS = ("chatgpt", "gemini", "ai_mode", "ai_overview", "perplexity")

# Approximate per-call cost estimates in USD for dry-run budgeting.
ESTIMATED_COST_USD = {
    "chatgpt": 0.0025,
    "gemini": 0.0020,
    "ai_mode": 0.0025,
    "ai_overview": 0.0015,
    "perplexity": 0.0015,
}

# Dec 2026 baseline reference metrics from rea/ baseline audit.
BASELINE_DEC_2026 = {
    "restaurant_unbranded_pct": 17.3,
    "restaurant_unbranded_hits": 23,
    "restaurant_unbranded_total": 133,
    "housing_unbranded_pct": 4.2,
    "housing_unbranded_hits": 5,
    "housing_unbranded_total": 118,
    "synergy_hits": 0,
    "synergy_total": 20,
    "english_restaurant_hits": 0,
    "english_restaurant_total": 9,
}

TARGETS = {
    "restaurant_unbranded_pct": 45.0,
    "housing_unbranded_pct": 30.0,
    "branded_hallucinations": 0,
}

RESTAURANT_PATTERN = re.compile(
    r"petit\s+saint[- ]thomas|lepetitsaintthomas\.com", re.IGNORECASE
)
HOUSING_PATTERN = re.compile(
    r"clos\s+du\s+petit\s+saint[- ]thomas|leclosdupetitsaintthomas\.com|villa\s+arty|atelier\s+d['’]artistes",
    re.IGNORECASE,
)

# Known branded hallucinations to track down to 0%.
HALLUCINATION_PATTERNS: dict[str, re.Pattern[str]] = {
    "patio_80m2": re.compile(r"\b80\s*m(?:²|2)\b", re.IGNORECASE),
    "capacity_18": re.compile(
        r"\b18\s*(?:personnes|couchages|invités|guests|beds)\b", re.IGNORECASE
    ),
    "capacity_20_25": re.compile(
        r"\b20\s*[–-]\s*25\s*(?:personnes|couchages|guests)\b", re.IGNORECASE
    ),
    "multi_hectare_park": re.compile(
        r"parc\s+de\s+plusieurs\s+hectares|plusieurs\s+hectares", re.IGNORECASE
    ),
}


def default_prompts_path() -> Path:
    repo_prompts = Path(__file__).resolve().parent.parent / "docs/seo/aeo-prompts.json"
    if repo_prompts.exists():
        return repo_prompts
    return Path("/Users/maximebourmaud/Work/lepetitsaintthomas/rea/prompts.json")


def extract_answer(tool: str, raw: Any) -> tuple[str, list[str], bool]:
    """Normalize (text, cited_urls, served) across all 5 AI search tools."""
    if not isinstance(raw, dict):
        return "", [], False

    if tool in ("chatgpt", "gemini", "ai_mode"):
        res = raw.get("result") or {}
        text = res.get("text") or res.get("markdown") or ""
        sources = res.get("sources") or []
        urls = [s.get("url") for s in sources if isinstance(s, dict) and s.get("url")]
        return text, urls, bool(text.strip())

    if tool == "ai_overview":
        aio = raw.get("ai_overview")
        if not isinstance(aio, dict):
            return "", [], False
        parts: list[str] = []
        if isinstance(aio.get("text"), str):
            parts.append(aio["text"])
        for blk in aio.get("text_blocks") or []:
            if isinstance(blk, dict):
                if blk.get("snippet"):
                    parts.append(str(blk["snippet"]))
                for li in blk.get("list") or []:
                    if isinstance(li, dict):
                        parts.append(f"{li.get('title') or ''} {li.get('snippet') or ''}")
        refs = aio.get("references") or []
        urls = [
            r.get("link") or r.get("url")
            for r in refs
            if isinstance(r, dict) and (r.get("link") or r.get("url"))
        ]
        text = "\n".join(parts).strip()
        return text, urls, bool(text)

    if tool == "perplexity":
        parts = []
        urls = []
        for out in raw.get("output") or []:
            if not isinstance(out, dict):
                continue
            if out.get("type") == "message":
                for content in out.get("content") or []:
                    if isinstance(content, dict):
                        if content.get("text"):
                            parts.append(str(content["text"]))
                        for ann in content.get("annotations") or []:
                            if isinstance(ann, dict) and ann.get("url"):
                                urls.append(str(ann["url"]))
            elif out.get("type") == "search_results":
                for sr in out.get("results") or []:
                    if isinstance(sr, dict) and sr.get("url"):
                        urls.append(str(sr["url"]))
        text = "\n".join(parts).strip()
        return text, list(dict.fromkeys(urls)), bool(text)

    return "", [], False


def build_treg_cmd(item: dict[str, Any], tool: str, run_num: int) -> list[str]:
    prompt = item["prompt"]
    country = item["country"]
    lang = item["lang"]

    if tool == "chatgpt":
        body: dict[str, Any] = {"prompt": prompt, "country": country}
        if run_num == 1:
            body["include"] = {"searchQueries": True}
        return [
            "treg",
            "call",
            "cloro.ai-search.chatgpt.scrape",
            "--method",
            "POST",
            "--data",
            json.dumps(body),
        ]

    if tool == "gemini":
        body = {"prompt": prompt, "country": country}
        return [
            "treg",
            "call",
            "cloro.ai-search.gemini.scrape",
            "--method",
            "POST",
            "--data",
            json.dumps(body),
        ]

    if tool == "ai_mode":
        body = {"prompt": prompt, "gl": country, "hl": lang}
        return [
            "treg",
            "call",
            "cloro.google.serp.ai_mode",
            "--method",
            "POST",
            "--data",
            json.dumps(body),
        ]

    if tool == "ai_overview":
        return [
            "treg",
            "call",
            "litescrape.google.serp.ai_overview",
            "--query",
            f"q={prompt}",
            "--query",
            f"hl={lang}",
            "--query",
            f"gl={country.lower()}",
        ]

    if tool == "perplexity":
        body = {
            "preset": "fast",
            "input": prompt,
            "max_steps": 1,
            "max_output_tokens": 360,
        }
        return [
            "treg",
            "call",
            "perplexity.web.answer.fast",
            "--method",
            "POST",
            "--data",
            json.dumps(body),
        ]

    raise ValueError(f"Unsupported tool: {tool}")


def run_one(
    answers_dir: Path, item: dict[str, Any], tool: str, run_num: int
) -> tuple[str, str, int, str]:
    out_file = answers_dir / f"{item['id']}__{tool}__r{run_num}.json"
    if out_file.exists() and out_file.stat().st_size > 50:
        return (item["id"], tool, run_num, "cached")

    cmd = build_treg_cmd(item, tool, run_num)
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=90, check=False)
        if proc.returncode == 0 and proc.stdout.strip():
            out_file.write_text(proc.stdout, encoding="utf-8")
            return (item["id"], tool, run_num, "ok")
        err_file = answers_dir / f"{item['id']}__{tool}__r{run_num}.err"
        err_file.write_text(
            f"RC={proc.returncode}\nSTDOUT={proc.stdout[:500]}\nSTDERR={proc.stderr[:500]}",
            encoding="utf-8",
        )
        return (item["id"], tool, run_num, f"err:{proc.returncode}")
    except Exception as exc:  # noqa: BLE001
        return (item["id"], tool, run_num, f"exc:{exc}")


def score_answers(answers_dir: Path, prompts: list[dict[str, Any]]) -> dict[str, Any]:
    prompt_map = {p["id"]: p for p in prompts}

    rest_hits = rest_total = 0
    hous_hits = hous_total = 0
    syn_rest_hits = syn_hous_hits = syn_total = 0
    en_rest_hits = en_rest_total = 0
    en_hous_hits = en_hous_total = 0
    hallucinations: list[dict[str, Any]] = []
    by_tool: dict[str, Counter[str]] = defaultdict(Counter)

    for path in sorted(answers_dir.glob("*.json")):
        parts = path.stem.split("__")
        if len(parts) != 3:
            continue
        pid, tool, rstr = parts
        pinfo = prompt_map.get(pid)
        if not pinfo:
            continue
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            continue

        text, urls, served = extract_answer(tool, raw)
        by_tool[tool]["files"] += 1
        if not served:
            continue
        by_tool[tool]["served"] += 1

        combined = f"{text}\n{' '.join(urls)}"
        has_rest = bool(RESTAURANT_PATTERN.search(combined))
        has_hous = bool(HOUSING_PATTERN.search(combined))

        pillar = pinfo["pillar"]
        branded = bool(pinfo["branded"])
        lang = pinfo["lang"]

        if branded:
            for label, pat in HALLUCINATION_PATTERNS.items():
                if pat.search(text):
                    hallucinations.append(
                        {
                            "file": path.name,
                            "prompt_id": pid,
                            "tool": tool,
                            "run": rstr,
                            "hallucination": label,
                        }
                    )
            continue

        if pillar in ("restaurant", "synergy"):
            rest_total += 1
            if has_rest:
                rest_hits += 1
                by_tool[tool]["restaurant_hits"] += 1

        if pillar in ("housing", "synergy"):
            hous_total += 1
            if has_hous:
                hous_hits += 1
                by_tool[tool]["housing_hits"] += 1

        if pillar == "synergy":
            syn_total += 1
            if has_rest:
                syn_rest_hits += 1
            if has_hous:
                syn_hous_hits += 1

        if lang == "en" and pillar == "restaurant":
            en_rest_total += 1
            if has_rest:
                en_rest_hits += 1

        if lang == "en" and pillar == "housing":
            en_hous_total += 1
            if has_hous:
                en_hous_hits += 1

    def pct(num: int, den: int) -> float:
        return round((num / den) * 100.0, 1) if den else 0.0

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "answers_dir": str(answers_dir),
        "restaurant_unbranded": {
            "hits": rest_hits,
            "total": rest_total,
            "pct": pct(rest_hits, rest_total),
            "baseline_pct": BASELINE_DEC_2026["restaurant_unbranded_pct"],
            "target_pct": TARGETS["restaurant_unbranded_pct"],
        },
        "housing_unbranded": {
            "hits": hous_hits,
            "total": hous_total,
            "pct": pct(hous_hits, hous_total),
            "baseline_pct": BASELINE_DEC_2026["housing_unbranded_pct"],
            "target_pct": TARGETS["housing_unbranded_pct"],
        },
        "synergy": {
            "restaurant_hits": syn_rest_hits,
            "housing_hits": syn_hous_hits,
            "total": syn_total,
        },
        "english_tourist": {
            "restaurant_hits": en_rest_hits,
            "restaurant_total": en_rest_total,
            "housing_hits": en_hous_hits,
            "housing_total": en_hous_total,
        },
        "branded_hallucinations": {
            "count": len(hallucinations),
            "target": TARGETS["branded_hallucinations"],
            "findings": hallucinations,
        },
        "by_tool": {tool: dict(counts) for tool, counts in sorted(by_tool.items())},
    }


def print_summary(summary: dict[str, Any]) -> None:
    r = summary["restaurant_unbranded"]
    h = summary["housing_unbranded"]
    s = summary["synergy"]
    e = summary["english_tourist"]
    hal = summary["branded_hallucinations"]

    print("\n=== Vendée AEO Share-of-Voice Scoreboard ===")
    print(
        f"Le Petit Saint Thomas (unbranded): {r['hits']}/{r['total']} ({r['pct']}%) "
        f"[baseline {r['baseline_pct']}% -> target >={r['target_pct']}%]"
    )
    print(
        f"Le Clos du Petit Saint Thomas (unbranded): {h['hits']}/{h['total']} ({h['pct']}%) "
        f"[baseline {h['baseline_pct']}% -> target >={h['target_pct']}%]"
    )
    print(
        f"Cross-domain synergy prompts: Restaurant {s['restaurant_hits']}/{s['total']} | "
        f"Le Clos {s['housing_hits']}/{s['total']} [baseline 0/20]"
    )
    print(
        f"English tourist prompts: Restaurant {e['restaurant_hits']}/{e['restaurant_total']} | "
        f"Le Clos {e['housing_hits']}/{e['housing_total']}"
    )
    print(
        f"Branded factual hallucinations: {hal['count']} [target {hal['target']}]"
    )
    for finding in hal["findings"][:10]:
        print(
            f"  - {finding['prompt_id']} ({finding['tool']} {finding['run']}): {finding['hallucination']}"
        )


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Run or score the 28-prompt Vendée AEO benchmark via treg."
    )
    parser.add_argument(
        "--prompts",
        type=Path,
        default=default_prompts_path(),
        help="Path to the 28-prompt benchmark JSON file.",
    )
    parser.add_argument(
        "--runs",
        type=int,
        default=2,
        help="Runs per tool per prompt (default: 2).",
    )
    parser.add_argument(
        "--tools",
        nargs="+",
        choices=TOOLS,
        default=list(TOOLS),
        help="AI search tools to query.",
    )
    parser.add_argument(
        "--workers",
        type=int,
        default=8,
        help="Concurrent treg calls (default: 8).",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=None,
        help="Directory to write raw answers and summary.json.",
    )
    parser.add_argument(
        "--score-only",
        type=Path,
        default=None,
        help="Score an existing raw answers folder without calling treg.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate prompts, check treg availability, and estimate cost without calling APIs.",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    if not args.prompts.exists():
        print(f"Error: prompts file not found: {args.prompts}", file=sys.stderr)
        return 1

    prompts: list[dict[str, Any]] = json.loads(args.prompts.read_text(encoding="utf-8"))
    if args.score_only:
        if not args.score_only.exists():
            print(f"Error: answers directory not found: {args.score_only}", file=sys.stderr)
            return 1
        summary = score_answers(args.score_only, prompts)
        print_summary(summary)
        if args.output_dir:
            args.output_dir.mkdir(parents=True, exist_ok=True)
            (args.output_dir / "summary.json").write_text(
                json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8"
            )
        return 0

    total_calls = len(prompts) * len(args.tools) * args.runs
    est_cost = sum(ESTIMATED_COST_USD[t] for t in args.tools) * len(prompts) * args.runs
    treg_path = shutil.which("treg")

    if args.dry_run:
        pillars = Counter(p["pillar"] for p in prompts)
        print(f"Prompts loaded: {len(prompts)} from {args.prompts}")
        print(f"Pillars: {dict(pillars)}")
        print(f"Tools ({len(args.tools)}): {', '.join(args.tools)} x {args.runs} runs")
        print(f"Total calls: {total_calls} | Estimated cost: ~${est_cost:.2f} USD")
        print(f"treg CLI: {treg_path or 'NOT FOUND in PATH'}")
        return 0

    if not treg_path:
        print("Error: `treg` CLI is not installed or not in PATH.", file=sys.stderr)
        return 1

    out_dir = args.output_dir or Path("reports/aeo") / datetime.now(timezone.utc).strftime("%Y-%m-%d")
    answers_dir = out_dir / "answers"
    answers_dir.mkdir(parents=True, exist_ok=True)

    jobs = [
        (item, tool, run_num)
        for run_num in range(1, args.runs + 1)
        for tool in args.tools
        for item in prompts
    ]

    ok = err = cached = 0
    with ThreadPoolExecutor(max_workers=args.workers) as executor:
        futures = [executor.submit(run_one, answers_dir, *job) for job in jobs]
        for idx, fut in enumerate(as_completed(futures), 1):
            _, _, _, status = fut.result()
            if status == "ok":
                ok += 1
            elif status == "cached":
                cached += 1
            else:
                err += 1
            if idx % 25 == 0 or idx == len(jobs):
                print(
                    f"Progress {idx}/{len(jobs)}: ok={ok} cached={cached} err={err}",
                    flush=True,
                )

    summary = score_answers(answers_dir, prompts)
    (out_dir / "summary.json").write_text(
        json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    print_summary(summary)
    print(f"\nSaved full summary to {out_dir / 'summary.json'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
