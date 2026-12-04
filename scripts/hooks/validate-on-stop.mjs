// Shared hook entry point. Modes:
//   stop        Advisory Claude Code and Codex Stop hook. Never blocks a turn.
//   pre-commit  Validates the staged tree with the staged validator; blocks invalid commits.
// Neither mode keeps state between runs. The validator always runs as a child process.
import { spawnSync } from 'node:child_process';
import { copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const GUARD = 'RETURNWINDOW_HOOK_ACTIVE';
export const VALIDATOR = 'scripts/validation/validate-harness.mjs';
const MAX_INPUT = 1024 * 1024;
const MAX_LINES = 20;
const MAX_BUFFER = 64 * 1024 * 1024;

function inside(parent, path) {
  const name = relative(parent, path);
  return name !== '..' && !name.startsWith('..' + sep) && !isAbsolute(name);
}

// Environment for every child process: inherited GIT_* variables and global and system
// Git configuration are removed before any repository discovery; the guard is set.
export function isolatedEnvironment(cwd, env = process.env) {
  const clean = Object.fromEntries(Object.entries(env).filter(([name]) => !name.startsWith('GIT_')));
  return {
    ...clean,
    [GUARD]: '1',
    GIT_CEILING_DIRECTORIES: dirname(cwd),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_OPTIONAL_LOCKS: '0',
    LC_ALL: 'C',
  };
}

function run(command, args, cwd, env) {
  return spawnSync(command, args, {
    cwd, encoding: 'utf8', maxBuffer: MAX_BUFFER, env: isolatedEnvironment(cwd, env),
  });
}

function git(cwd, args, env) {
  const result = run('git', args, cwd, env);
  if (result.error || result.status !== 0) {
    const detail = result.error?.message || result.stderr.trim() || `exit ${result.status}`;
    throw new Error(`git ${args[0]} failed: ${detail}`);
  }
  return result.stdout.trim();
}

function summarize(errors) {
  const shown = errors.slice(0, MAX_LINES);
  if (errors.length > shown.length) shown.push(`... ${errors.length - shown.length} more`);
  return shown.join('\n');
}

// Returns the canonical validator path inside `root`. Fails closed unless every path
// component is a real directory (no symbolic links), the validator is a regular file and
// its canonical path stays inside the canonical root.
function validatorPath(root) {
  let path;
  try {
    path = realpathSync(root);
  } catch {
    throw new Error(`validator root ${root} is missing or invalid`);
  }
  const base = path;
  const parts = VALIDATOR.split('/');
  for (const [index, part] of parts.entries()) {
    path = join(path, part);
    const stat = lstatSync(path, { throwIfNoEntry: false });
    const name = parts.slice(0, index + 1).join('/');
    if (stat?.isSymbolicLink()) throw new Error(`validator path component ${name} is a symbolic link`);
    if (index === parts.length - 1 ? !stat?.isFile() : !stat?.isDirectory()) {
      throw new Error(`validator ${VALIDATOR} is missing or is not a regular file`);
    }
  }
  let canonical;
  try {
    canonical = realpathSync(path);
  } catch {
    throw new Error(`validator ${VALIDATOR} cannot be resolved`);
  }
  if (canonical !== path || !inside(base, canonical)) {
    throw new Error(`validator ${VALIDATOR} resolves outside ${base}`);
  }
  return canonical;
}

// Runs the validator stored inside `root` against `root`. Returns its error lines.
export function runValidator(root, env = process.env) {
  const script = validatorPath(root);
  const result = run(process.execPath, [script], root, env);
  if (result.error) throw new Error(`validator did not run: ${result.error.message}`);
  if (result.status === 0) return [];
  const lines = `${result.stderr}${result.stdout}`.split('\n').filter(line => line.trim());
  return lines.length ? lines : [`validator exited with ${result.status ?? result.signal}`];
}

// Parses Stop hook stdin. Returns the input object, or an error string.
export function parseStopInput(text) {
  if (text.length > MAX_INPUT) return 'hook input exceeds 1 MiB';
  let input;
  try {
    input = JSON.parse(text);
  } catch {
    return 'hook input is not valid JSON';
  }
  if (!input || typeof input !== 'object' || Array.isArray(input)) return 'hook input is not a JSON object';
  if ('stop_hook_active' in input && typeof input.stop_hook_active !== 'boolean') {
    return 'stop_hook_active is not a boolean';
  }
  if ('hook_event_name' in input && input.hook_event_name !== 'Stop') return 'hook_event_name is not Stop';
  return input;
}

// Returns the JSON object to print, or null for silent success. Validates on every stop.
export function runStop(root, stdinText, env = process.env) {
  if (env[GUARD]) return null;
  const input = parseStopInput(stdinText);
  if (typeof input === 'string') return { systemMessage: `Harness Stop hook skipped: ${input}.` };
  if (input.stop_hook_active) return null;
  const errors = runValidator(root, env);
  if (!errors.length) return null;
  return { systemMessage: `Harness validation failed (advisory):\n${summarize(errors)}` };
}

// Index Git is committing: GIT_INDEX_FILE when Git provides one inside this repository's
// Git directory (index.lock, or the temporary index of `git commit <path>` and `-a`).
function activeIndex(root, env) {
  const gitDir = realpathSync(git(root, ['rev-parse', '--absolute-git-dir'], env));
  if (!env.GIT_INDEX_FILE) {
    return git(root, ['rev-parse', '--path-format=absolute', '--git-path', 'index'], env);
  }
  const index = resolve(env.GIT_INDEX_FILE);
  if (!lstatSync(index, { throwIfNoEntry: false })?.isFile() || !inside(gitDir, realpathSync(index))) {
    throw new Error('GIT_INDEX_FILE is not a regular file inside this repository\'s Git directory');
  }
  return index;
}

// Writes the active index as a tree in a temporary repository that reads objects through
// alternates, checks that tree out and runs the validator from it. The repository's
// worktree, index and object store are only read. Intent-to-add entries are not in the tree.
export function validateStaged(root, env = process.env) {
  const index = activeIndex(root, env);
  const format = git(root, ['rev-parse', '--show-object-format'], env);
  const objects = git(root, ['rev-parse', '--path-format=absolute', '--git-path', 'objects'], env);
  const head = run('git', ['rev-parse', '-q', '--verify', 'HEAD^{commit}'], root, env).stdout.trim();

  const temp = realpathSync(mkdtempSync(join(tmpdir(), 'returnwindow-staged-')));
  try {
    const work = join(temp, 'repo');
    mkdirSync(work);
    git(work, ['init', '-q', '--template=', `--object-format=${format}`], env);
    writeFileSync(join(work, '.git/objects/info/alternates'), `${objects}\n`);
    copyFileSync(index, join(work, '.git/index'));
    const tree = git(work, ['write-tree'], env);
    git(work, ['read-tree', tree], env);
    if (head) git(work, ['update-ref', 'HEAD', head], env);
    git(work, ['checkout-index', '--all', '--force'], env);
    try {
      return runValidator(work, env);
    } catch (error) {
      throw new Error(`staged ${error.message}`);
    }
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

function main() {
  const root = realpathSync(fileURLToPath(new URL('../../', import.meta.url)));
  const mode = process.argv[2];
  if (mode === 'stop') {
    let output;
    try {
      output = runStop(root, readFileSync(0, 'utf8'));
    } catch (error) {
      output = { systemMessage: `Harness Stop hook error (advisory): ${error.message}` };
    }
    if (output) process.stdout.write(`${JSON.stringify(output)}\n`);
    return;
  }
  if (mode === 'pre-commit') {
    try {
      const errors = validateStaged(root);
      if (errors.length) {
        console.error(`Commit blocked: staged harness validation failed.\n${summarize(errors)}`);
        process.exitCode = 1;
      }
    } catch (error) {
      console.error(`Commit blocked: staged harness validation error: ${error.message}`);
      process.exitCode = 1;
    }
    return;
  }
  console.error('Usage: validate-on-stop.mjs stop|pre-commit');
  process.exitCode = 2;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main();
