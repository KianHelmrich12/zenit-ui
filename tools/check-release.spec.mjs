import { describe, expect, it } from 'vitest';
import { SEMVER, compareVersions, distTag, tagMatches } from './check-release.mjs';

describe('tagMatches', () => {
  it('accepts the tag with and without the v', () => {
    expect(tagMatches('v0.2.4', '0.2.4')).toBe(true);
    expect(tagMatches('0.2.4', '0.2.4')).toBe(true);
  });

  it('refuses a tag that names another or no version', () => {
    expect(tagMatches('v0.2.5', '0.2.4')).toBe(false);
    expect(tagMatches('release-0.2.4', '0.2.4')).toBe(false);
    expect(tagMatches('', '0.2.4')).toBe(false);
  });
});

describe('SEMVER', () => {
  it('takes plain and prerelease versions', () => {
    expect(SEMVER.test('0.2.4')).toBe(true);
    expect(SEMVER.test('1.0.0-rc.1')).toBe(true);
  });

  it('refuses incomplete versions and a leading v', () => {
    expect(SEMVER.test('0.2')).toBe(false);
    expect(SEMVER.test('v0.2.4')).toBe(false);
  });
});

describe('distTag', () => {
  it('gives the first release latest', () => {
    expect(distTag('0.1.0', '')).toBe('latest');
    expect(distTag('0.1.0', undefined)).toBe('latest');
  });

  it('moves latest up to a higher version', () => {
    expect(distTag('0.3.0', '0.2.4')).toBe('latest');
    expect(distTag('0.2.5', '0.2.4')).toBe('latest');
    expect(distTag('0.10.0', '0.9.9')).toBe('latest');
  });

  it('never moves latest back to a lower version', () => {
    expect(distTag('0.1.9', '0.2.4')).toBe('wartung');
    expect(distTag('0.2.3', '0.2.4')).toBe('wartung');
  });

  it('sends a prerelease to next, whatever latest is', () => {
    expect(distTag('1.0.0-rc.1', '0.2.4')).toBe('next');
    expect(distTag('0.1.0-rc.0', '0.2.4')).toBe('next');
    expect(distTag('0.1.0-rc.0', '')).toBe('next');
  });

  it('puts a release above a prerelease that holds latest', () => {
    expect(distTag('1.0.0', '1.0.0-rc.2')).toBe('latest');
  });
});

describe('compareVersions', () => {
  it('follows semver precedence', () => {
    const ordered = [
      '1.0.0-alpha',
      '1.0.0-alpha.1',
      '1.0.0-alpha.beta',
      '1.0.0-beta',
      '1.0.0-beta.2',
      '1.0.0-beta.11',
      '1.0.0-rc.1',
      '1.0.0',
      '1.0.1',
      '1.2.0',
      '2.0.0',
    ];
    for (let i = 0; i + 1 < ordered.length; i++) {
      expect(compareVersions(ordered[i], ordered[i + 1])).toBeLessThan(0);
      expect(compareVersions(ordered[i + 1], ordered[i])).toBeGreaterThan(0);
    }
    expect(compareVersions('0.2.4', '0.2.4')).toBe(0);
  });
});
