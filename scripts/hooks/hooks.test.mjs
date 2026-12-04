// Simulated hook tests: Stop hooks receive synthetic stdin through the exact launcher
// commands in .claude/settings.json and .codex/hooks.json; no agent runtime runs.
// Git runtime tests: real `git commit` runs in temporary repositories with the
// pre-commit hook enabled only through a per-command `-c core.hooksPath` option.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync, copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync,
  symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseStopInput } from './validate-on-stop.mjs';

const source = realpathSync(fileURLToPath(new URL('../../', import.meta.url)));
const copied = ['scripts/validation/validate-harness.mjs', 'scripts/hooks/validate-on-stop.mjs',
  'scripts/hooks/pre-commit', '.claude/settings.json', '.codex/hooks.json'];
const launchers = {
  claude: JSON.parse(readFileSync(join(source, '.claude/settings.json'), 'utf8')).hooks.Stop[0].hooks[0].command,
  codex: JSON.parse(readFileSync(join(source, '.codex/hooks.json'), 'utf8')).hooks.Stop[0].hooks[0].command,
};
const valid = '[Policy](../AGENTS.md)\n';
const broken = '[Broken](missing.md)\n';
const baseEnv = Object.fromEntries(Object.entries(process.env)
  .filter(([name]) => !name.startsWith('GIT_') && name !== 'RETURNWINDOW_HOOK_ACTIVE'));

function temp(t, prefix) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function fixture(t) {
  const root = temp(t, 'returnwindow-hooks-');
  const env = { ...baseEnv, GIT_CEILING_DIRECTORIES: dirname(root), GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null' };
  const write = (name, content = '') => {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), content);
  };
  const git = (...args) => spawnSync('git', ['-c', 'user.name=Test', '-c',
    'user.email=test@example.invalid', ...args], { cwd: root, encoding: 'utf8', env });
  for (const name of ['AGENTS.md', 'CLAUDE.md', 'engineering/CONSTITUTION.md',
    'engineering/STATUS.md', 'engineering/decisions/TEMPLATE.md', 'engineering/handoffs/TEMPLATE.md',
    'engineering/specifications/ARCHITECTURE.md', 'engineering/specifications/PRODUCT.md',
    'engineering/specifications/REQUIREMENTS.md', 'engineering/tasks/TEMPLATE.md',
    'engineering/tasks/TASK-001.md', 'engineering/tasks/TASK-002.md']) write(name);
  write('.gitignore', 'engineering/scratch/\n');
  write('.agents/skills/execute-task/SKILL.md',
    '---\nname: execute-task\ndescription: Execute a task.\n---\n');
  mkdirSync(join(root, '.claude/skills'), { recursive: true });
  symlinkSync('../../.agents/skills/execute-task', join(root, '.claude/skills/execute-task'));
  for (const name of copied) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    copyFileSync(join(source, name), join(root, name));
  }
  chmodSync(join(root, 'scripts/hooks/pre-commit'), 0o755);
  assert.equal(git('init', '-q', '--template=').status, 0);
  // Runs a Stop launcher command exactly as configured, through the shell.
  const stop = (input, extra = {}, launcher = 'claude') => spawnSync('sh', ['-c', launchers[launcher]],
    { cwd: root, input, encoding: 'utf8', env: { ...env, CLAUDE_PROJECT_DIR: root, ...extra } });
  const preCommit = (extra = {}) => spawnSync(join(root, 'scripts/hooks/pre-commit'), [],
    { cwd: root, encoding: 'utf8', env: { ...env, ...extra } });
  const commit = (...args) => git('-c', 'core.hooksPath=scripts/hooks', 'commit', '-q', ...args);
  return { root, env, write, git, stop, preCommit, commit };
}

const stopInput = (active = false) => JSON.stringify({
  session_id: 's', cwd: '/', hook_event_name: 'Stop', stop_hook_active: active,
});
const message = result => result.stdout && JSON.parse(result.stdout).systemMessage;
const poison = decoy => ({ GIT_DIR: join(decoy, '.git'), GIT_WORK_TREE: decoy,
  GIT_OBJECT_DIRECTORY: join(decoy, '.git/objects'), GIT_COMMON_DIR: join(decoy, '.git') });

