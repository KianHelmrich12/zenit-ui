import { describe, expect, it } from 'vitest';
import { releaseNotes } from './release-notes.mjs';

const CHANGELOG = [
  '# Changelog',
  '',
  '## [Unreleased]',
  '',
  '## [0.2.4] - 2026-11-16',
  '',
  '### Added',
  '',
  '- `headingLevel` on the FAQ.',
  '',
  '## [0.2.3] - 2026-10-16',
  '',
  '### Fixed',
  '',
  '- Covers load lazily.',
  '',
].join('\n');

describe('releaseNotes', () => {
  it('returns the body of a section up to the next heading, trimmed', () => {
    expect(releaseNotes('0.2.4', CHANGELOG)).toBe('### Added\n\n- `headingLevel` on the FAQ.');
  });

  it('reads the last section up to the end of the file', () => {
    expect(releaseNotes('0.2.3', CHANGELOG)).toBe('### Fixed\n\n- Covers load lazily.');
  });

  it('returns null for a version without a section', () => {
    expect(releaseNotes('0.9.0', CHANGELOG)).toBeNull();
  });

  it('returns null for a section without content', () => {
    expect(releaseNotes('Unreleased', CHANGELOG)).toBeNull();
  });

  it('reads a file with Windows line endings', () => {
    expect(releaseNotes('0.2.3', CHANGELOG.replace(/\n/g, '\r\n'))).toBe(
      '### Fixed\n\n- Covers load lazily.',
    );
  });

  it('does not take a section whose version only starts the same', () => {
    expect(releaseNotes('0.2', CHANGELOG)).toBeNull();
  });
});
