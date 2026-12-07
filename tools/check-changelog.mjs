#!/usr/bin/env node
/**
 * Changelog gate of a pull request.
 *
 *   node tools/check-changelog.mjs <base-ref>     e.g. origin/main
 *
 * A change to what the package ships (projects/zenit-ui/ without specs and
 * test fixtures) must come with an entry in CHANGELOG.md: the diff of
 * CHANGELOG.md against the merge base has to add at least one line below
 * `## [Unreleased]` or inside a new version section. Changes to the demo, the
 * example app, docs, tools or CI need no entry.
 *
 * The workflow skips this check for a pull request with the label
 * `kein-changelog`, for changes that really ship nothing a consumer notices.
 *
 * Exit code 1 with the list of shipped files when the entry is missing.
 */

import { spawnSync } from 'node:child_process';

const base = process.argv[2];
if (!base) {
  console.error('usage: node tools/check-changelog.mjs <base-ref>');
  process.exit(1);
}

const git = (...args) => {
  const r = spawnSync('git', args, { encoding: 'utf8' });
  if (r.status !== 0) {
    console.error(`check-changelog: git ${args.join(' ')} failed:\n${r.stderr}`);
    process.exit(1);
  }
  return r.stdout;
};

const mergeBase = git('merge-base', base, 'HEAD').trim();
const changed = git('diff', '--name-only', `${mergeBase}...HEAD`).split('\n').filter(Boolean);

/** Files that end up in the published package or change its behaviour. */
const shipped = changed.filter(
  (f) =>
    f.startsWith('projects/zenit-ui/') &&
    !/\.spec\.ts$/.test(f) &&
    !f.includes('/testing/') &&
    !f.includes('/fixtures/') &&
    !f.endsWith('/eslint.config.js') &&
    !f.endsWith('/tsconfig.spec.json'),
);

if (shipped.length === 0) {
  console.log('check-changelog: no shipped file changed, no entry needed');
  process.exit(0);
}

const diff = git('diff', '--unified=0', `${mergeBase}...HEAD`, '--', 'CHANGELOG.md');
const added = diff
  .split('\n')
  .filter((l) => l.startsWith('+') && !l.startsWith('+++'))
  .map((l) => l.slice(1).trim())
  .filter((l) => l && !l.startsWith('## '));

if (added.length > 0) {
  console.log(
    `check-changelog: ${shipped.length} shipped file(s) changed, CHANGELOG.md has an entry`,
  );
  process.exit(0);
}

console.error(
  [
    'check-changelog: the package changes, but CHANGELOG.md has no new entry.',
    'Describe the change under "## [Unreleased]" (Added, Changed, Deprecated, Removed, Fixed, Security).',
    'If a consumer notices nothing, give the pull request the label "kein-changelog".',
    '',
    'Shipped files changed:',
    ...shipped.map((f) => `  ${f}`),
  ].join('\n'),
);
process.exit(1);
