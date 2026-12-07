import { describe, expect, it } from 'vitest';
import { SEMVER, tagMatches } from './check-release.mjs';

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
