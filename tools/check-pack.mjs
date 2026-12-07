#!/usr/bin/env node
/**
 * Content gate for the packed library: what `npm pack` wrote into the tarball
 * is exactly the built package and nothing else.
 *
 *   node tools/check-pack.mjs                     packs dist/zenit-ui and checks that
 *   node tools/check-pack.mjs <file.tgz>…         checks each given tarball
 *   node tools/check-pack.mjs --pack <file.tgz>…  both
 *
 * Without a file (`npm run check:pack`, part of `npm run check`) it runs
 * `npm pack` of dist/zenit-ui into a fresh temporary folder, checks exactly the
 * file npm reports and removes the folder again, so a stale tarball from an
 * earlier version in `pack/` is never the one checked.
 *
 * Reads the tarball itself, not `dist/zenit-ui`, because the tarball is what
 * the publish job uploads. Plain Node (zlib plus a ustar reader), so it runs
 * the same on the Linux runner and on Windows, where `tar` is not the same
 * program in every shell.
 *
 * Fails when
 * - a file lies outside the allowed top-level entries of a built package
 *   (fesm2022, types, styles, schematics, llms*.txt, package.json, README.md,
 *   LICENSE),
 * - anything looks like source or tooling: `src/`, a spec, a `.ts` that is not
 *   a declaration, schematic fixtures, `.npmrc`, `.env`, a nested tarball,
 * - a file contains something shaped like a credential,
 * - `package.json` does not carry the expected name (NPM_PACKAGE_NAME, default
 *   `@zenit-hosting/zenit-ui`) and the version of projects/zenit-ui/package.json,
 * - `package.json` does not declare `"license": "MIT"`, or `LICENSE` is missing
 *   or differs from the LICENSE at the repository root,
 * - a file named by `package.json` is not in the tarball: every target of
 *   `exports` (a `*` pattern needs at least one match), `main`, `module`,
 *   `types`, `typings` and `schematics`, plus `factory` and `schema` of every
 *   schematic in that collection,
 * - the tarball grows past the size limits below.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Twice the size of 0.1.0 (489 kB packed, 2.0 MB unpacked), so ordinary
 * growth passes and an accidentally packed folder does not.
 */
const MAX_PACKED = 1_000_000;
const MAX_UNPACKED = 4_000_000;

const ALLOWED = [
  /^package\.json$/,
  /^README\.md$/,
  /^LICENSE$/,
  /^llms(-full)?\.txt$/,
  // The file is named after the package (ng-packagr): zenit-ui.mjs, zenit-hosting-zenit-ui.mjs …
  /^fesm2022\/[^/]+\.mjs(\.map)?$/,
  /^types\/[^/]+\.d\.ts$/,
  /^styles\/.+\.css$/,
  /^schematics\//,
];

const FORBIDDEN = [
  /(^|\/)src\//,
  /\.spec\./,
  /(^|\/)fixtures\//,
  /(?<!\.d)\.ts$/,
  /(^|\/)\.npmrc$/,
  /(^|\/)\.env(\.|$)/,
  /\.tgz$/,
  /(^|\/)node_modules\//,
];

/** Token formats of GitLab, npm and GitHub, auth lines of an .npmrc, private keys. */
const SECRETS = [
  /\bgl(pat|dt|cbt|ptt|rt|oas)-[\w-]{20,}/,
  /\bnpm_[A-Za-z0-9]{36}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{36}\b/,
  /_authToken\s*=/,
  /(^|\s)_auth\s*=/m,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
];

/** Entries of a ustar archive as npm writes it, with pax `path` records honoured. */
export function entries(tar) {
  const found = [];
  let paxPath;
  for (let at = 0; at + 512 <= tar.length;) {
    const header = tar.subarray(at, at + 512);
    if (header.every((b) => b === 0)) break;
    const text = (from, len) => header.toString('utf8', from, from + len).replace(/\0.*$/s, '');
    const size = parseInt(text(124, 12).trim() || '0', 8);
    const type = text(156, 1) || '0';
    const prefix = text(345, 155);
    const body = tar.subarray(at + 512, at + 512 + size);
    at += 512 + Math.ceil(size / 512) * 512;
    if (type === 'x') {
      paxPath = /\d+ path=([^\n]*)\n/.exec(body.toString('utf8'))?.[1];
      continue;
    }
    const path = paxPath ?? (prefix ? `${prefix}/${text(0, 100)}` : text(0, 100));
    paxPath = undefined;
    if (type === '0') found.push({ path, body });
  }
  return found;
}

/** `./a/b` and `a/b` name the same file of the package. */
const clean = (target) => target.replace(/^\.\//, '');

/** Every string target of an `exports` value: conditions, fallbacks and subpaths alike. */
function exportTargets(value, subpath = '.') {
  if (typeof value === 'string') return [{ subpath, target: value }];
  if (Array.isArray(value)) return value.flatMap((v) => exportTargets(v, subpath));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, v]) =>
      exportTargets(v, key.startsWith('.') ? key : subpath),
    );
  }
  return []; // null excludes a subpath on purpose
}