test('parses valid Stop input and rejects malformed input', () => {
  assert.equal(typeof parseStopInput('{}'), 'object');
  assert.equal(parseStopInput(stopInput(true)).stop_hook_active, true);
  assert.equal(parseStopInput('not json'), 'hook input is not valid JSON');
  assert.equal(parseStopInput(''), 'hook input is not valid JSON');
  assert.equal(parseStopInput('[]'), 'hook input is not a JSON object');
  assert.equal(parseStopInput('null'), 'hook input is not a JSON object');
  assert.equal(parseStopInput('{"stop_hook_active":"yes"}'), 'stop_hook_active is not a boolean');
  assert.equal(parseStopInput('{"hook_event_name":"PreToolUse"}'), 'hook_event_name is not Stop');
  assert.equal(parseStopInput(' '.repeat(1024 * 1024 + 1)), 'hook input exceeds 1 MiB');
});

test('Stop launchers are silent on success and advisory on failure', t => {
  const { write, stop } = fixture(t);
  for (const launcher of Object.keys(launchers)) {
    const pass = stop(stopInput(), {}, launcher);
    assert.deepEqual([pass.status, pass.stdout, pass.stderr], [0, '', ''], launcher);
  }
  write('engineering/STATUS.md', broken);
  for (const launcher of Object.keys(launchers)) {
    const fail = stop(stopInput(), {}, launcher);
    assert.equal(fail.status, 0);
    assert.match(message(fail), /^Harness validation failed \(advisory\):\nengineering\/STATUS.md:1: /);
    assert.doesNotMatch(fail.stdout, /"decision"|"continue"/);
  }
});

test('Stop hook detects ignored Markdown changes and keeps no state between runs', t => {
  const { root, write, git, stop } = fixture(t);
  const state = temp(t, 'returnwindow-tmpdir-');
  const run = () => stop(stopInput(), { TMPDIR: state });
  assert.equal(run().stdout, '');
  write('engineering/scratch/notes.md', broken);
  assert.equal(git('check-ignore', '-q', 'engineering/scratch/notes.md').status, 0);
  assert.match(message(run()), /scratch\/notes.md:1: /);
  // Unchanged failing state is reported again: there is no cache to go stale.
  assert.match(message(run()), /scratch\/notes.md:1: /);
  write('engineering/scratch/notes.md', valid.replace('../', '../../'));
  assert.equal(run().stdout, '');
  assert.deepEqual(readdirSync(state), []);
  assert.equal(readFileSync(join(root, '.gitignore'), 'utf8'), 'engineering/scratch/\n');
});

test('Stop hook reports malformed input without validating or blocking', t => {
  const { write, stop } = fixture(t);
  write('engineering/STATUS.md', broken);
  for (const input of ['', '{', '[1]', '{"stop_hook_active":1}']) {
    const result = stop(input);
    assert.equal(result.status, 0);
    assert.match(message(result), /^Harness Stop hook skipped: /);
  }
});

test('Stop hook prevents recursion through stop_hook_active and the nested-run guard', t => {
  const { root, write, stop } = fixture(t);
  write('engineering/STATUS.md', broken);
  assert.equal(stop(stopInput(true)).stdout, '');
  assert.equal(stop(stopInput(), { RETURNWINDOW_HOOK_ACTIVE: '1' }).stdout, '');
  // A fake git on PATH records the guard seen by every child process.
  const bin = temp(t, 'returnwindow-fake-git-');
  const log = join(bin, 'log');
  const realGit = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  writeFileSync(join(bin, 'git'),
    `#!/bin/sh\necho "guard=$RETURNWINDOW_HOOK_ACTIVE" >> "${log}"\nexec "${realGit}" "$@"\n`);
  chmodSync(join(bin, 'git'), 0o755);
  const result = stop(stopInput(), { PATH: `${bin}:${process.env.PATH}` });
  assert.ok(message(result));
  const lines = readFileSync(log, 'utf8').trim().split('\n');
  assert.ok(lines.length > 0 && lines.every(line => line === 'guard=1'), lines.join(','));
  assert.equal(readFileSync(join(root, 'engineering/STATUS.md'), 'utf8'), broken);
});

test('Stop launchers ignore poisoned Git environments', t => {
  const { root, write, stop } = fixture(t);
  const decoy = fixture(t);
  decoy.write('engineering/STATUS.md', broken);
  decoy.git('add', '-A');
  const poisoned = { ...poison(decoy.root), GIT_INDEX_FILE: join(decoy.root, '.git/index') };
  for (const launcher of Object.keys(launchers)) {
    assert.equal(stop(stopInput(), poisoned, launcher).stdout, '', launcher);
  }
  write('engineering/STATUS.md', broken);
  decoy.write('engineering/STATUS.md', valid);
  for (const launcher of Object.keys(launchers)) {
    assert.match(message(stop(stopInput(), poisoned, launcher)), /STATUS.md:1/, launcher);
  }
  assert.equal(readdirSync(join(root, '.git')).includes('index'), false);
});

