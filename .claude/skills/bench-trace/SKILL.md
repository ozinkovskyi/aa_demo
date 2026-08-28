---
name: bench-trace
description: Explain where a benchmark run's tokens went — per API pass, per model, per agent including sub-agents, and how far the context grew. Use when the user asks why a run cost what it cost, which arm is cheaper and why, what a sub-agent spent, how much the Feature Model document adds per turn, or asks to trace or re-analyse existing benchmark runs. Analysis only; `/bench` is what spends money.
---

# Where a benchmark run's tokens went

`/bench` answers whether the Feature Model helps. This answers what it cost and
who spent it — the question a per-run total cannot reach, because a run is not one
request. It is a chain of them, each re-reading everything the ones before it
accumulated.

**Nothing here spends money, and nothing here needs to be collected in advance.**
That is the thing that changed. This used to describe two layers, one of which
could only be captured while a run happened, so a sweep made without a flag could
never be traced. Now every layer a report needs is inside the run record itself.

## Where the numbers are

Read the records, not the agent's transcripts. Transcripts belong to Claude Code:
they age out — every protocol-v0 run on this machine now has none — and matching
one back to a cell meant comparing wall-clock timestamps.

```
bench/<project>/runs/<matrixId>/<cellId>--<attempt>.json           the record
bench/<project>/runs/<matrixId>/<cellId>--<attempt>.evidence.json  prompt, prose, telemetry
bench/<project>/runs/<matrixId>/<cellId>--<attempt>.stream.json    the raw stream — gitignored
```

The record carries, per run:

| field | what it answers |
|---|---|
| `usage.byModel[]` | per model: input, output, cache read, cache write, estimated cost, `costBasis` |
| `usage.mainLoop` | the same, excluding sub-agents |
| `passes[]` | one row per API request: model, agent, tokens, thinking, stop reason |
| `agents[]` | main loop and every sub-agent, with its own passes and tools |
| `tools[]` | every call: name, target, bytes returned, whether it errored |
| `observed` | what the runtime reported it actually assembled |
| `telemetry.bySource` | requests rolled up by issuing subsystem, from native OTel |
| `telemetry.agreement` | whether that second pipeline matches the stream, per token class |

## Two pipelines, not one

Every figure has a second source. Native OpenTelemetry exports to a local sink
while each cell runs, and `telemetry.agreement` in the record says whether it
matched the message stream request for request. Two independent readers of the
same requests should not differ; if they do, one is wrong, and no figure above
that line is worth quoting.

`telemetry.bySource` is where the agent detail lives. `sdk` is the main loop,
`generate_session_title` is Claude Code's own housekeeping, and a sub-agent
carries its own label — so delegation is read off a label rather than inferred
from the absence of a `parent_tool_use_id`.

Console exporters do not work here: they write to the child's stdout, which the
SDK consumes as the message stream, so nothing reaches the `stderr` callback. The
sink is an OTLP/http-json endpoint on an ephemeral port, which is a dozen lines of
Node's own http server and needs no collector.

## The rules that keep this honest

**`byModel` is the field for token accounting.** The SDK documents that a
result's `usage` covers the main loop only and undercounts as soon as anything is
delegated. Both are stored so the two are never conflated — and so the difference
between them *is* the delegated spend.

**Per-pass output comes from the closing delta.** The figure on an assistant
message is a placeholder written before generation, and every message of one
response repeats it. A reader that trusts it produces a wrong number that looks
plausible. The observed per-pass sum reconciles to the billed total to the token;
if it does not, that is a defect, not a rounding.

**A model billed with no observed pass is Claude Code's housekeeping.** It never
enters the message stream. Report it; never distribute it across passes to make a
total look tidy.

**There is no summed token total.** Adding cache reads at face value gives a
figure dominated by re-reads that is not billing-weighted. Four classes and a
cost, side by side.

**Every dollar figure is an estimate** from a price table bundled into the SDK at
build time, and a row whose `costBasis` is `unknown` was priced at a guess at the
default model's rate. Never sum those with the rest, and never compare cost across
two SDK versions — that is a comparison across two conditions.

## Reading it

The report's **Reconciliation**, **Cost**, **Effort** and **Agents** sections are
this analysis, and regenerating them costs nothing:

```
node scripts/bench/report.mjs <matrix.json>
```

Read Reconciliation first. If it names runs that do not reconcile, a request is
missing from the reading and nothing above it is worth quoting until that is
fixed. **Never widen a tolerance to silence it — the mismatch is the finding.**

For anything the sections do not cover, the records are plain JSON and the
evidence sibling holds the prompt and the prose. The verbatim stream is a third
file, deliberately outside version control; `readStream` returns null where it
was never kept, and checks it against the sha the record names where it was.

## What is not available, and will not be

**What the context window held, request by request.** That needed raw API request
bodies, and capturing them was withdrawn when benchmark agents were made
read-only — the runner deletes the variable that produced them. The report infers
the shape of it from cache growth (context at the last pass, per arm) but cannot
read the composition directly. Say so rather than estimating it.

## What has gone wrong here before

- **Reading only the main transcript** under-counted three runs by half their
  tokens and two-thirds of their tool calls, and all three were in one arm. The
  stream now carries `parent_tool_use_id` on every message, so attribution is a
  field rather than an inference.
- **Taking the first record for a request** under-counted a sub-agent's output
  threefold, because records sharing a request id carry a growing usage block.
- **Reading `file_path ?? command`** for a tool's target: `command` is a Bash
  field, Bash is not granted, so every Grep and Glob contributed nothing to the
  "opened though already named" column. One real cell made 18 tool calls of which
  that reader would have seen 4.

## Afterwards

Findings worth keeping go to `~/Obsidian/aa_demo_2.0/context/`, not into this
repo.
