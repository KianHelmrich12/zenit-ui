import { describe, expect, it } from 'vitest';
import {
  compareOptions,
  compareOptionsList,
  flagName,
  readOptionsList,
  readOptionsTable,
  schemaOptions,
} from './schematic-options.mjs';

const SCHEMA = {
  properties: {
    path: { type: 'string' },
    project: { type: 'string', $default: { $source: 'projectName' } },
    themes: { type: 'boolean', default: false },
    toastOutlet: { type: 'boolean', default: true },
    rules: { type: 'string', default: 'icon,button,chip' },
  },
  required: ['path'],
};

const GUIDE = [
  '# Schematic',
  '',
  '## Options',
  '',
  '| Option | Type | Default | Meaning |',
  '| --- | --- | --- | --- |',
  '| `--path` | string | required | Folder. |',
  '| `--project` | string | the only application | Application to wire up. |',
  '| `--themes` | boolean | `false` | Also the themes. |',
  '| `--toast-outlet` | boolean | `true` | Mount `<z-toast-outlet />`. |',
  '| `--rules` | string | all | Comma-separated subset of `icon,button,chip`. |',
  "| `--dry-run` | | | The CLI's own flag. |",
  '',
  '## Next',
  '',
  '| Option | Default |',
  '| --- | --- |',
  '| `--not-read` | `x` |',
].join('\n');

const options = schemaOptions(SCHEMA);

describe('flagName and schemaOptions', () => {
  it('kebab-cases the property name', () => {
    expect(flagName('toastOutlet')).toBe('--toast-outlet');
    expect(flagName('printReport')).toBe('--print-report');
    expect(flagName('path')).toBe('--path');
  });

  it('keeps type, default and required in schema order', () => {
    expect(options.map((o) => o.flag)).toEqual([
      '--path',
      '--project',
      '--themes',
      '--toast-outlet',
      '--rules',
    ]);
    expect(options[0]).toEqual({
      flag: '--path',
      property: 'path',
      type: 'string',
      required: true,
    });
    expect(options[1]).not.toHaveProperty('default');
    expect(options[2].default).toBe(false);
  });
});

describe('readOptionsTable', () => {
  it('reads the first table under "## Options" only', () => {
    const rows = readOptionsTable(GUIDE);
    expect(rows.map((r) => r.flag)).toEqual([
      '--path',
      '--project',
      '--themes',
      '--toast-outlet',
      '--rules',
      '--dry-run',
    ]);
    expect(rows[2]).toMatchObject({ type: 'boolean', default: '`false`' });
  });

  it('has no type without a Type column and null without the section', () => {
    const rows = readOptionsTable(
      '## Options\n\n| Option | Default |\n| --- | --- |\n| `--a` | `1` |',
    );
    expect(rows).toEqual([{ flag: '--a', default: '`1`', text: '| `--a` | `1` |' }]);
    expect(readOptionsTable('## Usage\n\n| a |\n| - |')).toBeNull();
  });
});

describe('compareOptions', () => {
  it('accepts the table that matches the schema', () => {
    expect(compareOptions(options, readOptionsTable(GUIDE), 'guide')).toEqual([]);
  });

  it('reports a drifting table', () => {
    const drift = GUIDE.replace(
      '| `--themes` | boolean | `false` |',
      '| `--themes` | string | `true` |',
    )
      .replace('| `--path` | string | required |', '| `--path` | string | none |')
      .replace('own flag. |', 'own flag. |\n| `--fonts` | boolean | `true` | Fonts. |')
      .replace(
        '| `--project` | string | the only application |',
        '| `--project` | string | `app` |',
      )
      .replace('subset of `icon,button,chip`', 'subset of `icon,button`')
      .replace(/^\| `--toast-outlet`.*\n/m, '');
    expect(compareOptions(options, readOptionsTable(drift), 'guide')).toEqual([
      'guide: `--path` is required in schema.json, the Default cell says "none"',
      'guide: `--project` has no default in schema.json, the Default cell says "`app`"',
      'guide: `--themes` has type "string", schema.json says "boolean"',
      'guide: `--themes` defaults to `false` in schema.json, the Default cell says "`true`"',
      'guide: `--toast-outlet` (toastOutlet in schema.json) has no row',
      'guide: `--rules` defaults to `icon,button,chip` in schema.json, the Default cell says "all"',
      'guide: row `--fonts` is no option of schema.json',
    ]);
  });

  it('reports "required" on an optional option and a missing table', () => {
    const drift = GUIDE.replace(
      '| `--themes` | boolean | `false` |',
      '| `--themes` | boolean | required, `false` |',
    );
    expect(compareOptions(options, readOptionsTable(drift), 'guide')).toEqual([
      'guide: `--themes` is not required in schema.json, the Default cell says "required, `false`"',
    ]);
    expect(compareOptions(options, null, 'guide')).toEqual(['guide: no "## Options" table']);
  });
});

describe('readOptionsList and compareOptionsList', () => {
  const README =
    'It takes the same options (`--path`, `--project`, `--themes`, `--toast-outlet`, `--rules`) and more.';

  it('reads the flags in the parentheses after the marker', () => {
    expect(readOptionsList(README, 'takes the same options')).toEqual([
      '--path',
      '--project',
      '--themes',
      '--toast-outlet',
      '--rules',
    ]);
    expect(readOptionsList(README, 'takes other options')).toBeNull();
    expect(
      readOptionsList('takes the same options as before', 'takes the same options'),
    ).toBeNull();
  });

  it('reports missing and extra flags', () => {
    const list = readOptionsList(README, 'takes the same options');
    expect(compareOptionsList(options, list, 'readme')).toEqual([]);
    const drift = list.filter((f) => f !== '--themes').concat('--fonts');
    expect(compareOptionsList(options, drift, 'readme')).toEqual([
      'readme: `--themes` is missing from the list of options',
      'readme: `--fonts` in the list of options is no option of schema.json',
    ]);
    expect(compareOptionsList(options, null, 'readme')).toEqual([
      'readme: the list of options is missing',
    ]);
  });
});