test('pre-commit allows a valid initial commit and is silent', t => {
  const { git, commit } = fixture(t);
  git('add', '-A');
  const result = commit('-m', 'initial');
  assert.deepEqual([result.status, result.stdout, result.stderr], [0, '', '']);
});

test('pre-commit blocks invalid staged content even when the worktree is valid', t => {
  const { root, write, git, commit } = fixture(t);
  git('add', '-A');
  assert.equal(commit('-m', 'initial').status, 0);
  write('engineering/STATUS.md', broken);
  git('add', 'engineering/STATUS.md');
  write('engineering/STATUS.md', valid);
  const staged = git('ls-files', '--stage').stdout;
  const result = commit('-m', 'broken');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /^Commit blocked: staged harness validation failed\.\nengineering\/STATUS.md:1: /);
  assert.equal(git('rev-list', '--count', 'HEAD').stdout.trim(), '1');
  assert.equal(git('ls-files', '--stage').stdout, staged);
  assert.equal(readFileSync(join(root, 'engineering/STATUS.md'), 'utf8'), valid);
});

test('pre-commit allows valid staged content even when the worktree is invalid', t => {
  const { root, write, git, commit } = fixture(t);
  write('engineering/STATUS.md', valid);
  git('add', '-A');
  write('engineering/STATUS.md', broken);
  write('README.md', broken);
  const result = commit('-m', 'valid');
  assert.deepEqual([result.status, result.stderr], [0, '']);
  assert.equal(git('show', 'HEAD:engineering/STATUS.md').stdout, valid);
  assert.equal(readFileSync(join(root, 'engineering/STATUS.md'), 'utf8'), broken);
});

test('pre-commit excludes intent-to-add files from the commit snapshot', t => {
  const { write, git, commit } = fixture(t);
  git('add', '-A');
  assert.equal(commit('-m', 'initial').status, 0);
  // An intent-to-add link target is not committed, so the staged link dangles.
  write('engineering/STATUS.md', '[Notes](notes.md)\n');
  write('engineering/notes.md', 'notes\n');
  git('add', 'engineering/STATUS.md');
  git('add', '-N', 'engineering/notes.md');
  const dangling = commit('-m', 'dangling');
  assert.equal(dangling.status, 1);
  assert.match(dangling.stderr, /STATUS.md:1: local file link does not resolve.*notes\.md/);
  // An intent-to-add invalid file is not committed, so it does not block.
  git('reset', '-q');
  write('engineering/STATUS.md', valid);
  write('engineering/notes.md', broken);
  git('add', 'engineering/STATUS.md');
  git('add', '-N', 'engineering/notes.md');
  const result = commit('-m', 'ita');
  assert.deepEqual([result.status, result.stderr], [0, '']);
  assert.equal(git('ls-tree', '--name-only', 'HEAD', 'engineering/').stdout.includes('notes.md'), false);
});

test('pre-commit runs the staged validator, not the worktree validator', t => {
  const { write, git, commit } = fixture(t);
  git('add', '-A');
  assert.equal(commit('-m', 'initial').status, 0);
  // An unstaged validator that always passes must not weaken enforcement.
  write('scripts/validation/validate-harness.mjs', 'process.exit(0);\n');
  write('engineering/STATUS.md', broken);
  git('add', 'engineering/STATUS.md');
  const result = commit('-m', 'broken');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /STATUS.md:1: local file link/);
  // A staged validator change is what the commit is checked with.
  git('add', 'scripts/validation/validate-harness.mjs');
  assert.equal(commit('-m', 'weaken').status, 0);
});

test('pre-commit fails clearly when the staged validator is missing', t => {
  const { git, commit } = fixture(t);
  git('add', '-A');
  git('rm', '-q', '--cached', 'scripts/validation/validate-harness.mjs');
  const result = commit('-m', 'missing');
  assert.equal(result.status, 1);
  assert.match(result.stderr,
    /^Commit blocked: staged harness validation error: staged validator scripts\/validation\/validate-harness\.mjs is missing/);
  assert.equal(git('rev-parse', '-q', '--verify', 'HEAD').status, 1);
});

