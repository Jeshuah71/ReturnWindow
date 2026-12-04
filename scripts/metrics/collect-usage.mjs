import { constants, openSync, closeSync, fstatSync, readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

const formats = ['claude-result', 'codex-exec', 'codex-rollout'];
const usageHelp = 'Usage: node scripts/metrics/collect-usage.mjs <' + formats.join('|') +
  '> <file> [--task-id TASK-005] [--role implementer] [--model MODEL] [--cli-version VERSION]';
const metadata = value => typeof value === 'string' && /^[\w][\w./:@+-]{0,127}$/.test(value)
  ? value : null;
const modelIdentifier = value => typeof value === 'string' && value.length <= 128 &&
  /^\w[\w./:@+-]*(?:\[[\w-]+\])?$/.test(value) ? value : null;
const claudeFailureSubtypes = new Set([
  'error_during_execution', 'error_max_turns', 'error_max_budget_usd',
  'error_max_structured_output_retries',
]);

function number(value, integer = true) {
  if (value == null) return null;
  if (!(integer ? Number.isSafeInteger(value) : Number.isFinite(value)) || value < 0) {
    throw new Error('Invalid numeric metric.');
  }
  return value;
}

function object(value) {
  if (value == null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Expected a JSON object.');
  }
  return value;
}

const claudeUsage = {
  input_tokens: 'input_tokens',
  output_tokens: 'output_tokens',
  cached_input_tokens: 'cache_read_input_tokens',
  cache_creation_input_tokens: 'cache_creation_input_tokens',
};
const claudeModelUsage = {
  input_tokens: 'inputTokens',
  output_tokens: 'outputTokens',
  cached_input_tokens: 'cacheReadInputTokens',
  cache_creation_input_tokens: 'cacheCreationInputTokens',
  reasoning_tokens: 'thinkingTokens',
};
const codexUsage = {
  input_tokens: 'input_tokens',
  output_tokens: 'output_tokens',
  cached_input_tokens: 'cached_input_tokens',
  cache_creation_input_tokens: 'cache_write_input_tokens',
  reasoning_tokens: 'reasoning_output_tokens',
};

function sum(values) {
  return values.includes(null) ? null : number(values.reduce((total, value) => total + value, 0));
}

function tokens(records, fields) {
  const rows = records.map(object);
  return Object.fromEntries(Object.entries(fields).map(([name, key]) =>
    [name, sum(rows.map(row => number(row[key])))]));
}

function parse(source, line) {
  try {
    return JSON.parse(source);
  } catch {
    throw new Error(line ? 'Malformed JSON on line ' + line + '.' : 'Malformed JSON.');
  }
}

function* events(source) {
  for (const [index, line] of source.split(/\r?\n/).entries()) {
    if (line.trim()) yield object(parse(line, index + 1));
  }
}

function claude(source) {
  const record = object(parse(source));
  if (record.type !== 'result') throw new Error('Expected a Claude result record.');
  const byModel = Object.entries(object(record.modelUsage ?? {}));
  const usage = object(record.usage ?? {});
  return {
    model: byModel.length === 1 ? modelIdentifier(byModel[0][0]) : undefined,
    mixedModels: byModel.length > 1,
    token_scope: byModel.length ? 'reported_model_totals' : 'main_agent_result',
    ...(byModel.length
      ? tokens(byModel.map(([, usage]) => usage), claudeModelUsage)
      : {
        ...tokens([usage], claudeUsage),
        reasoning_tokens: number(usage.output_tokens_details?.thinking_tokens),
      }),
    duration_ms: number(record.duration_ms),
    reported_cost_usd: number(record.total_cost_usd, false),
    outcome: record.is_error === true || claudeFailureSubtypes.has(record.subtype) ? 'failure'
      : record.is_error === false || record.subtype === 'success' ? 'success' : null,
  };
}

function codexExec(source) {
  let usage;
  let outcome;
  let starts = 0;
  for (const event of events(source)) {
    if (event.type === 'turn.started') starts++;
    if (event.type !== 'turn.completed' && event.type !== 'turn.failed') continue;
    const nextOutcome = event.type === 'turn.completed' ? 'success' : 'failure';
    const next = tokens([nextOutcome === 'success' ? event.usage ?? {} : {}], codexUsage);
    if (outcome && (outcome !== nextOutcome || JSON.stringify(usage) !== JSON.stringify(next))) {
      throw new Error('Select a single Codex exec completion.');
    }
    outcome = nextOutcome;
    usage = next;
  }
  if (starts > 1) throw new Error('Select a single Codex exec invocation.');
  if (!usage) throw new Error('Expected a Codex exec completion.');
  return { token_scope: 'reported_exec_total', ...usage, outcome };
}

function codexRollout(source) {
  let session;
  let usage;
  const snapshots = new Set();
  const lastReported = new Map();
  const models = new Set();
  const starts = new Set();
  const durations = new Map();
  for (const event of events(source)) {
    if (event.type === 'session_meta') {
      const next = object(event.payload);
      if (session && (!next.id || session.id !== next.id)) throw new Error('Select a single Codex rollout.');
      session = { id: next.id, cli_version: metadata(next.cli_version), role: metadata(next.agent_role) };
    }
    if (event.type === 'turn_context') models.add(modelIdentifier(event.payload?.model));
    if (event.type !== 'event_msg') continue;
    const payload = object(event.payload);
    if (payload.type === 'token_count' && payload.info?.total_token_usage != null) {
      const raw = object(payload.info.total_token_usage);
      const next = tokens([raw], codexUsage);
      const total = number(raw.total_tokens);
      const key = JSON.stringify([event.timestamp, next, total]);
      if (!snapshots.has(key)) {
        for (const [field, count] of Object.entries({ ...next, total_tokens: total })) {
          if (count === null) continue;
          if (count < (lastReported.get(field) ?? 0)) {
            throw new Error(`Decreasing Codex cumulative token total (${field}).`);
          }
          lastReported.set(field, count);
        }
        usage = next;
        snapshots.add(key);
      }
    }
    const id = metadata(payload.turn_id);
    if (payload.type === 'task_started' || payload.type === 'turn_started') starts.add(id);
    if (payload.type === 'task_complete' || payload.type === 'turn_complete') {
      const duration = number(payload.duration_ms);
      if (durations.has(id) && durations.get(id) !== duration) {
        throw new Error('Conflicting Codex turn durations.');
      }
      durations.set(id, duration);
    }
  }
  if (!session || !usage) throw new Error('Expected a Codex rollout with cumulative usage.');
  return {
    model: models.size === 1 ? [...models][0] : undefined,
    mixedModels: models.size > 1,
    cli_version: session.cli_version,
    role: session.role,
    token_scope: 'reported_session_total',
    ...usage,
    duration_ms: starts.size && !starts.has(null) && starts.size === durations.size &&
      [...starts].every(id => durations.has(id)) ? sum([...durations.values()]) : null,
  };
}

function read(path) {
  let fd;
  try {
    fd = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK);
    if (!fstatSync(fd).isFile()) throw new Error();
    return readFileSync(fd, 'utf8');
  } catch {
    throw new Error('Cannot read the selected regular file.');
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

function main() {
  let args;
  try {
    args = parseArgs({
      allowPositionals: true,
      options: {
        help: { type: 'boolean' },
        'task-id': { type: 'string' },
        role: { type: 'string' },
        model: { type: 'string' },
        'cli-version': { type: 'string' },
      },
    });
  } catch {
    throw new Error(usageHelp);
  }
  if (args.values.help) return console.log(usageHelp);
  const [format, path] = args.positionals;
  if (args.positionals.length !== 2 || !formats.includes(format)) throw new Error(usageHelp);
  const { mixedModels, ...summary } = [claude, codexExec, codexRollout][formats.indexOf(format)](read(path));
  console.log(JSON.stringify({
    task_id: metadata(args.values['task-id']),
    agent: format === 'claude-result' ? 'claude-code' : 'codex',
    source: format,
    ...summary,
    model: mixedModels ? null : summary.model ?? modelIdentifier(args.values.model),
    cli_version: summary.cli_version ?? metadata(args.values['cli-version']),
    role: metadata(args.values.role) ?? summary.role ?? null,
    outcome: summary.outcome ?? null,
    duration_ms: summary.duration_ms ?? null,
    reported_cost_usd: summary.reported_cost_usd ?? null,
    actual_billed_cost_usd: null,
  }));
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
