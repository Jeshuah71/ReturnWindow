# ReturnWindow

ReturnWindow is a privacy-focused app for tracking purchases, receipts, return
deadlines and warranties. The repository is in Phase 0: it contains the
engineering harness for Claude Code and Codex, and no application code yet.
See [project status](engineering/STATUS.md).

## Repository setup

Requirements: macOS, Git and Node.js (verified with v26.14.0). There are no
dependencies to install.

```sh
git clone <repository-url> ReturnWindow
cd ReturnWindow
node scripts/validation/validate-harness.mjs
```

Agents read [AGENTS.md](AGENTS.md); Claude Code imports it through
[CLAUDE.md](CLAUDE.md). Binding policy is the
[Engineering Constitution](engineering/CONSTITUTION.md).

## Assigning tasks to agents

1. Create `engineering/tasks/TASK-###.md` from the
   [task template](engineering/tasks/TEMPLATE.md), listing authorized files
   and validation commands.
2. Assign one task explicitly by ID. Agents do not pick tasks from STATUS.md.
3. Have a separate agent or person review the result, then record the outcome
   in the task.
4. Agents that stop early write a handoff from the
   [handoff template](engineering/handoffs/TEMPLATE.md). Architecture choices
   use the [decision template](engineering/decisions/TEMPLATE.md).

## Using the execute-task skill

The shared skill lives at
[.agents/skills/execute-task/SKILL.md](.agents/skills/execute-task/SKILL.md).
Claude Code reads it through the `.claude/skills/execute-task` symlink.

- Claude Code: `/execute-task TASK-###`
- Codex: ask it to use the `execute-task` skill for `TASK-###`.

## Validation and tests

```sh
node --test scripts/metrics/collect-usage.test.mjs scripts/validation/validate-harness.test.mjs scripts/hooks/hooks.test.mjs
node scripts/validation/validate-harness.mjs
git diff --check
```

## Git and agent hooks

Design and rollback are in [ADR-001](engineering/decisions/ADR-001.md).

```sh
git config core.hooksPath scripts/hooks    # activate the pre-commit hook
git config --unset core.hooksPath          # disable it
git commit --no-verify                     # bypass once
```

The advisory Stop hooks in `.claude/settings.json` and `.codex/hooks.json`
run the validator when an agent stops. Review them with `/hooks`; Codex
requires the project and hook to be trusted.

## Collecting token usage

The [collector](scripts/metrics/collect-usage.mjs) summarizes one selected
record. Supported sources are `claude-result`, `codex-exec` and
`codex-rollout`. Keep raw captures outside the repository.

```sh
claude -p --output-format json 'Prompt' > /private/path/claude-result.json
node scripts/metrics/collect-usage.mjs claude-result /private/path/claude-result.json \
  --task-id TASK-### --role implementer --cli-version 2.1.331
```

See the [metrics guide](engineering/metrics/README.md) and the
[baseline](engineering/metrics/BASELINE.md).

## Known limitations

- Specifications are empty; no application code, CI, linting or type checks exist.
- Constitution rules are policy only; no rule is marked enforced.
- Stop hooks are advisory and repeat on every stop. Pre-commit fails closed on
  split indexes and unmerged entries. Windows is unsupported.
- Interactive Claude Code transcripts are not a supported collector format.
- No token baseline has been measured; savings are unproven.