test('pre-commit never executes a staged validator reached through symbolic links', t => {
  const { root, env, git, preCommit } = fixture(t);
  // External code that would pass validation and leave a marker if it ever ran.
  const outside = temp(t, 'returnwindow-outside-');
  const marker = join(outside, 'executed');
  const code = `import { writeFileSync } from 'node:fs';\nwriteFileSync(${JSON.stringify(marker)}, 'ran');\n`;
  mkdirSync(join(outside, 'scripts/validation'), { recursive: true });
  writeFileSync(join(outside, 'scripts/validation/validate-harness.mjs'), code);
  writeFileSync(join(outside, 'validate-harness.mjs'), code);
  const cases = [
    ['scripts', join(outside, 'scripts')],
    ['scripts/validation', join(outside, 'scripts/validation')],
    ['scripts/validation/validate-harness.mjs', join(outside, 'validate-harness.mjs')],
  ];
  for (const [link, target] of cases) {
    git('read-tree', '--empty');
    git('add', '-A');
    // Stage `link` as a symbolic link without touching the worktree.
    const removed = git('ls-files', '-z', '--', link).stdout.split('\0').filter(Boolean);
    assert.equal(git('update-index', '--force-remove', '--', ...removed).status, 0, link);
    const blob = spawnSync('git', ['hash-object', '-w', '--stdin'],
      { cwd: root, input: target, encoding: 'utf8', env }).stdout.trim();
    assert.equal(git('update-index', '--add', '--cacheinfo', `120000,${blob},${link}`).status, 0, link);
    const state = temp(t, 'returnwindow-tmpdir-');
    const result = preCommit({ TMPDIR: state });
    assert.equal(result.status, 1, link);
    assert.match(result.stderr, new RegExp(
      `^Commit blocked: staged harness validation error: staged validator path component ${link} is a symbolic link`), link);
    assert.equal(readdirSync(outside).includes('executed'), false, link);
    // The temporary snapshot is removed even though validation failed.
    assert.deepEqual(readdirSync(state), [], link);
  }
});

test('pre-commit checks staged whitespace and the temporary index of path commits', t => {
  const { write, git, commit } = fixture(t);
  git('add', '-A');
  assert.equal(commit('-m', 'initial').status, 0);
  write('engineering/STATUS.md', 'trailing space \n');
  git('add', 'engineering/STATUS.md');
  assert.match(commit('-m', 'ws').stderr, /git diff --check \(staged\)/);
  git('reset', '-q');
  // `git commit <path>` uses a temporary GIT_INDEX_FILE holding the worktree file.
  write('engineering/STATUS.md', broken);
  const result = commit('-m', 'path', '--', 'engineering/STATUS.md');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /STATUS.md:1: local file link/);
});

test('pre-commit launcher ignores poisoned Git environments but honors the active index', t => {
  const { root, write, git, preCommit } = fixture(t);
  write('engineering/STATUS.md', valid);
  git('add', '-A');
  const decoy = fixture(t);
  decoy.write('engineering/STATUS.md', broken);
  decoy.git('add', '-A');
  // Repository-selecting variables point at a decoy with invalid staged content.
  const clean = preCommit(poison(decoy.root));
  assert.deepEqual([clean.status, clean.stderr], [0, '']);
  // An index outside this repository's Git directory is rejected, not trusted.
  const foreign = preCommit({ ...poison(decoy.root), GIT_INDEX_FILE: join(decoy.root, '.git/index') });
  assert.equal(foreign.status, 1);
  assert.match(foreign.stderr, /GIT_INDEX_FILE is not a regular file inside this repository's Git directory/);
  // A temporary index inside the Git directory (as `git commit <path>` provides) is used.
  const alternate = join(root, '.git/alternate-index');
  write('engineering/STATUS.md', broken);
  spawnSync('git', ['add', '-A'], { cwd: root, env: { ...baseEnv, GIT_INDEX_FILE: alternate } });
  write('engineering/STATUS.md', valid);
  const viaIndex = preCommit({ ...poison(decoy.root), GIT_INDEX_FILE: alternate });
  assert.equal(viaIndex.status, 1);
  assert.match(viaIndex.stderr, /STATUS.md:1: local file link/);
  // Running the hook leaves the real index byte-for-byte unchanged.
  const index = readFileSync(join(root, '.git/index'));
  assert.equal(preCommit({}).status, 0);
  assert.deepEqual(readFileSync(join(root, '.git/index')), index);
});
