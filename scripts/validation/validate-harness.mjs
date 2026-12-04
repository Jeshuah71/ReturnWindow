import { spawnSync } from 'node:child_process';
import { lstatSync, readdirSync, readFileSync, readlinkSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const skill = '.agents/skills/execute-task/SKILL.md';
const sharedSkillLink = '.claude/skills/execute-task';
const markdownRoots = ['AGENTS.md', 'CLAUDE.md', 'README.md', 'engineering', '.agents/skills', '.claude/skills'];
const required = [
  '.gitignore', 'AGENTS.md', 'CLAUDE.md', 'engineering/CONSTITUTION.md',
  'engineering/STATUS.md', 'engineering/decisions/TEMPLATE.md',
  'engineering/handoffs/TEMPLATE.md', 'engineering/specifications/ARCHITECTURE.md',
  'engineering/specifications/PRODUCT.md', 'engineering/specifications/REQUIREMENTS.md',
  'engineering/tasks/TEMPLATE.md', 'engineering/tasks/TASK-001.md',
  'engineering/tasks/TASK-002.md', skill,
];

function inside(root, path) {
  const name = relative(root, path);
  return name !== '..' && !name.startsWith('..' + sep) && !isAbsolute(name);
}

function markdownDestinations(line) {
  // Look ahead so both the outer link and its nested image are checked.
  const inline = /(?=(?<!\\)\[(?:!\[[^\]]*\]\([^)]*\)|[^\[\]])*\]\(\s*(?:<([^>]+)>|([^\s)]+)))/g;
  const definition = /^ {0,3}\[(?!\^)[^\]]+\]:\s*(?:<([^>]+)>|(\S+))/;
  const reference = line.match(definition);
  return [...line.matchAll(inline), ...(reference ? [reference] : [])]
    .map(match => match[1] ?? match[2]);
}

export function harnessGitEnvironment(root) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));
  return {
    ...env,
    GIT_CEILING_DIRECTORIES: dirname(root),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_OPTIONAL_LOCKS: '0',
    LC_ALL: 'C',
  };
}

