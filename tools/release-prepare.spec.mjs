import { describe, expect, it } from 'vitest';
import { nextVersion, parseArgs } from './release-prepare.mjs';

describe('nextVersion', () => {
  it.each([
    ['0.2.4', 'patch', '0.2.5'],
    ['0.2.4', 'minor', '0.3.0'],
    ['0.2.4', 'major', '1.0.0'],
    ['0.2.4', '0.3.0-rc.1', '0.3.0-rc.1'],
  ])('%s %s -> %s', (current, bump, expected) => {
    expect(nextVersion(current, bump)).toBe(expected);
  });

  it.each([
    ['0.3.0-rc.1', 'patch', '0.3.0'],
    ['0.3.0-rc.1', 'minor', '0.3.0'],
    ['0.3.1-rc.1', 'minor', '0.4.0'],
    ['1.0.0-rc.1', 'major', '1.0.0'],
    ['1.1.0-rc.1', 'major', '2.0.0'],
  ])('finishes a pre-release: %s %s -> %s', (current, bump, expected) => {
    expect(nextVersion(current, bump)).toBe(expected);
  });

  it.each([
    ['0.2.4', 'prepatch', 'rc', '0.2.5-rc.0'],
    ['0.2.4', 'preminor', 'rc', '0.3.0-rc.0'],
    ['0.2.4', 'premajor', 'rc', '1.0.0-rc.0'],
    ['0.2.4', 'preminor', undefined, '0.3.0-0'],
    ['0.3.0-rc.1', 'preminor', 'rc', '0.4.0-rc.0'],
  ])('%s %s --preid %s -> %s', (current, bump, preid, expected) => {
    expect(nextVersion(current, bump, preid)).toBe(expected);
  });

  it.each([
    ['0.3.0-rc.1', undefined, '0.3.0-rc.2'],
    ['0.3.0-rc.1', 'rc', '0.3.0-rc.2'],
    ['0.3.0-rc.9', 'rc', '0.3.0-rc.10'],
    ['0.3.0-beta.3', 'rc', '0.3.0-rc.0'],
    ['0.3.0-rc', undefined, '0.3.0-rc.0'],
    ['0.3.0-0', undefined, '0.3.0-1'],
    ['0.3.0-rc.1.a', undefined, '0.3.0-rc.2.a'],
    ['0.2.4', 'rc', '0.2.5-rc.0'],
    ['0.2.4', undefined, '0.2.5-0'],
  ])('prerelease: %s --preid %s -> %s', (current, preid, expected) => {
    expect(nextVersion(current, 'prerelease', preid)).toBe(expected);
  });

  it('rejects --preid on a bump that is no pre-release', () => {
    expect(() => nextVersion('0.2.4', 'minor', 'rc')).toThrow(/--preid only goes with/);
  });

  it.each(['', '1', 'r c', 'rc.1'])('rejects the preid "%s"', (preid) => {
    expect(() => nextVersion('0.2.4', 'preminor', preid)).toThrow(/--preid/);
  });

  it('rejects an unknown bump and a current version that is not semver', () => {
    expect(() => nextVersion('0.2.4', 'nightly')).toThrow(/neither patch/);
    expect(() => nextVersion('0.2', 'patch')).toThrow(/not semver/);
  });
});

describe('parseArgs', () => {
  it('reads the bump and both spellings of --preid', () => {
    expect(parseArgs(['minor'])).toEqual({ bump: 'minor', preid: undefined });
    expect(parseArgs(['preminor', '--preid', 'rc'])).toEqual({ bump: 'preminor', preid: 'rc' });
    expect(parseArgs(['--preid=rc', 'prerelease'])).toEqual({ bump: 'prerelease', preid: 'rc' });
    expect(parseArgs([])).toEqual({ bump: undefined, preid: undefined });
  });

  it('rejects a missing value, unknown options and a second bump', () => {
    expect(() => parseArgs(['preminor', '--preid'])).toThrow(/needs a value/);
    expect(() => parseArgs(['patch', '--dry-run'])).toThrow(/unknown option/);
    expect(() => parseArgs(['patch', 'minor'])).toThrow(/unexpected argument/);
  });
});
