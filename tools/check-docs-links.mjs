#!/usr/bin/env node
/**
 * Checks the hand-written Markdown of the repository so it cannot rot.
 *
 * (a) Every relative link and image in a tracked `*.md` file has to point to
 *     a file or folder that exists. Links with a scheme (`https:`, `mailto:`),
 *     pure anchors (`#states`) and links inside code fences or inline code are
 *     skipped. The anchor part of a relative link is not checked.
 * (b) Every guide under `docs/components/*.md` has to be linked from the index
 *     `docs/components/README.md`.
 *
 * Files come from `git ls-files`, so node_modules, dist and tmp never count.
 * Plain Node, no dependencies. Exits non-zero on a mismatch.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WURZEL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const INDEX = 'docs/components/README.md';

/**
 * Removes fenced code blocks and inline code, keeping the line count, so a
 * link in an example is no link and line numbers stay right.
 */
export function ohneCode(text) {
  return text
    .replace(/^( {0,3})(```|~~~)[^\n]*\n[\s\S]*?^\1\2[^\n]*$/gm, (block) =>
      block.replace(/[^\n]/g, ''),
    )
    .replace(/(`+)[^`\n][\s\S]*?\1/g, (code) => code.replace(/[^\n]/g, ''));
}

/** `[{ ziel, zeile }]` for inline links, images and reference definitions. */
export function links(text) {
  const sauber = ohneCode(text);
  const raus = [];
  const zeileVon = (offset) => sauber.slice(0, offset).split('\n').length;
  for (const m of sauber.matchAll(
    /!?\[[^\]\n]*\]\(\s*(<[^>\n]*>|[^)\s]+)(?:\s+["'(][^\n]*?)?\)/g,
  )) {
    raus.push({ ziel: m[1].replace(/^<|>$/g, ''), zeile: zeileVon(m.index) });
  }
  for (const m of sauber.matchAll(/^ {0,3}\[[^\]\n]+\]:\s*(<[^>\n]*>|\S+)/gm)) {
    raus.push({ ziel: m[1].replace(/^<|>$/g, ''), zeile: zeileVon(m.index) });
  }
  return raus;
}

/** The repository path a link points to, or null for external links and anchors. */
export function lokalesZiel(datei, ziel) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(ziel) || ziel.startsWith('#') || ziel.startsWith('//')) {
    return null;
  }
  const pfad = ziel.split(/[?#]/)[0];
  if (!pfad) {
    return null;
  }
  let dekodiert;
  try {
    dekodiert = decodeURIComponent(pfad);
  } catch {
    dekodiert = pfad;
  }
  return dekodiert.startsWith('/')
    ? posix.normalize(dekodiert.slice(1))
    : posix.normalize(posix.join(posix.dirname(datei), dekodiert));
}

/** Guides in `docs/components` that the index does not link. */
export function fehlendImIndex(guides, indexText) {
  const verlinkt = new Set(
    links(indexText)
      .map((l) => lokalesZiel(INDEX, l.ziel))
      .filter(Boolean),
  );
  return guides.filter((g) => basename(g) !== 'README.md' && !verlinkt.has(g));
}

if (process.argv[1]?.endsWith('check-docs-links.mjs')) {
  const r = spawnSync('git', ['ls-files', '-z', '--', '*.md'], { cwd: WURZEL, encoding: 'utf8' });
  if (r.status !== 0) {
    console.error(`check-docs-links: git ls-files failed:\n${r.stderr}`);
    process.exit(1);
  }
  const dateien = r.stdout
    .split('\0')
    .filter(Boolean)
    .filter((d) => existsSync(join(WURZEL, d)));
  const probleme = [];
  let geprueft = 0;

  for (const datei of dateien) {
    const text = readFileSync(join(WURZEL, datei), 'utf8');
    for (const { ziel, zeile } of links(text)) {
      const pfad = lokalesZiel(datei, ziel);
      if (pfad === null) {
        continue;
      }
      geprueft++;
      if (pfad.startsWith('..') || !existsSync(join(WURZEL, pfad))) {
        probleme.push(`${datei}:${zeile}: \`${ziel}\` points to a missing file (${pfad})`);
      }
    }
  }

  const guides = dateien.filter((d) => posix.dirname(d) === 'docs/components');
  for (const g of fehlendImIndex(guides, readFileSync(join(WURZEL, INDEX), 'utf8'))) {
    probleme.push(`${INDEX}: the guide ${g} is not linked from the index`);
  }

  if (probleme.length > 0) {
    console.error(`Docs links: ${probleme.length} problem(s)\n`);
    for (const p of probleme) {
      console.error(`  ${p}`);
    }
    process.exit(1);
  }
  console.log(
    `Docs links: ${dateien.length} files, ${geprueft} relative links, ${guides.length - 1} guides in the index, all resolve.`,
  );
}
