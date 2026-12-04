# Token usage measurement

The [collector](../../scripts/metrics/collect-usage.mjs) uses Node.js built-ins
and reads one regular file selected by the caller. It emits one JSON object to
stdout. Errors go to stderr with a nonzero exit status and omit record contents.
The collector writes no files, makes no network requests and searches no session
directories. It parses the selected file in memory. Keep raw captures private
and outside the repository, and retain only the summary for measurement.

## Collect a selected record

Use a completed, fresh run for comparisons. The capture commands are examples
for running an approved experiment. The collector itself only needs an existing file.

```sh
# Run in a private scratch directory or use absolute paths to private captures.
claude -p --output-format json 'Your benchmark prompt' > claude-result.json
codex exec --json 'Your benchmark prompt' > codex-exec.jsonl
```

```sh
node scripts/metrics/collect-usage.mjs claude-result /path/to/claude-result.json \
  --task-id TASK-005 --role implementer --cli-version 2.1.331
node scripts/metrics/collect-usage.mjs codex-exec /path/to/codex-exec.jsonl \
  --task-id TASK-005 --role reviewer --cli-version 0.173.0
node scripts/metrics/collect-usage.mjs codex-rollout /path/to/selected/rollout.jsonl \
  --task-id TASK-005 --role reviewer
```

Use `--help` for options. Supply the version recorded when the run was made.
Use `--model` for a known model when the record omits model metadata. A mixed
set of recorded models yields a null model. Task ID and workflow role are caller
labels. Codex rollout metadata can supply the CLI version and agent role when
available. Use short, non-sensitive labels.

| Source | Selection and scope |
| --- | --- |
| `claude-result` | One headless JSON `result` object. Sums disjoint entries in `modelUsage` when present (`reported_model_totals`). Falls back to the main agent's `usage` (`main_agent_result`). A missing counter in any model leaves that aggregate null. |
| `codex-exec` | One `codex exec --json` invocation or an isolated terminal turn event. Reads the completion's reported total (`reported_exec_total`). A `turn.failed` event yields null counters. Repeated matching terminal events are coalesced. Multiple turn starts or conflicting terminal events are rejected. |
| `codex-rollout` | One explicitly selected Codex session JSONL file. Uses the last distinct `token_count.info.total_token_usage` snapshot (`reported_session_total`). Replayed snapshots with the same timestamp and counters contribute once. A reported cumulative counter that decreases across distinct snapshots is rejected, even if intermediate snapshots omit it. Per-event `last_token_usage` is excluded. |

Claude Code 2.1.331 and Codex CLI 0.173.0 were confirmed via installed
`--version` and help output. Documented field mappings were checked against the
[Claude headless guide](https://code.claude.com/docs/en/headless),
[Claude result and model schema](https://code.claude.com/docs/en/agent-sdk/typescript#sdkresultmessage),
[Codex exec schema](https://github.com/openai/codex/blob/rust-v0.173.0/codex-rs/exec/src/exec_events.rs),
[Codex exec processor](https://github.com/openai/codex/blob/rust-v0.173.0/codex-rs/exec/src/event_processor_with_jsonl_output.rs)
and [Codex rollout protocol](https://github.com/openai/codex/blob/rust-v0.173.0/codex-rs/protocol/src/protocol.rs).
Validation uses synthetic files.

## Metric definitions and limits

- `input_tokens` is the source's input counter. Claude's counter excludes cache
  reads and writes. For Claude total input processed, add input, cached input
  and cache creation only when all three are available. Codex input already
  includes its cached input. [Claude prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)
- `cached_input_tokens` counts cache reads. `cache_creation_input_tokens` maps
  Claude cache creation or Codex cache writes when reported. Keep cache
  counters separate when comparing runs.
- `output_tokens` and `reasoning_tokens` preserve the respective source
  counters. Report reasoning separately and avoid adding it to output.
- Claude's optional `modelUsage.*.thinkingTokens` and
  `usage.output_tokens_details.thinking_tokens`, and Codex's optional
  `cache_write_input_tokens`, are parsed when present. Their availability and
  semantics in live captures were unverified. Synthetic tests verify field
  mapping only. An absent field stays null. Use the source version's verified
  definitions before comparing these counters. Codex
  `reasoning_output_tokens` is documented in the schemas linked above.
- `outcome` is `success` or `failure` from the Claude result's error flag or
  recognized subtype, or the Codex exec terminal turn event. It describes
  execution status. Record acceptance-check results separately. A Codex rollout
  has no session-wide terminal outcome in the supported format, so its value
  is null.
- `duration_ms` is Claude's reported result duration or the sum of Codex
  rollout turn durations when every observed start has a uniquely identified
  completion with a duration. This excludes time between Codex turns. Codex
  exec JSON has no duration field in the supported schema.
- `reported_cost_usd` is Claude Code's local estimate from `total_cost_usd`.
  It can cover a broader set of calls than the main-agent token fallback.
  Codex sources here provide no USD cost. `actual_billed_cost_usd` is always
  null because these sources contain no billing records.
- Null means the selected record did not supply a usable value. Provider-reported
  zeros are preserved, including defaults the CLI may emit. Resumed runs can
  carry earlier usage, and rollouts are best-effort internal records with
  version-dependent coverage. Capture once per run and keep one summary per
  measurement scope. Codex exec and rollout summaries may cover the same usage.

For Claude interactive sessions, transcribe explicitly reported figures from
`/usage` or `/cost` where the installed client exposes them. For unsupported
Codex formats, use the CLI's usage display if present and record its field
definitions with the values. To compare elapsed wall time across tools, measure
both invocations with the same external timer and record that separately from
`duration_ms`. Obtain actual billed cost from provider billing records only
when attributable to the run. Leave other unavailable values null.

## Compare workflows

1. Choose one change and predefine the acceptance checks. Start each run from
   the same revision with the same task, role, permissions and time budget.
2. Hold the agent, model and effort fixed when testing a workflow change.
   Compare different agents as complete setups. Use fresh sessions, record CLI
   versions and cache conditions, and alternate run order across several repeats.
3. Keep one summary per run with its completion and validation outcome,
   including failed runs. Compare median and range for like-for-like token
   scopes and elapsed times, alongside acceptance pass rates. Account for
   provider input semantics and report cost estimates separately from billing.
