#!/usr/bin/env python3
"""Per-prompt token usage breakdown for a Claude Code session transcript.

Reads the local session JSONL log (the one Claude Code already writes to
~/.claude/projects/<slug>/*.jsonl) and reports real API usage numbers per
user turn: no estimates, no guessing.

Usage:
    python3 scripts/session_tokens.py              # latest session for this project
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


def main():
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else find_latest_transcript()
    lines = path.read_text().splitlines()

    turns = {}  # promptId -> {"label": str, "order": int, "calls": {requestId: usage}}
    order = 0
    current_prompt_id = None

    for line in lines:
        if not line.strip():
            continue
        obj = json.loads(line)
        prompt_id = obj.get("promptId")

        if obj.get("type") == "user" and prompt_id:
            if prompt_id not in turns:
                order += 1
                text = extract_text(obj.get("message", {}).get("content"))
                label = text.strip().replace("\n", " ")[:60] if text else "(tool result / continuation)"
                turns[prompt_id] = {"label": label, "order": order, "calls": {}}
            current_prompt_id = prompt_id
            # first non-empty human text seen for this prompt wins as the label
            if turns[prompt_id]["label"] in ("", "(tool result / continuation)"):
                text = extract_text(obj.get("message", {}).get("content"))
                if text.strip():
                    turns[prompt_id]["label"] = text.strip().replace("\n", " ")[:60]

        if obj.get("type") == "assistant" and current_prompt_id:
            usage = obj.get("message", {}).get("usage")
            req_id = obj.get("requestId")
            if usage and req_id:
                turns[current_prompt_id]["calls"][req_id] = usage

    rows = sorted(turns.values(), key=lambda t: t["order"])

    total_out = total_in_fresh = total_cache_write = total_cache_read = 0
    print(f"{'#':>3}  {'prompt':<62} {'api_calls':>9} {'input':>8} {'cache_w':>8} {'cache_r':>9} {'output':>8}")
    print("-" * 112)
    for row in rows:
        calls = row["calls"].values()
        if not calls:
            continue
        n = len(calls)
        in_fresh = sum(u.get("input_tokens", 0) for u in calls)
        cache_write = sum(u.get("cache_creation_input_tokens", 0) for u in calls)
        cache_read = sum(u.get("cache_read_input_tokens", 0) for u in calls)
        out = sum(u.get("output_tokens", 0) for u in calls)
        total_out += out
        total_in_fresh += in_fresh
        total_cache_write += cache_write
        total_cache_read += cache_read
        print(f"{row['order']:>3}  {row['label']:<62} {n:>9} {in_fresh:>8} {cache_write:>8} {cache_read:>9} {out:>8}")

    print("-" * 112)
    print(f"{'TOTAL':>66} {'':>9} {total_in_fresh:>8} {total_cache_write:>8} {total_cache_read:>9} {total_out:>8}")
    print()
    print("input      = fresh (uncached) input tokens sent to the model")
    print("cache_w    = new tokens written to the prompt cache this call")
    print("cache_r    = tokens served from cache (still billed, at a discount)")
    print("output     = tokens generated in the response (text + thinking + tool calls)")
    print(f"\nTranscript: {path}")


if __name__ == "__main__":
    main()
