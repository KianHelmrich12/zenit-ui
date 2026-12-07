#!/usr/bin/env node
/**
 * Prepares a release in one step, so nobody renames CHANGELOG headings by hand.
 *
 *   npm run release:vorbereiten -- patch|minor|major|<x.y.z[-pre]>
 *   npm run release:vorbereiten -- prepatch|preminor|premajor|prerelease [--preid <id>]
 *
 * The pre-release bumps follow `npm version`: `preminor --preid rc` turns
 * 0.2.4 into 0.3.0-rc.0, `prerelease` turns 0.3.0-rc.0 into 0.3.0-rc.1, and
 * `minor` turns 0.3.0-rc.1 into 0.3.0 (the release the candidates led up to).
 *
 * 1. Raises the version in projects/zenit-ui/package.json.
 * 2. Turns the content of `## [Unreleased]` into `## [<version>] - <today>` and
 *    leaves an empty `## [Unreleased]` above it.
 *
 * Stops without writing anything when `[Unreleased]` is empty (a release
 * without a note is a release nobody can read) or when the target version
 * already has a section. Commits nothing: the change goes through review like
 * any other, and the merge to main publishes it (.github/workflows/publish.yml).
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PKG = resolve(ROOT, 'projects/zenit-ui/package.json');
const LOG = resolve(ROOT, 'CHANGELOG.md');
const SEMVER = /^(\d+)\.(\d+)\.(\d+)(-[0-9A-Za-z.-]+)?$/;

const fail = (message) => {
  console.error(`release-prepare: ${message}`);
  process.exit(1);
};

const PREID = /^[0-9A-Za-z-]+$/;
const PRE_BUMPS = ['prepatch', 'preminor', 'premajor', 'prerelease'];

/** The identifier list after `-`, e.g. `rc.2`; `-0` without `preid`, `-<preid>.0` with one. */
function startPre(preid) {
  return preid ? `${preid}.0` : '0';
}

/** `rc.1` -> `rc.2`; `rc` -> `rc.0`; another `preid` starts over at `<preid>.0`. */
function incrementPre(pre, preid) {
  const ids = pre.split('.');
  if (preid && ids[0] !== preid) return startPre(preid);
  for (let i = ids.length - 1; i >= 0; i--) {
    if (/^\d+$/.test(ids[i])) {
      ids[i] = String(Number(ids[i]) + 1);
      return ids.join('.');
    }
  }
  return [...ids, '0'].join('.');
}

export function nextVersion(current, bump, preid) {
  const m = SEMVER.exec(current);
  if (!m) throw new Error(`current version "${current}" is not semver`);
  if (preid !== undefined) {
    if (!PRE_BUMPS.includes(bump))
      throw new Error(`--preid only goes with ${PRE_BUMPS.join(', ')}, not with "${bump}"`);
    if (!PREID.test(preid) || /^\d+$/.test(preid))
      throw new Error(`--preid "${preid}" must be letters, digits or "-" and not only digits`);
  }
  const [maj, min, pat] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const pre = m[4]?.slice(1);
  if (bump === 'major') return pre && !min && !pat ? `${maj}.0.0` : `${maj + 1}.0.0`;
  if (bump === 'minor') return pre && !pat ? `${maj}.${min}.0` : `${maj}.${min + 1}.0`;
  if (bump === 'patch') return pre ? `${maj}.${min}.${pat}` : `${maj}.${min}.${pat + 1}`;
  if (bump === 'premajor') return `${maj + 1}.0.0-${startPre(preid)}`;
  if (bump === 'preminor') return `${maj}.${min + 1}.0-${startPre(preid)}`;
  if (bump === 'prepatch') return `${maj}.${min}.${pat + 1}-${startPre(preid)}`;
  if (bump === 'prerelease')
    return pre
      ? `${maj}.${min}.${pat}-${incrementPre(pre, preid)}`
      : `${maj}.${min}.${pat + 1}-${startPre(preid)}`;
  if (SEMVER.test(bump)) return bump;
  throw new Error(
    `"${bump}" is neither patch, minor, major, ${PRE_BUMPS.join(', ')} nor a semver version`,
  );
}

/** Splits `[bump, --preid, rc]` or `[bump, --preid=rc]` into `{ bump, preid }`. */
export function parseArgs(args) {
  let bump;
  let preid;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--preid') {
      preid = args[++i];
      if (preid === undefined) throw new Error('--preid needs a value, e.g. --preid rc');
    } else if (a.startsWith('--preid=')) preid = a.slice('--preid='.length);
    else if (a.startsWith('--')) throw new Error(`unknown option "${a}"`);
    else if (bump === undefined) bump = a;
    else throw new Error(`unexpected argument "${a}"`);
  }
  return { bump, preid };
}

export function moveUnreleased(changelog, version, date) {
  const lines = changelog.split('\n');
  const start = lines.findIndex((l) => l.trim() === '## [Unreleased]');
  if (start < 0) throw new Error('CHANGELOG.md has no "## [Unreleased]" heading');
  if (lines.some((l) => l.startsWith(`## [${version}]`)))
    throw new Error(`CHANGELOG.md already has a section for ${version}`);
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  const body = lines.slice(start + 1, end < 0 ? undefined : end);
  if (!body.join('').trim()) throw new Error('"## [Unreleased]" is empty; write the notes first');
  const rest = end < 0 ? [] : lines.slice(end);
  return [
    ...lines.slice(0, start),
    '## [Unreleased]',
    '',
    `## [${version}] - ${date}`,
    ...body,
    ...rest,
  ].join('\n');
}

if (process.argv[1]?.endsWith('release-prepare.mjs')) {
  const usage =
    'usage: npm run release:vorbereiten -- patch|minor|major|<version>' +
    ' | prepatch|preminor|premajor|prerelease [--preid <id>]';
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (e) {
    fail(`${e.message}\n${usage}`);
  }
  if (!args.bump) fail(usage);
  const pkg = JSON.parse(readFileSync(PKG, 'utf8'));
  let version;
  let changelog;
  try {
    version = nextVersion(pkg.version, args.bump, args.preid);
    changelog = moveUnreleased(
      readFileSync(LOG, 'utf8'),
      version,
      new Date().toISOString().slice(0, 10),
    );
  } catch (e) {
    fail(e.message);
  }
  const rawPkg = readFileSync(PKG, 'utf8');
  writeFileSync(PKG, rawPkg.replace(`"version": "${pkg.version}"`, `"version": "${version}"`));
  writeFileSync(LOG, changelog);
  console.log(
    `release-prepare: ${pkg.version} -> ${version}. Review, commit, merge to main; the merge publishes.`,
  );
}
