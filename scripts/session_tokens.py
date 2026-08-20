#!/usr/bin/env python3
"""Token usage breakdown for a Claude Code session transcript.

Reads the local session JSONL log (the one Claude Code already writes to
~/.claude/projects/<slug>/*.jsonl) and reports real API usage numbers —
no estimates, no guessing.

Default: one row per individual API call (each call = one round trip to
the model, several of which usually happen within a single prompt/response
turn, e.g. for tool use loops).

Usage:
    python3 scripts/session_tokens.py              # per-call, latest session
    python3 scripts/session_tokens.py --summary    # rolled up per prompt instead
    python3 scripts/session_tokens.py <path.jsonl>  # specific transcript
"""
import json
import sys
from pathlib import Path


def find_latest_transcript():
    import re

    cwd_slug = re.sub(r"[^A-Za-z0-9]", "-", str(Path.cwd()))
    log_dir = Path.home() / ".claude" / "projects" / cwd_slug
    files = sorted(log_dir.glob("*.jsonl"), key=lambda p: p.stat().st_mtime)
    if not files:
        raise SystemExit(f"No transcripts found in {log_dir}")
    return files[-1]


def extract_text(content):
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        for block in content:
            if isinstance(block, dict) and block.get("type") == "text":
                return block.get("text", "")
    return ""


def parse(path):
    """Returns (prompt_labels: {order: label}, calls: [dict]) in chronological order."""
    lines = path.read_text().splitlines()

    prompt_labels = {}
    order = 0
    current_prompt_id = None
    prompt_order_by_id = {}
    seen_request_ids = set()
    calls = []

    for line in lines:
        if not line.strip():
            continue
        obj = json.loads(line)
        prompt_id = obj.get("promptId")

        if obj.get("type") == "user" and prompt_id:
            if prompt_id not in prompt_order_by_id:
                order += 1
                prompt_order_by_id[prompt_id] = order
                text = extract_text(obj.get("message", {}).get("content"))
                prompt_labels[order] = text.strip().replace("\n", " ")[:55] if text.strip() else "(tool result / continuation)"
            current_prompt_id = prompt_id
            if prompt_labels[prompt_order_by_id[prompt_id]] == "(tool result / continuation)":
                text = extract_text(obj.get("message", {}).get("content"))
                if text.strip():
                    prompt_labels[prompt_order_by_id[prompt_id]] = text.strip().replace("\n", " ")[:55]

        if obj.get("type") == "assistant" and current_prompt_id:
            usage = obj.get("message", {}).get("usage")
            req_id = obj.get("requestId")
            if usage and req_id and req_id not in seen_request_ids:
                seen_request_ids.add(req_id)
                calls.append({
                    "prompt_order": prompt_order_by_id[current_prompt_id],
                    "req_id": req_id,
                    "model": obj.get("message", {}).get("model", "?"),
                    "input": usage.get("input_tokens", 0),
                    "cache_w": usage.get("cache_creation_input_tokens", 0),
                    "cache_r": usage.get("cache_read_input_tokens", 0),
                    "output": usage.get("output_tokens", 0),
                })

    return prompt_labels, calls


def short_model(name):
    return name.replace("claude-", "") if isinstance(name, str) else name


def print_per_call(prompt_labels, calls):
    print("| call | prompt # | prompt | model | input | cache_w | cache_r | output | total |")
    print("|---:|---:|---|---|---:|---:|---:|---:|---:|")
    totals = {"input": 0, "cache_w": 0, "cache_r": 0, "output": 0}
    for i, c in enumerate(calls, 1):
        total = c["input"] + c["cache_w"] + c["cache_r"] + c["output"]
        for k in totals:
            totals[k] += c[k]
        label = prompt_labels[c["prompt_order"]].replace("|", "/")[:40]
        print(f"| {i} | {c['prompt_order']} | {label} | {short_model(c['model'])} | {c['input']} | {c['cache_w']} | {c['cache_r']} | {c['output']} | {total} |")

    grand_total = sum(totals.values())
    print(f"| **TOTAL** | | | | **{totals['input']}** | **{totals['cache_w']}** | **{totals['cache_r']}** | **{totals['output']}** | **{grand_total}** |")
    print()
    print(f"{len(calls)} API calls across {len(prompt_labels)} prompts.")
    print()
    print("`input`=fresh uncached tokens sent · `cache_w`=new tokens written to cache · `cache_r`=served from cache (still billed) · `output`=generated (text+thinking+tool calls)")


def print_summary(prompt_labels, calls):
    from collections import defaultdict
    by_prompt = defaultdict(list)
    for c in calls:
        by_prompt[c["prompt_order"]].append(c)

    print("| # | prompt | calls | input | cache_w | cache_r | output |")
    print("|---:|---|---:|---:|---:|---:|---:|")
    totals = {"input": 0, "cache_w": 0, "cache_r": 0, "output": 0}
    for order in sorted(by_prompt):
        group = by_prompt[order]
        row = {k: sum(c[k] for c in group) for k in ("input", "cache_w", "cache_r", "output")}
        for k in totals:
            totals[k] += row[k]
        label = prompt_labels[order].replace("|", "/")
        print(f"| {order} | {label} | {len(group)} | {row['input']} | {row['cache_w']} | {row['cache_r']} | {row['output']} |")
    print(f"| **TOTAL** | | | **{totals['input']}** | **{totals['cache_w']}** | **{totals['cache_r']}** | **{totals['output']}** |")


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    summary = "--summary" in sys.argv
    path = Path(args[0]) if args else find_latest_transcript()

    prompt_labels, calls = parse(path)
    if summary:
        print_summary(prompt_labels, calls)
    else:
        print_per_call(prompt_labels, calls)
    print(f"\nTranscript: {path}")


if __name__ == "__main__":
    main()
