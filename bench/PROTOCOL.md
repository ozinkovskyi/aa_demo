# Benchmark Protocol v1

## Question

Does a trusted Feature Model help an AI coding agent identify where a feature
change belongs more accurately or with less effort than repository exploration
alone?

The control and treatment arms differ only in whether the prompt contains the
Feature Model. Every other input and execution setting is part of the recorded
instrument and must match.

## Tasks

- A `trap` task measures recall where the answer is difficult to recover from
  the feature's own vocabulary.
- A `floor` task checks that the document does not harm an answer ordinary
  repository search should find.
- Every task is locked to a full repository commit and carries ground-truth
  provenance. Ground truth derived from a merged diff is preferred; authored
  ground truth must say who derived it and how it was checked.

## Matrix

A matrix is created and validated before any paid cell runs. It fixes the task
set, arms, models, repetitions, instrument, execution order, prompts and model
documents. Its identity is the SHA-256 of that canonical manifest.

For every task, model and repetition there must be exactly one control cell and
one cell for every requested treatment arm. A result belongs to a matrix only
when its cell identity and matrix identity match exactly.

## Instrument

The instrument records every setting capable of changing agent behaviour:
runner source, Claude CLI version, requested tools, permission and safety modes,
MCP configuration, answer schema and environment policy. Any change creates a
new instrument identity. Results from different instruments are not comparable.

## Results

A valid result must:

- match one expected cell in the matrix;
- run at the cell's full repository commit;
- use the recorded prompt, document and instrument identities;
- return a response accepted by the structured answer schema;
- complete successfully with the expected model;
- leave the arena clean;
- be the only accepted result for that cell.

Missing, duplicate accepted, foreign or structurally invalid cells prevent a
verdict. Failed, dirty and invalid-answer attempts are retained and reported,
but a later, unique valid attempt may satisfy the cell. They never enter an
average.

## Scoring

File recall and precision are separate measures. Symbols are diagnostic and do
not affect the primary verdict. Paths and symbols match exactly after the
normalization stated by the answer schema; substring symbol matches are not
accepted.

Recall is paired by task, model and repetition. Repetitions are averaged within
each task, then tasks receive equal weight. A task with more surviving results
or a wider ground truth cannot acquire extra weight.

The thresholds fixed before the first benchmark remain unchanged:

- a treatment-control recall gap of at least +25 percentage points means the
  document earns its keep;
- an absolute gap of at most 10 percentage points means it makes no difference;
- a gap between those thresholds is inconclusive.

Trap tasks determine that reading. Floor tasks are reported separately as the
control for harm and are required for a protocol-level verdict. Any observed
floor harm overrides a positive trap reading; the treatment does not earn its
keep when it damages the easy control.

Cost, tokens, tool calls and elapsed time remain separate from quality. Lower
cost at lower recall is a trade, not an automatic improvement.

## Baselines

A baseline is comparable only when protocol, matrix task set, repository
commits, instrument, models, repetitions, scoring version and document
identities all match. Otherwise the report refuses a delta.

## Legacy Results

Results without a protocol and instrument identity are protocol v0. They remain
historical evidence and may be reported in legacy mode, but cannot satisfy a v1
cell or be combined with v1 results. Missing metadata is never reconstructed as
fact after the run.

## Execution

The matrix records a deterministic counterbalanced order before execution. An
interrupted sweep resumes that manifest and order. Re-running a cell creates a
new attempt or archives the previous record; evidence is never overwritten.

Raw API bodies are not captured. Benchmark agents receive only the read-only
tools declared by the instrument. No benchmark run is authorized merely by
validation or report generation.

Create a no-cost preview with:

```sh
node scripts/bench-sweep.mjs --plan
```

Execution without `--plan` creates the immutable matrix before its first cell.
Resume only that registered matrix with `--matrix <path>`. After every cell is
valid, generate a strict report with:

```sh
node scripts/bench-report-v1.mjs <matrix.json>
```

Use `--set-baseline <file>` once to capture an accepted baseline, or
`--baseline <file>` to request a delta. An incompatible baseline is an error,
not an omitted section. Historical protocol-v0 results remain available only
through `scripts/bench-report.mjs` and its separate `results/` directory.
