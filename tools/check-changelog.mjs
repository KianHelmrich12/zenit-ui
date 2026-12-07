#!/usr/bin/env node
/**
 * Changelog gate of a pull request.
 *
 *   node tools/check-changelog.mjs <base-ref>     e.g. origin/main
 *
 * A change to what the package ships (projects/zenit-ui/ without specs and
 * test fixtures) must come with an entry in CHANGELOG.md. The diff of
 * CHANGELOG.md against the merge base counts as an entry when it
 *
 * - adds a line that is not a heading inside `## [Unreleased]`, or
 * - adds a version heading `## [x.y.z]` whose section has content, which is
 *   what `npm run release:vorbereiten` produces for the release pull request.
 *
 * A heading alone (`### Fixed` without a bullet) or an edit in an already
 * released section is no entry. Changes to the demo, the example app, docs,
 * tools or CI need no entry.
 *
 * The workflow skips this check for a pull request with the label
 * `kein-changelog`, for changes that really ship nothing a consumer notices.
 *
 * Exit code 1 with the list of shipped files when the entry is missing.
 */

import { spawnSync } from 'node:child_process';
import { releaseNotes } from './release-notes.mjs';

/** Files that end up in the published package or change its behaviour. */
export function shippedFiles(changed) {
  return changed.filter(
    (f) =>
      f.startsWith('projects/zenit-ui/') &&
      !/\.spec\.ts$/.test(f) &&
      !f.includes('/testing/') &&
      !f.includes('/fixtures/') &&
      !f.endsWith('/eslint.config.js') &&
      !f.endsWith('/tsconfig.spec.json'),
  );
}

/**
 * Added lines of a `git diff --unified=0` of one file, with their 1-based
 * line number in the new version of the file.
 */
function addedLines(diffText) {
  const added = [];
  let line = 0;
  for (const l of diffText.split(/\r?\n/)) {
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(l);
    if (hunk) {
      line = Number(hunk[1]);
    } else if (line > 0 && l.startsWith('+') && !l.startsWith('+++')) {
      added.push({ line, text: l.slice(1) });
      line++;
    }
  }
  return added;
}

/**
 * Whether the CHANGELOG.md diff (`git diff --unified=0`) adds an entry, judged
 * against the CHANGELOG.md of HEAD.
 */
export function hasEntry(diffText, changelogAtHead) {
  const lines = changelogAtHead.split(/\r?\n/);
  /** The `## ` heading above a 1-based line of the HEAD file. */
  const sectionOf = (lineNo) => {
    for (let i = lineNo - 1; i >= 0; i--) {
      if (lines[i]?.startsWith('## ')) return lines[i].trim();
    }
    return null;
  };

  for (const { line, text } of addedLines(diffText)) {
    const t = text.trim();
    const version = /^## \[([^\]]+)\]/.exec(t)?.[1];
    if (version && version !== 'Unreleased' && releaseNotes(version, changelogAtHead)) return true;
    if (!t || t.startsWith('#')) continue;
    if (sectionOf(line) === '## [Unreleased]') return true;
  }
  return false;
}

if (process.argv[1]?.endsWith('check-changelog.mjs')) {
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
  const shipped = shippedFiles(changed);

  if (shipped.length === 0) {
    console.log('check-changelog: no shipped file changed, no entry needed');
    process.exit(0);
  }

  const diff = git('diff', '--unified=0', `${mergeBase}...HEAD`, '--', 'CHANGELOG.md');
  if (hasEntry(diff, git('show', 'HEAD:CHANGELOG.md'))) {
    console.log(
      `check-changelog: ${shipped.length} shipped file(s) changed, CHANGELOG.md has an entry`,
    );
    process.exit(0);
  }

  console.error(
    [
      'check-changelog: the package changes, but CHANGELOG.md has no new entry.',
      'Describe the change under "## [Unreleased]" (Added, Changed, Deprecated, Removed, Fixed, Security).',
      'A heading alone or an edit in a released section does not count.',
      'If a consumer notices nothing, give the pull request the label "kein-changelog".',
      '',
      'Shipped files changed:',
      ...shipped.map((f) => `  ${f}`),
    ].join('\n'),
  );
  process.exit(1);
}
