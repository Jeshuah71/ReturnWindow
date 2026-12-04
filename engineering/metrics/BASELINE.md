# Engineering Baseline

Recorded 2026-12-03 at commit `bb4afc8` for [TASK-006](../tasks/TASK-006.md).
Environment: macOS, Node.js v26.14.0, Git 2.56.1, Claude Code 2.1.331 and
Codex CLI 0.173.0. All values below were measured in this task unless marked.

## Repository

| Metric | Value |
| --- | --- |
| Commits on `main` | 6 |
| Tracked files | 29 |
| Application code files | 0 |
| External dependencies | 0 |
| Task records | 5 (TASK-001 to TASK-005) |
| Decision records | 1 (ADR-001) |
| Handoffs | 0 |

## Validation

| Metric | Value |
| --- | --- |
| Native tests | 40 passed, 0 failed (12 metrics, 13 validator, 15 hook) |
| Test suite duration | 5.23 s (independent review, reported by `node --test`) |
| Harness validator | passed; 0.04–0.05 s real, 5 runs |
| Stop hook, simulated stdin | exit 0; 0.07 s real, 3 runs |
| Pre-commit hook, direct | exit 0; 0.12 s real, 3 runs |

The initial `node --test` run reported `duration_ms 5654` (5.65 s). The
validator and direct hook timings come from `/usr/bin/time -p` on one machine.
Timings are not comparable across machines. TASK-004 recorded 108 ms validation and a 176 ms live Claude
Code Stop hook under different conditions.

## Context size

Files an agent loads at session start or per task, measured with `wc -lc`.
Bytes are a proxy only; they are not token counts.

| File | Lines | Bytes |
| --- | --- | --- |
| `CLAUDE.md` | 9 | 317 |
| `AGENTS.md` | 54 | 2,385 |
| `engineering/CONSTITUTION.md` | 90 | 4,354 |
| `engineering/STATUS.md` | 53 | 2,330 |
| `.agents/skills/execute-task/SKILL.md` | 49 | 2,244 |

`STATUS.md` was measured before this task updated it.

## Token usage — pending

No token measurement exists. No benchmark run was captured with a supported
format, and interactive session transcripts are not supported by the
[collector](../../scripts/metrics/collect-usage.mjs). Savings must not be
claimed until paired runs are recorded.

To record a baseline, the human runs from a private scratch directory outside
the repository, at the same revision for each run:

```sh
claude -p --output-format json 'Benchmark prompt' > claude-result.json
codex exec --json 'Benchmark prompt' > codex-exec.jsonl
node /path/to/ReturnWindow/scripts/metrics/collect-usage.mjs claude-result claude-result.json \
  --task-id BENCH-001 --role implementer --cli-version 2.1.331
node /path/to/ReturnWindow/scripts/metrics/collect-usage.mjs codex-exec codex-exec.jsonl \
  --task-id BENCH-001 --role implementer --cli-version 0.173.0
```

For interactive Claude Code sessions, transcribe the figures shown by `/usage`
or `/cost`. Record only the summary JSON here, never raw captures.

## Comparison methodology

Follow [Compare workflows](README.md#compare-workflows). In short:

1. Fix the benchmark task, acceptance checks, starting revision, permissions,
   agent, model, effort and CLI versions.
2. Use fresh sessions, alternate run order and repeat at least three times.
3. Keep one collector summary per run, including failed runs, with its
   acceptance result.
4. Compare medians and ranges of like-for-like counters. Keep cache counters
   separate and report cost estimates apart from billing.
5. Re-measure the tables above with the commands in TASK-006 and state the
   commit and environment with every new value.
