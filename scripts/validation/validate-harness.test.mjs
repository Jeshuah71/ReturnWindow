import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { harnessGitEnvironment, validateHarness } from './validate-harness.mjs';

const skill = '.agents/skills/execute-task/SKILL.md';
const link = '.claude/skills/execute-task';
const metadata = '---\nname: execute-task\ndescription: Execute an assigned task.\n---\n';

function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'returnwindow-harness-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', [
    `--git-dir=${join(root, '.git')}`, `--work-tree=${root}`, ...args,
  ], {
    cwd: root,
    stdio: 'pipe',
    env: harnessGitEnvironment(root),
  });
  function write(name, content = '') {
    const path = join(root, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  for (const name of [
    '.gitignore', 'AGENTS.md', 'CLAUDE.md', 'engineering/CONSTITUTION.md',
    'engineering/STATUS.md', 'engineering/decisions/TEMPLATE.md',
    'engineering/handoffs/TEMPLATE.md', 'engineering/specifications/ARCHITECTURE.md',
    'engineering/specifications/PRODUCT.md', 'engineering/specifications/REQUIREMENTS.md',
    'engineering/tasks/TEMPLATE.md', 'engineering/tasks/TASK-001.md',
    'engineering/tasks/TASK-002.md',
  ]) write(name);

  write(skill, metadata + '[Policy](../../../AGENTS.md)\n');
  mkdirSync(join(root, dirname(link)), { recursive: true });
  symlinkSync('../../.agents/skills/execute-task', join(root, link));
  git('init', '--template=');
  return { root, write, git };
}

test('valid fixture passes and unrelated Markdown, code and external links are skipped', t => {
  const { root, write } = fixture(t);
  write('engineering/STATUS.md', [
    '[Instructions](../AGENTS.md#heading)',
    '[external](https://example.invalid/missing.md)',
    '[section](#heading)',
    '[spec]: specifications/PRODUCT.md',
    '`[example](missing.md)`',
    '~~~md',
    '[example](missing.md)',
    '~~~',
  ].join('\n'));
  write('generated/example.md', '[example](missing.md)');
  assert.deepEqual(validateHarness(root), []);
});

test('reports a missing foundation file and broken inline and reference links', t => {
  const { root, write } = fixture(t);
  rmSync(join(root, 'engineering/specifications/PRODUCT.md'));
  write('engineering/STATUS.md', '[Product](specifications/PRODUCT.md)\n[other]: missing.md\n');
  assert.deepEqual(validateHarness(root), [
    'engineering/specifications/PRODUCT.md: required foundation file is missing or is not a repository file',
    'engineering/STATUS.md:1: local file link does not resolve inside the repository: specifications/PRODUCT.md',
    'engineering/STATUS.md:2: local file link does not resolve inside the repository: missing.md',
  ]);
});

test('checks all root Markdown documents, including an untracked README', t => {
  const { root, write } = fixture(t);
  const names = ['AGENTS.md', 'CLAUDE.md', 'README.md'];
  for (const name of names) write(name, '[Broken](missing.md)\n');
  assert.deepEqual(validateHarness(root), names.map(name =>
    `${name}:1: local file link does not resolve inside the repository: missing.md`));
});

test('skips footnote labels and checks links in footnotes and nested images', t => {
  const { root, write } = fixture(t);
  write('engineering/STATUS.md', [
    'See note[^note].',
    '[^note]: Prose with a [link](missing-note.md).',
    '[![Alt](missing-image.png)](missing-page.md)',
    '[![Alt](../AGENTS.md)](../CLAUDE.md)',
  ].join('\n') + '\n');
  assert.deepEqual(validateHarness(root), [
    'engineering/STATUS.md:2: local file link does not resolve inside the repository: missing-note.md',
    'engineering/STATUS.md:3: local file link does not resolve inside the repository: missing-page.md',
    'engineering/STATUS.md:3: local file link does not resolve inside the repository: missing-image.png',
  ]);
});

test('enforces exclusive line limits with or without a final newline', t => {
  const { root, write } = fixture(t);
  const handoff = 'engineering/handoffs/2026-12-03-TASK-003.md';
  write(handoff, 'line\n'.repeat(39));
  write(skill, metadata + 'line\n'.repeat(45));
  assert.deepEqual(validateHarness(root), []);
  write(handoff, 'line\n'.repeat(39) + 'line');
  write(skill, metadata + 'line\n'.repeat(46));
  assert.deepEqual(validateHarness(root), [
    `${handoff}: keep under 40 lines (found 40)`,
    `${skill}: keep under 50 lines (found 50)`,
  ]);
});

test('rejects missing, empty and incorrect skill metadata', t => {
  const { root, write } = fixture(t);
  for (const content of ['', metadata.replace('Execute an assigned task.', '""'),
    metadata.replace('name: execute-task', 'name: other')]) {
    write(skill, content);
    assert.match(validateHarness(root).join('\n'), /expected YAML frontmatter/);
  }
});

test('accepts a folded skill description and rejects an empty folded block', t => {
  const { root, write } = fixture(t);
  write(skill, metadata.replace('Execute an assigned task.', '>-\n  Execute an\n  assigned task.'));
  assert.deepEqual(validateHarness(root), []);
  write(skill, metadata.replace('Execute an assigned task.', '>\n\nother: value'));
  assert.match(validateHarness(root).join('\n'), /nonempty description/);
});

test('rejects missing, absolute, dangling and misdirected skill symlinks', t => {
  const { root } = fixture(t);
  const path = join(root, link);
  rmSync(path);
  assert.match(validateHarness(root).join('\n'), /required relative directory symlink is missing/);
  for (const [target, message] of [
    [join(root, dirname(skill)), /use a relative symlink target/],
    ['missing', /cannot resolve symlink \(ENOENT\)/],
    ['../../engineering', /symlink must resolve to/],
    ['../../../outside', /symlink target leaves the repository/],
    ['execute-task', /cannot resolve symlink \(ELOOP\)/],
  ]) {
    symlinkSync(target, path);
    assert.match(validateHarness(root).join('\n'), message);
    rmSync(path);
  }
});

test('reports Git whitespace errors in staged and unstaged changes', t => {
  const { root, write, git } = fixture(t);
  write('engineering/STATUS.md', 'staged \n');
  git('add', 'engineering/STATUS.md');
  write('engineering/STATUS.md', 'unstaged \n');
  const errors = validateHarness(root);
  assert.equal(errors.length, 2);
  assert.match(errors[0], /unstaged.*engineering\/STATUS.md:1: trailing whitespace/);
  assert.match(errors[1], /staged.*engineering\/STATUS.md:1: trailing whitespace/);
});

test('rejects escaping links and symlink chains without scanning external Markdown', t => {
  const { root, write } = fixture(t);
  const outside = fixture(t);
  outside.write('README.md', '[External content](missing.md) \n');
  outside.write('nested/keep');
  symlinkSync(`../${outside.root.split('/').at(-1)}`, join(root, 'outside'));
  symlinkSync('../outside/README.md', join(root, 'engineering', 'external.md'));
  symlinkSync('../AGENTS.md', join(root, 'engineering', 'internal.md'));
  symlinkSync('outside/nested', join(root, 'alias'));
  write('README.md', [
    `[Lexical escape](../${outside.root.split('/').at(-1)}/README.md)`,
    '[Resolved escape](engineering/external.md)',
    '[Internal alias](engineering/internal.md)',
    '[Parent after symlink](alias/../README.md)',
  ].join('\n') + '\n');
  assert.deepEqual(validateHarness(root), [
    `README.md:1: local file link does not resolve inside the repository: ../${outside.root.split('/').at(-1)}/README.md`,
    'README.md:2: local file link does not resolve inside the repository: engineering/external.md',
    'README.md:4: local file link does not resolve inside the repository: alias/../README.md',
    'engineering/external.md: symlink resolves outside the repository',
  ]);
});

test('checks relevant untracked files without staging them and skips ignored files', t => {
  const { root, write, git } = fixture(t);
  write('.gitignore', 'ignored.md\n');
  write('engineering/ignored.md', 'ignored \n');
  write('generated/unrelated.md', 'unrelated \n');
  write('scripts/validation/untracked check.mjs', 'trailing \n');
  const errors = validateHarness(root);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /untracked.*untracked check\.mjs:1: trailing whitespace/);
  assert.equal(git('ls-files').length, 0);
  assert.equal(existsSync(join(root, '.git/index')), false);
});

