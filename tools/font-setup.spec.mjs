// The self-hosted font block exists in five hand-maintained copies, and the
// versions that `ng add` installs repeat the devDependencies of the root
// package.json. This spec keeps them in step: a weight added in one copy, or a
// dependabot bump of the font packages that leaves FONT_PACKAGES behind, fails
// `npm run test:tools`.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(ROOT, path), 'utf8').replace(/\r\n/g, '\n');

const SCHEMATIC = 'projects/zenit-ui/schematics/ng-add/index.ts';
const README = 'projects/zenit-ui/README.md';
const LLMS = 'tools/generate-llms.mjs';
const DEMO = 'projects/ui-demo/src/styles.css';
const BEISPIEL = 'projects/beispiel-app/src/styles.css';

const FONT_IMPORT = /^\s*@import\s+(['"])((?:material-icons|@fontsource)\/[^'"]+)\1([^;]*);\s*$/;

/** The font `@import` lines of a text, quotes normalised, in their order. */
function fontImports(text) {
  return text
    .split('\n')
    .map((line) => FONT_IMPORT.exec(line))
    .filter(Boolean)
    .map((match) => `@import '${match[2]}'${match[3].trimEnd()};`);
}

/** `@fontsource/inter/400.css` -> `@fontsource/inter`, `material-icons/x.css` -> `material-icons`. */
function packageOf(path) {
  const parts = path.split('/');
  return parts[0].startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0];
}

function between(text, start, end, file) {
  const from = text.indexOf(start);
  expect(from, `${file}: "${start}" not found`).toBeGreaterThanOrEqual(0);
  const to = text.indexOf(end, from + start.length);
  expect(to, `${file}: end of the font block not found`).toBeGreaterThan(from);
  return text.slice(from + start.length, to);
}

function fontPackages() {
  const body = between(read(SCHEMATIC), 'const FONT_PACKAGES', '};', SCHEMATIC);
  return Object.fromEntries(
    [...body.matchAll(/^\s*'([^']+)':\s*'([^']+)',?\s*$/gm)].map((m) => [m[1], m[2]]),
  );
}

const copies = {
  [`${SCHEMATIC} (FONT_IMPORTS)`]: () =>
    fontImports(between(read(SCHEMATIC), 'const FONT_IMPORTS = `', '`;', SCHEMATIC)),
  [`${README} ("Self-host the fonts")`]: () =>
    fontImports(
      between(
        between(read(README), '### 3. Self-host the fonts', '\n### ', README),
        '```css\n',
        '```',
        README,
      ),
    ),
  [`${LLMS} (template)`]: () => fontImports(read(LLMS)),
  [DEMO]: () => fontImports(read(DEMO)),
  [BEISPIEL]: () => fontImports(read(BEISPIEL)),
};

describe('fontImports', () => {
  it('normalises quotes and keeps the layer', () => {
    expect(
      fontImports(
        [
          '   @import "material-icons/iconfont/filled.css" layer(schriften);',
          "@import '@fontsource/inter/400.css';",
          "@import '../../zenit-ui/src/styles/themes.css';",
          'Text with `@import "@fontsource/inter/500.css";` inline.',
        ].join('\n'),
      ),
    ).toEqual([
      "@import 'material-icons/iconfont/filled.css' layer(schriften);",
      "@import '@fontsource/inter/400.css';",
    ]);
  });

  it('names the package of an import path', () => {
    expect(packageOf('@fontsource/inter/400.css')).toBe('@fontsource/inter');
    expect(packageOf('material-icons/iconfont/filled.css')).toBe('material-icons');
  });
});

describe('font setup', () => {
  const [[referenceName, reference], ...others] = Object.entries(copies).map(([name, get]) => [
    name,
    get(),
  ]);

  it('finds the block with the icon layer in the schematic', () => {
    expect(reference.length).toBeGreaterThan(1);
    expect(reference[0]).toBe("@import 'material-icons/iconfont/filled.css' layer(schriften);");
  });

  it.each(others)(`%s has the same imports in the same order as ${referenceName}`, (_, list) => {
    expect(list).toEqual(reference);
  });

  it('installs every imported package with the range of the root package.json', () => {
    // A dependabot pull request of the group "fonts-icons" bumps only
    // package.json: copy the new ranges into FONT_PACKAGES of the schematic.
    const packages = fontPackages();
    const dev = JSON.parse(read('package.json')).devDependencies;
    const imported = [...new Set(reference.map((line) => packageOf(/'([^']+)'/.exec(line)[1])))];

    expect(Object.keys(packages).sort()).toEqual(imported.sort());
    for (const [name, range] of Object.entries(packages)) {
      expect(range, `FONT_PACKAGES['${name}'] vs. package.json`).toBe(dev[name]);
    }
  });
});
