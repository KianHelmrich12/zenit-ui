import { describe, expect, it } from 'vitest';
import {
  dokuSchluessel,
  objektSchluessel,
  pruefeLabelsDoku,
  zLabelsSchluessel,
} from './labels-doc.mjs';

const QUELLE = [
  "import { InjectionToken } from '@angular/core';",
  '',
  'export interface ZLabels {',
  '  /** `aria-label` of the back button. */',
  '  paginationPrev: string;',
  '',
  '  /**',
  '   * The sentence.',
  '   *',
  '   * @param from: first entry.',
  '   */',
  '  paginationRange: (from: number, to: number) => string;',
  '',
  '  chartDesc: (',
  '    base: number,',
  '    rate: number,',
  '  ) => string;',
  '}',
  '',
  'function euro(wert: number): string {',
  '  return `${wert}`;',
  '}',
  '',
  'export const Z_LABELS_DE = {',
  "  paginationPrev: 'Vorherige Seite',",
  '  paginationRange: (from, to) => `${from} bis ${to}`,',
  '  chartDesc: (base, rate) =>',
  '    `Start: ${base}, plus: ${rate}`,',
  '} satisfies ZLabels;',
  '',
  'export const Z_LABELS_EN = {',
  "  paginationPrev: 'Previous page',",
  '  paginationRange: (from, to) => `${from} to ${to}`,',
  '  chartDesc: (base, rate) =>',
  '    `Starts: ${base}, plus: ${rate}`,',
  '} satisfies ZLabels;',
].join('\n');

const DOKU = [
  '# Labels',
  '',
  '## The registry',
  '',
  '| Symbol    | What it is     |',
  '| --------- | -------------- |',
  '| `ZLabels` | The interface. |',
  '',
  '## Keys',
  '',
  '| Key               | Where it shows up |',
  '| ----------------- | ----------------- |',
  '| `paginationPrev`  | `z-pagination`    |',
  '| `paginationRange` | `z-pagination`    |',
  '| `chartDesc`       | `z-cost-chart`    |',
  '',
  'The keys that take parameters are functions: `comboboxResults`.',
  '',
  '## Application-wide',
  '',
  '| Key        | Note |',
  '| ---------- | ---- |',
  '| `notAKey`  | free |',
].join('\n');

describe('labels-doc', () => {
  it('reads the keys of the interface and of both objects, skipping comments and wrapped lines', () => {
    const erwartet = ['paginationPrev', 'paginationRange', 'chartDesc'];
    expect(zLabelsSchluessel(QUELLE)).toEqual(erwartet);
    expect(objektSchluessel(QUELLE, 'Z_LABELS_DE')).toEqual(erwartet);
    expect(objektSchluessel(QUELLE, 'Z_LABELS_EN')).toEqual(erwartet);
    expect(objektSchluessel(QUELLE, 'Z_LABELS_FR')).toBeNull();
  });

  it('reads only the rows of "## Keys"', () => {
    expect(dokuSchluessel(DOKU)?.map((z) => z.key)).toEqual([
      'paginationPrev',
      'paginationRange',
      'chartDesc',
    ]);
    expect(dokuSchluessel('# Labels\n')).toBeNull();
  });

  it('passes when everything is in sync', () => {
    expect(pruefeLabelsDoku(QUELLE, DOKU)).toEqual([]);
  });

  it('reports a key without row, a row without key and a duplicate row', () => {
    const doku = DOKU.replace('| `chartDesc`       | `z-cost-chart`    |\n', '')
      .replace('`paginationRange` |', '`paginationRang` |')
      .replace(
        '| `paginationPrev`  | `z-pagination`    |',
        '| `paginationPrev`  | `z-pagination`    |\n| `paginationPrev`  | again |',
      );
    expect(pruefeLabelsDoku(QUELLE, doku)).toEqual([
      'docs/labels.md:14: `paginationPrev` has a second row',
      'docs/labels.md:15: `paginationRang` is no key of ZLabels',
      'docs/labels.md: `paginationRange` of ZLabels has no row in "## Keys"',
      'docs/labels.md: `chartDesc` of ZLabels has no row in "## Keys"',
    ]);
  });

  it('reports a first cell that is no single backticked key', () => {
    const doku = DOKU.replace('| `chartDesc`       |', '| chartDesc         |');
    expect(pruefeLabelsDoku(QUELLE, doku)).toEqual([
      'docs/labels.md:15: the first cell of a "## Keys" row has to be one backticked key',
      'docs/labels.md: `chartDesc` of ZLabels has no row in "## Keys"',
    ]);
  });

  it('reports keys missing in or extra to Z_LABELS_EN and Z_LABELS_DE', () => {
    const quelle = QUELLE.replace("  paginationPrev: 'Previous page',\n", '').replace(
      "  paginationPrev: 'Vorherige Seite',",
      "  paginationPrev: 'Vorherige Seite',\n  paginationAlt: 'Alt',",
    );
    expect(pruefeLabelsDoku(quelle, DOKU)).toEqual([
      'labels.ts: `paginationAlt` in Z_LABELS_DE is no key of ZLabels',
      'labels.ts: `paginationPrev` of ZLabels has no entry in Z_LABELS_EN',
    ]);
  });

  it('reports a missing section or a missing interface', () => {
    expect(pruefeLabelsDoku(QUELLE, '# Labels\n')).toEqual([
      'docs/labels.md has no section "## Keys"',
    ]);
    expect(pruefeLabelsDoku('export const Z_LABELS_EN = {\n};\n', DOKU)).toEqual([
      'labels.ts: found no keys in `export interface ZLabels {`',
    ]);
  });
});