test('fixture Git and validator ignore inherited repository paths and Git configuration', t => {
  const decoy = fixture(t);
  decoy.git('add', '--all');
  const index = join(decoy.root, '.git/index');
  const config = join(decoy.root, '.git/config');
  const alternateIndex = join(decoy.root, 'alternate-index');
  copyFileSync(index, alternateIndex);
  const globalConfig = join(decoy.root, 'global-config');
  const systemConfig = join(decoy.root, 'system-config');
  const defaultGlobalConfig = join(decoy.root, '.gitconfig');
  const poison = '[core]\n  whitespace = -trailing-space\n[init]\n  defaultObjectFormat = invalid\n';
  writeFileSync(globalConfig, poison);
  writeFileSync(systemConfig, poison);
  writeFileSync(defaultGlobalConfig, poison);
  const protectedPaths = [index, alternateIndex, config, globalConfig, systemConfig, defaultGlobalConfig,
    join(decoy.root, 'engineering/STATUS.md')];
  const before = protectedPaths.map(path => readFileSync(path));
  const decoyStatus = decoy.git('status', '--porcelain', '--untracked-files=all');
  const poisoned = {
    HOME: decoy.root,
    GIT_DIR: join(decoy.root, '.git'),
    GIT_WORK_TREE: decoy.root,
    GIT_INDEX_FILE: alternateIndex,
    GIT_COMMON_DIR: join(decoy.root, '.git'),
    GIT_OBJECT_DIRECTORY: join(decoy.root, '.git/objects'),
    GIT_CONFIG_GLOBAL: globalConfig,
    GIT_CONFIG_SYSTEM: systemConfig,
    GIT_CONFIG_NOSYSTEM: '0',
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: 'core.whitespace',
    GIT_CONFIG_VALUE_0: '-trailing-space',
  };
  for (const [key, value] of Object.entries(poisoned)) {
    const previous = process.env[key];
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
    process.env[key] = value;
  }

  const { root, write, git } = fixture(t);
  assert.equal(harnessGitEnvironment(root).GIT_CONFIG_NOSYSTEM, '1');
  assert.doesNotMatch(git('config', '--show-scope', '--list').toString(), /^(global|system|command)\s/m);
  write('engineering/STATUS.md', 'staged \n');
  git('add', 'engineering/STATUS.md');
  assert.equal(git('ls-files').toString(), 'engineering/STATUS.md\n');
  const [error, ...rest] = validateHarness(root);
  assert.match(error, /staged\).*engineering\/STATUS.md:1: trailing whitespace/);
  assert.deepEqual(rest, []);
  assert.deepEqual(protectedPaths.map(path => readFileSync(path)), before);
  assert.deepEqual(decoy.git('status', '--porcelain', '--untracked-files=all'), decoyStatus);
});

test('CLI reports success and failure using the fixture repository', t => {
  const { root, write } = fixture(t);
  const script = join(root, 'scripts/validation/validate-harness.mjs');
  mkdirSync(dirname(script), { recursive: true });
  copyFileSync(fileURLToPath(new URL('./validate-harness.mjs', import.meta.url)), script);
  const run = () => spawnSync(process.execPath, [script], { cwd: dirname(root), encoding: 'utf8' });
  const success = run();
  assert.equal(success.status, 0, success.stderr);
  assert.equal(success.stdout, 'Harness validation passed.\n');
  write('engineering/STATUS.md', '[Broken](missing.md)\n');
  const failure = run();
  assert.equal(failure.status, 1);
  assert.match(failure.stderr, /engineering\/STATUS.md:1:.*missing.md/);
});
