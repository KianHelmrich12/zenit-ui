// publish.yml can run on a commit that never went through CI (a tag pushed by
// hand, a release created in the browser, "Run workflow"). This spec keeps its
// job 'publish' in step with the checks, the build and the unit tests of
// ci.yml, so such a run cannot publish what CI would have stopped.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');

/**
 * The lines of one job below `jobs:`, read as text: from `  <name>:` up to the
 * next line with the same indentation.
 */
export function jobLines(workflow, name) {
  const lines = workflow.split(/\r?\n/);
  const jobs = lines.indexOf('jobs:');
  if (jobs === -1) return undefined;
  const start = lines.indexOf(`  ${name}:`, jobs);
  if (start === -1) return undefined;
  const end = lines.findIndex((line, i) => i > start && /^ {0,2}\S/.test(line));
  return lines.slice(start + 1, end === -1 ? undefined : end);
}

/**
 * The commands of `- run:` steps that call an npm script (`npm run <name>`)
 * or a unit test target (`npx ng test <project>`), without further options.
 */
export function checkCommands(lines) {
  return lines
    .map((line) => /^\s*-?\s*run:\s*(.+?)\s*$/.exec(line)?.[1])
    .filter((command) => command !== undefined)
    .map(
      (command) =>
        /^npm run [\w:-]+/.exec(command)?.[0] ?? /^npx ng test [\w-]+/.exec(command)?.[0],
    )
    .filter((command) => command !== undefined);
}

describe('jobLines and checkCommands', () => {
  const workflow = [
    'name: Test',
    'jobs:',
    '  first:',
    '    steps:',
    '      - run: npm ci --no-audit --no-fund',
    '      - run: npm run lint',
    '      # - run: npm run commented',
    '      - run: npx ng test lib --watch=false --configuration ci',
    '      - name: Pack',
    '        run: npm run check:pack',
    '  second:',
    '    steps:',
    '      - run: npm run other',
  ].join('\n');

  it('reads one job up to the next one', () => {
    expect(checkCommands(jobLines(workflow, 'first'))).toEqual([
      'npm run lint',
      'npx ng test lib',
      'npm run check:pack',
    ]);
    expect(checkCommands(jobLines(workflow, 'second'))).toEqual(['npm run other']);
  });

  it('finds no job that is not there', () => {
    expect(jobLines(workflow, 'third')).toBeUndefined();
    expect(jobLines('name: Test', 'first')).toBeUndefined();
  });
});

// The Windows job of ci.yml runs these configs and uploads playwright-report/ and
// test-results/ when it fails. Without forbidOnly a committed test.only runs one test
// green; without the HTML reporter and a trace the artifact holds only screenshot diffs.
describe('Playwright configs in CI', () => {
  const configs = [
    'playwright.config.ts',
    'playwright.interaktion.config.ts',
    'playwright.beispiel.config.ts',
  ];
  const ci = read('.github/workflows/ci.yml');

  for (const config of configs) {
    const source = read(config);

    it(`${config} forbids test.only in CI`, () => {
      expect(source).toMatch(/^\s*forbidOnly:\s*!!process\.env\[['"]CI['"]\],?\s*$/m);
    });

    it(`${config} writes an HTML report and keeps traces of failures in CI`, () => {
      expect(source).toMatch(/\['html',\s*\{[^}]*open:\s*'never'/);
      expect(source).toMatch(/trace:\s*process\.env\[['"]CI['"]\]\s*\?\s*'retain-on-failure'/);
    });
  }

  it('gives every config its own report folder below the uploaded one', () => {
    const folders = configs.map(
      (config) => /outputFolder:\s*'([^']+)'/.exec(read(config))?.[1] ?? config,
    );
    for (const folder of folders) expect(folder).toMatch(/^playwright-report\/[\w-]+$/);
    expect(new Set(folders).size).toBe(configs.length);
    expect(ci).toMatch(/^\s+playwright-report\/$/m);
    expect(ci).toMatch(/^\s+test-results\/$/m);
  });
});

// The Linux job runs the Playwright suites without their screenshot comparisons; the
// baselines in e2e/screenshots belong to Windows. Without --ignore-snapshots it would fail
// every screenshot test, and outside the needs of ci-ok a red run would not block a merge.
describe('Playwright behaviour job on Linux', () => {
  const ci = read('.github/workflows/ci.yml');
  const scripts = JSON.parse(read('package.json')).scripts;
  const lines = jobLines(ci, 'e2e-linux') ?? [];

  it('runs on ubuntu with the chromium of Playwright', () => {
    expect(lines).toContain('    runs-on: ubuntu-latest');
    expect(lines.join('\n')).toMatch(/run: npx playwright install --with-deps chromium$/m);
  });

  it('runs the demo and example suites through scripts with --ignore-snapshots', () => {
    expect(checkCommands(lines)).toEqual([
      'npm run e2e:verhalten',
      'npm run e2e:beispiel:verhalten',
    ]);
    expect(scripts['e2e:verhalten']).toBe(`${scripts['e2e']} --ignore-snapshots`);
    expect(scripts['e2e:beispiel:verhalten']).toBe(`${scripts['e2e:beispiel']} --ignore-snapshots`);
  });

  it('uploads the report when it fails', () => {
    const job = lines.join('\n');
    expect(job).toMatch(/if: failure\(\)/);
    expect(job).toMatch(/^\s+playwright-report\/$/m);
    expect(job).toMatch(/^\s+test-results\/$/m);
  });

  it('is one of the jobs that CI ok waits for', () => {
    const needs = jobLines(ci, 'ci-ok')
      ?.map((line) => /^\s+needs:\s*\[(.*)\]\s*$/.exec(line)?.[1])
      .find((list) => list !== undefined);
    expect(needs?.split(',').map((name) => name.trim())).toEqual(
      expect.arrayContaining(['e2e', 'e2e-linux']),
    );
  });
});

describe('publish.yml runs the checks of ci.yml', () => {
  const ci = read('.github/workflows/ci.yml');
  const publish = checkCommands(jobLines(read('.github/workflows/publish.yml'), 'publish') ?? []);

  it('has a publish job with checks', () => {
    expect(publish).toContain('npm run build:lib');
  });

  for (const job of ['checks', 'build', 'test']) {
    it(`runs every check of the CI job '${job}'`, () => {
      const lines = jobLines(ci, job);
      expect(lines, `job '${job}' in ci.yml`).toBeDefined();
      const commands = checkCommands(lines);
      expect(commands.length).toBeGreaterThan(0);
      expect(commands.filter((command) => !publish.includes(command))).toEqual([]);
    });
  }
});
