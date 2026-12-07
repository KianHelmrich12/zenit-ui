import { describe, expect, it } from 'vitest';
import { coverageSummary } from './coverage-summary.mjs';

const XML = `<?xml version="1.0" ?>
<coverage lines-valid="100" line-rate="0.9765" branch-rate="0.957" version="0.1">
  <packages>
    <package name="button" line-rate="1" branch-rate="0.98">
    </package>
    <package name="toast" line-rate="0.95" branch-rate="0.875">
    </package>
  </packages>
</coverage>`;

describe('coverageSummary', () => {
  it('writes the total first, then the folders with the weakest branches first', () => {
    expect(coverageSummary(XML).split('\n')).toEqual([
      '### Coverage',
      '',
      '| Folder | Lines | Branches |',
      '| --- | ---: | ---: |',
      '| **zenit-ui** | **97,7 %** | **95,7 %** |',
      '| toast | 95,0 % | 87,5 % |',
      '| button | 100,0 % | 98,0 % |',
    ]);
  });

  it('writes n/a for a missing rate', () => {
    const lines = coverageSummary('<coverage version="1">\n<package name="x">\n').split('\n');
    expect(lines[4]).toBe('| **zenit-ui** | **n/a** | **n/a** |');
    expect(lines[5]).toBe('| x | n/a | n/a |');
  });
});