/** True when `target` (a path or a `*` pattern of `exports`) names a file in `paths`. */
function resolves(target, paths) {
  const rel = clean(target);
  if (!rel.includes('*')) return paths.has(rel);
  const parts = rel.split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`^${parts.join('.+')}$`);
  return [...paths].some((p) => re.test(p));
}

/**
 * Files that the manifest names but the tarball lacks.
 *
 * @param {Record<string, unknown>} manifest the packed package.json
 * @param {Iterable<string>} packagePaths paths of the packed files, relative to `package/`
 * @param {(path: string) => string | undefined} read content of a packed file
 * @returns {string[]} one message per missing file
 */
export function manifestTargetProblems(manifest, packagePaths, read = () => undefined) {
  const paths = new Set(packagePaths);
  const problems = [];
  for (const field of ['main', 'module', 'types', 'typings', 'schematics']) {
    const target = manifest[field];
    if (target === undefined) continue;
    if (typeof target !== 'string' || !paths.has(clean(target))) {
      problems.push(`package.json: ${field} ${JSON.stringify(target)} is not in the tarball`);
    }
  }
  if (manifest.exports !== undefined) {
    for (const { subpath, target } of exportTargets(manifest.exports)) {
      if (!target.startsWith('./')) {
        problems.push(`package.json: exports["${subpath}"] ${target} does not start with ./`);
      } else if (!resolves(target, paths)) {
        problems.push(`package.json: exports["${subpath}"] ${target} is not in the tarball`);
      }
    }
  }
  const collectionPath = typeof manifest.schematics === 'string' && clean(manifest.schematics);
  const collection = collectionPath && read(collectionPath);
  if (collection) {
    const dir = posix.dirname(collectionPath);
    const inPackage = (rel) => posix.join(dir, rel);
    let schematics = {};
    try {
      schematics = JSON.parse(collection).schematics ?? {};
    } catch {
      problems.push(`${collectionPath}: not valid JSON`);
    }
    for (const [name, { factory, schema }] of Object.entries(schematics)) {
      if (factory) {
        const base = inPackage(factory.split('#')[0]);
        if (![base, `${base}.js`, `${base}/index.js`].some((p) => paths.has(p))) {
          problems.push(`${collectionPath}: factory ${factory} of ${name} is not in the tarball`);
        }
      }
      if (schema && !paths.has(inPackage(schema))) {
        problems.push(`${collectionPath}: schema ${schema} of ${name} is not in the tarball`);
      }
    }
  }
  return problems;
}

/**
 * Every problem of one tarball. `packedSize` is the size of the .tgz, `files`
 * its entries; the expected name, version and LICENSE text come from the caller.
 */
export function packProblems({ packedSize, files, expectedName, expectedVersion, licenseText }) {
  const problems = [];

  let unpacked = 0;
  for (const { path, body } of files) {
    unpacked += body.length;
    if (!path.startsWith('package/')) {
      problems.push(`${path}: outside package/`);
      continue;
    }
    const rel = path.slice('package/'.length);
    if (!ALLOWED.some((re) => re.test(rel))) problems.push(`${rel}: not part of a built package`);
    if (FORBIDDEN.some((re) => re.test(rel))) problems.push(`${rel}: source, tooling or config`);
    const content = body.toString('utf8');
    for (const re of SECRETS) {
      if (re.test(content)) problems.push(`${rel}: matches the credential pattern ${re}`);
    }
  }

  const manifest = files.find((f) => f.path === 'package/package.json');
  if (!manifest) {
    problems.push('package.json: missing');
  } else {
    const { name, version, module, license } = JSON.parse(manifest.body.toString('utf8'));
    if (license !== 'MIT')
      problems.push(`package.json: license ${license ?? '(not set)'}, expected MIT`);
    // The bundle named in `module` has to be in the tarball.
    if (!module || !files.some((f) => f.path === `package/${module}`)) {
      problems.push(`package.json: module ${module ?? '(not set)'} is not in the tarball`);
    }
    // Every other file the manifest names (exports, types, schematics and their factories).
    const byPath = new Map(files.map((f) => [f.path.slice('package/'.length), f.body]));
    const { module: _module, ...rest } = JSON.parse(manifest.body.toString('utf8'));
    problems.push(
      ...manifestTargetProblems(rest, byPath.keys(), (p) => byPath.get(p)?.toString('utf8')),
    );
    if (name !== expectedName)
      problems.push(`package.json: name ${name}, expected ${expectedName}`);
    if (version !== expectedVersion) {
      problems.push(`package.json: version ${version}, expected ${expectedVersion}`);
    }
  }
  // ng-packagr copies projects/zenit-ui/LICENSE; it has to be the repository's own.
  const licence = files.find((f) => f.path === 'package/LICENSE');
  if (!licence) problems.push('LICENSE: missing');
  else if (licence.body.toString('utf8') !== licenseText) {
    problems.push('LICENSE: differs from the LICENSE at the repository root');
  }

  for (const needed of ['styles/tokens.css', 'schematics/collection.json']) {
    if (!files.some((f) => f.path === `package/${needed}`)) problems.push(`${needed}: missing`);
  }

  if (packedSize > MAX_PACKED) problems.push(`packed ${packedSize} B > ${MAX_PACKED} B`);
  if (unpacked > MAX_UNPACKED) problems.push(`unpacked ${unpacked} B > ${MAX_UNPACKED} B`);

  return { problems, unpacked };
}