function hasDescription(fields, index) {
  const value = fields[index]?.match(/^description:[ \t]+(.+)$/)?.[1].trim();
  if (!value || /^(?:["']\s*["']|null|~)$/.test(value)) return false;
  if (!/^[>|]/.test(value)) return true;
  if (!/^[>|][+-]?$/.test(value)) return false;
  for (const line of fields.slice(index + 1)) {
    if (!line.trim()) continue;
    return /^ +\S/.test(line);
  }
  return false;
}

export function validateHarness(root) {
  root = realpathSync.native(root);
  const errors = [];
  const fail = (name, reason) => errors.push(`${name}: ${reason}`);

  function checkSymlink(name) {
    const path = join(root, name);
    try {
      const target = readlinkSync(path);
      if (isAbsolute(target)) {
        fail(name, 'use a relative symlink target');
        return;
      }
      const destination = resolve(dirname(path), target);
      if (!inside(root, destination)) {
        fail(name, 'symlink target leaves the repository');
        return;
      }
      const resolved = realpathSync.native(path);
      if (!inside(root, resolved)) {
        fail(name, 'symlink resolves outside the repository');
      } else if (name === sharedSkillLink && resolved !== join(root, dirname(skill))) {
        fail(name, `symlink must resolve to ${dirname(skill)}`);
      }
    } catch (error) {
      fail(name, `cannot resolve symlink (${error.code})`);
    }
  }

  function checkMarkdown(name) {
    const lines = readFileSync(join(root, name), 'utf8').replace(/\r?\n$/, '').split(/\r?\n/);
    const limit = name === skill ? 50 : name.startsWith('engineering/handoffs/') ? 40 : null;
    if (limit && lines.length >= limit) {
      fail(name, `keep under ${limit} lines (found ${lines.length})`);
    }
    if (name === skill) {
      const end = lines.indexOf('---', 1);
      const fields = lines.slice(1, end);
      const names = fields.filter(line => /^name:/.test(line));
      const descriptions = fields.flatMap((line, index) => /^description:/.test(line) ? [index] : []);
      if (lines[0] !== '---' || end < 0 || names.length !== 1 ||
          !/^name:\s+execute-task\s*$/.test(names[0]) || descriptions.length !== 1 ||
          !hasDescription(fields, descriptions[0])) {
        fail(name, 'expected YAML frontmatter with name: execute-task and a nonempty description');
      }
    }

    let fence;
    for (const [index, line] of lines.entries()) {
      const marker = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
      if (fence) {
        if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length &&
            !marker[2].trim()) fence = undefined;
        continue;
      }
      if (marker) {
        fence = marker[1];
        continue;
      }
      for (const destination of markdownDestinations(line.replace(/(?<!`)(`+)(?!`).*?(?<!`)\1(?!`)/g, ''))) {
        if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(destination)) continue;
        const location = `${name}:${index + 1}`;
        try {
          const target = decodeURIComponent(destination.split(/[?#]/, 1)[0]);
          const base = dirname(join(root, name));
          // Preserve symlink-sensitive ".." components for the filesystem check.
          const path = isAbsolute(target) ? target : `${base}${sep}${target}`;
          const resolved = inside(root, resolve(path)) && realpathSync.native(path);
          if (!resolved || !inside(root, resolved) || !statSync(resolved).isFile()) {
            fail(location, `local file link does not resolve inside the repository: ${destination}`);
          }
        } catch (error) {
          const reason = error instanceof URIError ? 'invalid local file link' :
            'local file link does not resolve inside the repository';
          fail(location, `${reason}: ${destination}`);
        }
      }
    }
  }

  function scan(name) {
    const path = join(root, name);
    const info = lstatSync(path, { throwIfNoEntry: false });
    if (!info) return;
    if (info.isSymbolicLink()) {
      checkSymlink(name);
    } else if (!inside(root, realpathSync.native(path))) {
      fail(name, 'path resolves outside the repository');
    } else if (info.isDirectory()) {
      for (const entry of readdirSync(path).sort()) {
        if (!entry.startsWith('.')) scan(`${name}/${entry}`);
      }
    } else if (info.isFile() && name.endsWith('.md')) {
      checkMarkdown(name);
    }
  }

  for (const name of required) {
    const path = join(root, name);
    if (!lstatSync(path, { throwIfNoEntry: false })?.isFile() ||
        !inside(root, realpathSync.native(path))) {
      fail(name, 'required foundation file is missing or is not a repository file');
    }
  }
  if (!lstatSync(join(root, sharedSkillLink), { throwIfNoEntry: false })?.isSymbolicLink()) {
    fail(sharedSkillLink, 'required relative directory symlink is missing');
  }

  for (const name of markdownRoots) scan(name);

  const git = args => spawnSync('git', args, {
    cwd: root, encoding: 'utf8', env: harnessGitEnvironment(root),
  });
  const diff = ['diff', '--no-ext-diff', '--no-textconv', '--check'];
  const detail = result => result.error?.message || (result.stdout + result.stderr).trim() ||
    `exit status ${result.status ?? result.signal}`;
  for (const [label, args] of [['unstaged', []], ['staged', ['--cached']]]) {
    const result = git([...diff, ...args]);
    if (result.status !== 0) fail(`git diff --check (${label})`, detail(result));
  }

  const untracked = git(['ls-files', '--others', '--exclude-standard', '-z', '--',
    ...markdownRoots, '.gitignore', 'scripts/validation']);
  if (untracked.status !== 0) {
    fail('git ls-files (untracked)', detail(untracked));
  } else {
    for (const name of untracked.stdout.split('\0').filter(Boolean)) {
      const path = join(root, name);
      if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) continue;
      if (!inside(root, realpathSync.native(path))) {
        fail(name, 'untracked file resolves outside the repository');
        continue;
      }
      const result = git([...diff, '--no-index', '--', '/dev/null', name]);
      // Differences alone return 1. Whitespace and execution errors emit diagnostics.
      if (result.status !== 0 && (result.status !== 1 || result.stdout || result.stderr)) {
        fail('git diff --check (untracked)', detail(result));
      }
    }
  }
  return errors;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const errors = validateHarness(fileURLToPath(new URL('../../', import.meta.url)));
    if (errors.length) {
      console.error(errors.join('\n'));
      process.exitCode = 1;
    } else {
      console.log('Harness validation passed.');
    }
  } catch (error) {
    console.error(`Harness validation failed: ${error.message}`);
    process.exitCode = 1;
  }
}
