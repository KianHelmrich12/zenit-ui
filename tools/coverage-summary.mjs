#!/usr/bin/env node
/**
 * Turns a Cobertura report into a Markdown table for the job summary.
 *
 *   node tools/coverage-summary.mjs coverage/zenit-ui/cobertura-coverage.xml >> "$GITHUB_STEP_SUMMARY"
 *
 * One row for the whole library, then one per folder of src/lib, weakest
 * branch coverage first. The thresholds that fail the run are in the `ci`
 * configuration of the `test` target in angular.json; this only reports.
 * Prints a note instead of a table when the report is missing.
 */

import { existsSync, readFileSync } from 'node:fs';

const attr = (tag, name) => Number(new RegExp(`${name}="([\\d.]+)"`).exec(tag)?.[1] ?? NaN);
const pct = (rate) =>
  Number.isNaN(rate) ? 'n/a' : `${(rate * 100).toFixed(1).replace('.', ',')} %`;

/** The Markdown table for one Cobertura report, weakest branch coverage first. */
export function coverageSummary(xml) {
  const root = /<coverage [^>]*>/.exec(xml)?.[0] ?? '';
  const packages = [...xml.matchAll(/<package [^>]*>/g)]
    .map(([tag]) => ({
      name: /name="([^"]*)"/.exec(tag)?.[1] ?? '?',
      lines: attr(tag, 'line-rate'),
      branches: attr(tag, 'branch-rate'),
    }))
    .sort((a, b) => a.branches - b.branches);

  return [
    '### Coverage',
    '',
    '| Folder | Lines | Branches |',
    '| --- | ---: | ---: |',
    `| **zenit-ui** | **${pct(attr(root, 'line-rate'))}** | **${pct(attr(root, 'branch-rate'))}** |`,
    ...packages.map((p) => `| ${p.name} | ${pct(p.lines)} | ${pct(p.branches)} |`),
  ].join('\n');
}

if (process.argv[1]?.endsWith('coverage-summary.mjs')) {
  const file = process.argv[2] ?? 'coverage/zenit-ui/cobertura-coverage.xml';
  if (!existsSync(file)) {
    console.log(`### Coverage\n\nNo report at \`${file}\`.`);
    process.exit(0);
  }
  console.log(coverageSummary(readFileSync(file, 'utf8')));
}