/**
 * What the command line asks for: `--pack` or no file packs `dist/zenit-ui`
 * afresh, every other argument is a tarball to check. A glob such as
 * `pack/*.tgz` can expand to several files; each of them is checked.
 *
 * @param {string[]} args the arguments after the script name
 * @returns {{ pack: boolean, files: string[] }}
 */
export function cliTargets(args) {
  const files = args.filter((arg) => arg !== '--pack');
  return { pack: files.length === 0 || args.includes('--pack'), files };
}

/**
 * Checks every file with `check` and reports which failed.
 *
 * @param {string[]} files tarballs to check
 * @param {(file: string) => string[]} check problems of one tarball
 * @returns {string[]} the files with at least one problem
 */
export function checkAll(files, check) {
  return files.filter((file) => check(file).length > 0);
}

/**
 * Runs npm without a shell. Under `npm run`, npm_execpath names npm's own
 * JavaScript entry, which node starts directly on every platform, so paths
 * with spaces stay one argument and Node 24 prints no DEP0190 warning. Called
 * outside npm, it falls back to `npm`, which needs a shell only on Windows
 * (npm.cmd); there every argument is put in double quotes.
 */
function npm(args) {
  const options = { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] };
  const cli = process.env.npm_execpath;
  if (cli && /\.c?js$/.test(cli)) {
    return spawnSync(process.execPath, [cli, ...args], options);
  }
  if (process.platform === 'win32') {
    // Windows paths cannot contain a double quote, so plain quoting is enough;
    // anything else is refused instead of being escaped half-way.
    if (args.some((a) => a.includes('"'))) {
      throw new Error('check-pack: an npm argument contains a double quote');
    }
    const quoted = args.map((a) => `"${a}"`).join(' ');
    return spawnSync(`npm ${quoted}`, { ...options, shell: true });
  }
  return spawnSync('npm', args, options);
}

/** `npm pack` of dist/zenit-ui into a fresh temporary folder; returns the tarball and the folder. */
function packDist() {
  const dist = resolve(ROOT, 'dist/zenit-ui');
  if (!existsSync(resolve(dist, 'package.json'))) {
    console.error('check-pack: dist/zenit-ui/package.json is missing, run npm run build:lib first');
    process.exit(2);
  }
  const dir = mkdtempSync(join(tmpdir(), 'zenit-ui-pack-'));
  const run = npm(['pack', dist, '--pack-destination', dir, '--json']);
  if (run.status !== 0) {
    rmSync(dir, { recursive: true, force: true });
    console.error(`check-pack: npm pack failed with exit code ${run.status}`);
    process.exit(2);
  }
  const [{ filename }] = JSON.parse(run.stdout);
  return { file: join(dir, filename), dir };
}

/** Problems of one tarball on disk, printed as they are found. */
function checkFile(file) {
  if (!existsSync(file)) {
    console.error(`${file}: no such file (did a pack/*.tgz pattern match nothing?)`);
    return [`${file} is missing`];
  }
  const packed = readFileSync(file);
  const files = entries(gunzipSync(packed));
  const { problems, unpacked } = packProblems({
    packedSize: packed.length,
    files,
    expectedName: process.env.NPM_PACKAGE_NAME || '@zenit-hosting/zenit-ui',
    expectedVersion: JSON.parse(
      readFileSync(resolve(ROOT, 'projects/zenit-ui/package.json'), 'utf8'),
    ).version,
    licenseText: readFileSync(resolve(ROOT, 'LICENSE'), 'utf8'),
  });

  const kb = (n) => `${(n / 1000).toFixed(1)} kB`;
  console.log(
    `${file}: ${files.length} files, ${kb(packed.length)} packed, ${kb(unpacked)} unpacked`,
  );
  for (const p of problems) console.error(`  ${p}`);
  return problems;
}

if (process.argv[1]?.endsWith('check-pack.mjs')) {
  const { pack, files } = cliTargets(process.argv.slice(2));
  const fresh = pack ? packDist() : undefined;
  let failed;
  try {
    failed = checkAll(fresh ? [...files, fresh.file] : files, checkFile);
  } finally {
    if (fresh) rmSync(fresh.dir, { recursive: true, force: true });
  }
  if (failed.length) {
    console.error(`check-pack: problems in ${failed.join(', ')}`);
    process.exit(1);
  }
  console.log('check-pack: ok');
}
