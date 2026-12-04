import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./collect-usage.mjs', import.meta.url));
const jsonl = (...events) => events.map(event => JSON.stringify(event)).join('\r\n');
const hidden = 'synthetic-private-content';

function collect(t, format, record, ...args) {
  const directory = mkdtempSync(join(tmpdir(), 'returnwindow-metrics-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const file = join(directory, 'selected.json');
  const source = typeof record === 'string' ? record : JSON.stringify(record);
  writeFileSync(file, source);
  writeFileSync(join(directory, 'unrelated.json'), hidden);
  const result = spawnSync(process.execPath, [script, format, file, ...args], { encoding: 'utf8' });
  assert.equal(readFileSync(file, 'utf8'), source);
  assert.equal(readFileSync(join(directory, 'unrelated.json'), 'utf8'), hidden);
  assert.doesNotMatch(result.stdout + result.stderr, new RegExp(hidden));
  return result;
}

function summary(t, format, record, ...args) {
  const result = collect(t, format, record, ...args);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
}

test('Claude result uses model ledger and preserves separate cache counts and estimated cost', t => {
  const result = summary(t, 'claude-result', {
    type: 'result', subtype: 'success', is_error: false,
    result: hidden, duration_ms: 1234, total_cost_usd: 0.012,
    usage: { input_tokens: 999 },
    modelUsage: { 'claude-opus-5-5[1m]': {
      inputTokens: 20, outputTokens: 11, cacheReadInputTokens: 8,
      cacheCreationInputTokens: 5, thinkingTokens: 3,
    } },
  }, '--task-id', 'TASK-005', '--role', 'implementer', '--cli-version', '2.1.331');
  assert.deepEqual(result, {
    task_id: 'TASK-005', agent: 'claude-code', source: 'claude-result',
    model: 'claude-opus-5-5[1m]', cli_version: '2.1.331', role: 'implementer',
    token_scope: 'reported_model_totals', input_tokens: 20, output_tokens: 11,
    cached_input_tokens: 8, cache_creation_input_tokens: 5, reasoning_tokens: 3,
    outcome: 'success', duration_ms: 1234, reported_cost_usd: 0.012, actual_billed_cost_usd: null,
  });
});

test('Claude main-agent fallback preserves zero and represents missing fields as null', t => {
  const result = summary(t, 'claude-result', {
    type: 'result', usage: { input_tokens: 0, output_tokens_details: { thinking_tokens: 2 } },
  });
  assert.equal(result.token_scope, 'main_agent_result');
  assert.equal(result.input_tokens, 0);
  assert.equal(result.reasoning_tokens, 2);
  for (const field of ['model', 'cli_version', 'role', 'task_id', 'output_tokens',
    'cached_input_tokens', 'cache_creation_input_tokens', 'duration_ms', 'reported_cost_usd', 'outcome']) {
    assert.equal(result[field], null, field);
  }
});

test('Claude outcome uses explicit status without emitting result or diagnostic text', t => {
  for (const [status, expected] of [
    [{ is_error: true, subtype: 'success' }, 'failure'],
    [{ subtype: 'error_max_turns' }, 'failure'],
    [{ subtype: hidden, is_error: 'false' }, null],
  ]) {
    const result = summary(t, 'claude-result', { type: 'result', ...status, errors: [hidden] });
    assert.equal(result.outcome, expected);
  }
});

test('Claude mixed-model totals require each model to report a field', t => {
  const result = summary(t, 'claude-result', { type: 'result', modelUsage: {
    a: { inputTokens: 4, outputTokens: 8 }, b: { inputTokens: 9, thinkingTokens: 3 },
  } }, '--model', 'a');
  assert.equal(result.input_tokens, 13);
  assert.equal(result.output_tokens, null);
  assert.equal(result.reasoning_tokens, null);
  assert.equal(result.model, null);
});

const completed = {
  type: 'turn.completed',
  usage: { input_tokens: 40, cached_input_tokens: 12, output_tokens: 9,
    cache_write_input_tokens: 2, reasoning_output_tokens: 3 },
};

test('Codex exec projects a single completion and ignores duplicate completion events', t => {
  const result = summary(t, 'codex-exec', jsonl(
    { type: 'turn.started' }, { type: 'item.completed', item: { text: hidden } },
    completed, completed,
  ), '--model', 'gpt-test');
  assert.deepEqual(result, {
    task_id: null, agent: 'codex', source: 'codex-exec', token_scope: 'reported_exec_total',
    model: 'gpt-test', cli_version: null, role: null, input_tokens: 40, output_tokens: 9,
    cached_input_tokens: 12, cache_creation_input_tokens: 2, reasoning_tokens: 3,
    outcome: 'success', duration_ms: null, reported_cost_usd: null, actual_billed_cost_usd: null,
  });
});

test('Codex exec reports failed turns without exposing errors or inventing usage', t => {
  const result = summary(t, 'codex-exec', jsonl(
    { type: 'turn.started' }, { type: 'turn.failed', error: { message: hidden } },
  ));
  assert.equal(result.outcome, 'failure');
  for (const field of ['input_tokens', 'output_tokens', 'cached_input_tokens',
    'cache_creation_input_tokens', 'reasoning_tokens']) {
    assert.equal(result[field], null, field);
  }
});

const meta = { type: 'session_meta', payload: { id: 'session', cli_version: '0.173.0', agent_role: 'reviewer', cwd: hidden } };
const event = (type, fields) => ({ type: 'event_msg', payload: { type, ...fields } });
const tally = (timestamp, usage) => ({ timestamp, ...event('token_count', {
  info: { total_token_usage: usage, last_token_usage: { input_tokens: 999 } },
}) });

test('Codex rollout selects the latest distinct cumulative snapshot and counts each duration once', t => {
  const earlier = tally('2026-12-03T00:00:01Z', { input_tokens: 20, output_tokens: 4 });
  const latest = tally('2026-12-03T00:00:02Z', completed.usage);
  const first = event('task_complete', { turn_id: 'one', duration_ms: 12 });
  const result = summary(t, 'codex-rollout', jsonl(
    meta, { type: 'turn_context', payload: { model: 'gpt-test' } },
    event('task_started', { turn_id: 'one' }), earlier, first, first,
    event('turn_started', { turn_id: 'two' }), latest, latest, earlier,
    event('token_count', { info: null }), event('turn_complete', { turn_id: 'two', duration_ms: 6 }),
  ));
  assert.equal(result.token_scope, 'reported_session_total');
  assert.equal(result.input_tokens, 40);
  assert.equal(result.reasoning_tokens, 3);
  assert.equal(result.duration_ms, 18);
  assert.equal(result.cli_version, '0.173.0');
  assert.equal(result.model, 'gpt-test');
  assert.equal(result.role, 'reviewer');
  assert.equal(result.outcome, null);
});

test('Codex rollout rejects decreases even across snapshots with omitted counters', t => {
  for (const [sourceField, summaryField] of [
    ['input_tokens', 'input_tokens'],
    ['output_tokens', 'output_tokens'],
    ['cached_input_tokens', 'cached_input_tokens'],
    ['cache_write_input_tokens', 'cache_creation_input_tokens'],
    ['reasoning_output_tokens', 'reasoning_tokens'],
    ['total_tokens', 'total_tokens'],
  ]) {
    const result = collect(t, 'codex-rollout', jsonl(meta,
      tally('first', { [sourceField]: 20 }), tally('second', {}),
      tally('third', { [sourceField]: 19, ignored: hidden }),
    ));
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.equal(result.stderr.trim(), `Decreasing Codex cumulative token total (${summaryField}).`);
  }
});

test('model bracket suffix is accepted only in safe model metadata', t => {
  const model = 'claude-opus-5-5[1m]';
  const rollout = value => jsonl(meta, { type: 'turn_context', payload: { model: value } },
    tally('first', { input_tokens: 20 }));
  assert.equal(summary(t, 'codex-rollout', rollout(model)).model, model);
  const result = summary(t, 'codex-exec', jsonl(completed), '--model', model, '--role', model);
  assert.equal(result.model, model);
  assert.equal(result.role, null);
  const unsafe = `claude[${hidden} details]`;
  assert.equal(summary(t, 'codex-rollout', rollout(unsafe), '--model', unsafe).model, null);
});

test('Codex rollout leaves unreported measurements and incomplete duration null', t => {
  const result = summary(t, 'codex-rollout', jsonl(meta,
    event('task_started', { turn_id: 'one' }), tally('later', { input_tokens: 20 }),
    event('task_started', { turn_id: 'two' }), event('task_complete', { turn_id: 'one', duration_ms: 12 }),
  ));
  assert.equal(result.input_tokens, 20);
  assert.equal(result.reasoning_tokens, null);
  assert.equal(result.duration_ms, null);
});

test('malformed JSON and invalid numeric metrics fail without echoing record text', t => {
  for (const [format, input, expected] of [
    ['claude-result', '{"private":' + hidden, /Malformed JSON/],
    ['codex-exec', jsonl(completed) + '\n' + hidden, /Malformed JSON on line 2/],
    ['claude-result', { type: 'result', usage: { input_tokens: hidden } }, /Invalid numeric metric/],
  ]) {
    const result = collect(t, format, input);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, expected);
  }
});

test('unsupported shapes, formats, and combined invocations fail', t => {
  for (const [format, input, expected] of [
    ['unknown', {}, /Usage:/],
    ['claude-result', { type: 'assistant' }, /Claude result/],
    ['codex-exec', jsonl({ type: 'turn.started' }), /Codex exec completion/],
    ['codex-exec', jsonl(completed, { type: 'turn.failed' }), /single Codex exec completion/],
    ['codex-exec', jsonl({ type: 'turn.started' }, completed, { type: 'turn.started' }, completed), /single Codex exec/],
    ['codex-rollout', jsonl(meta, event('token_count', { info: { last_token_usage: {} } })), /cumulative usage/],
    ['codex-rollout', jsonl(meta, { ...meta, payload: { id: 'other' } }), /single Codex rollout/],
  ]) {
    const result = collect(t, format, input);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, expected);
  }
});
