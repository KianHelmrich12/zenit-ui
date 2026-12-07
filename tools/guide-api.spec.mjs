import { describe, expect, it } from 'vitest';
import { istMitgliedsTabelle, leseGuideApi, mitgliedsName } from './guide-api.mjs';

const GUIDE = [
  '# Panel',
  '',
  '## Import',
  '',
  '| Input | Type |',
  '| ----- | ---- |',
  '| `nichtApi` | `string` |',
  '',
  '## API',
  '',
  '### `z-panel`',
  '',
  '| Input   | Type             | Default |',
  '| ------- | ---------------- | ------- |',
  "| `title` | `'a' \\| 'b'`     | `''`    |",
  '| `busy`  | `boolean`        | `false` |',
  '',
  '| Output        | Payload  |',
  '| ------------- | -------- |',
  '| `valueChange` | `string` |',
  '',
  '### How many at a time',
  '',
  '| Field        | Type     |',
  '| ------------ | -------- |',
  '| `maxVisible` | `number` |',
  '',
  '### `[zPanelActions]`',
  '',
  'Marker directive.',
  '',
  '## Examples',
  '',
  '## API',
  '',
  'Selectors: `z-tab-group`, `button[zMenuItem], a[zMenuItem]`',
  '',
  '| Input of `z-tab-group` | Type |',
  '| ---------------------- | ---- |',
  '| `[(value)]`            | `string` |',
].join('\n');

describe('leseGuideApi', () => {
  const bloecke = leseGuideApi(GUIDE);

  it('reads every API section and only those', () => {
    expect(bloecke.map((b) => b.selektoren)).toEqual([
      ['z-panel'],
      ['[zPanelActions]'],
      ['z-tab-group', 'button[zMenuItem]', 'a[zMenuItem]'],
    ]);
    expect(JSON.stringify(bloecke)).not.toContain('nichtApi');
  });

  it('keeps the first-column names per table and ignores escaped pipes', () => {
    expect(bloecke[0].tabellen).toEqual([
      { kopf: 'Input', namen: ['title', 'busy'] },
      { kopf: 'Output', namen: ['valueChange'] },
      { kopf: 'Field', namen: ['maxVisible'] },
    ]);
  });

  it('gives a block without tables an empty list', () => {
    expect(bloecke[1].tabellen).toEqual([]);
  });

  it('returns nothing for a guide without an API section', () => {
    expect(leseGuideApi('# Overview\n\n## Usage\n')).toEqual([]);
  });
});

describe('mitgliedsName and istMitgliedsTabelle', () => {
  it('strips binding syntax and types', () => {
    expect(mitgliedsName('[(value)]')).toBe('value');
    expect(mitgliedsName('(retry)')).toBe('retry');
    expect(mitgliedsName('lines: ZConsoleLine[]')).toBe('lines');
    expect(mitgliedsName('open(component, config?)')).toBeNull();
    expect(mitgliedsName('default')).toBe('default');
  });

  it('knows the input, output and model tables', () => {
    expect(istMitgliedsTabelle('Input of `z-wizard-step`')).toBe(true);
    expect(istMitgliedsTabelle('Output')).toBe(true);
    expect(istMitgliedsTabelle('Slot')).toBe(false);
    expect(istMitgliedsTabelle('Field')).toBe(false);
  });
});
