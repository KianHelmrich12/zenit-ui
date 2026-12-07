import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { hasEntry, shippedFiles } from './check-changelog.mjs';
import { moveUnreleased } from './release-prepare.mjs';

const BASE = [
  '# Changelog',
  '',
  '## [Unreleased]',
  '',
  '### Fixed',
  '',
  '- **Toast.** Closes on Escape.',
  '',
  '## [0.2.4] - 2026-11-16',
  '',
  '### Added',
  '',
  '- `headingLevel` on the FAQ.',
  '',
].join('\n');

const dir = mkdtempSync(join(tmpdir(), 'check-changelog-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** `git diff --unified=0` between two versions of CHANGELOG.md, as the gate sees it. */
function diff(before, after) {
  const a = join(dir, 'a.md');
  const b = join(dir, 'b.md');
  writeFileSync(a, before);
  writeFileSync(b, after);
  return spawnSync('git', ['diff', '--no-index', '--unified=0', a, b], { encoding: 'utf8' }).stdout;
}

const empty = BASE.replace('### Fixed\n\n- **Toast.** Closes on Escape.\n\n', '');

describe('hasEntry', () => {
  it('passes the release pull request of release:vorbereiten', () => {
    const after = moveUnreleased(BASE, '0.2.5', '2026-12-07');
    expect(hasEntry(diff(BASE, after), after)).toBe(true);
  });

  it('fails a new version heading without content', () => {
    const after = empty.replace('## [0.2.4]', '## [0.2.5] - 2026-12-07\n\n## [0.2.4]');
    expect(hasEntry(diff(empty, after), after)).toBe(false);
  });

  it('passes a bullet under Unreleased', () => {
    const after = BASE.replace(
      '- **Toast.** Closes on Escape.',
      '- **Toast.** Closes on Escape.\n- **Dialog.** Restores focus.',
    );
    expect(hasEntry(diff(BASE, after), after)).toBe(true);
  });

  it('fails a heading without a bullet', () => {
    const after = BASE.replace('## [Unreleased]\n', '## [Unreleased]\n\n### Changed\n');
    expect(hasEntry(diff(BASE, after), after)).toBe(false);
  });

  it('fails an edit in a released section', () => {
    const after = BASE.replace('`headingLevel` on the FAQ.', '`headingLevel` (2 to 6) on the FAQ.');
    expect(hasEntry(diff(BASE, after), after)).toBe(false);
  });

  it('fails an unchanged CHANGELOG', () => {
    expect(hasEntry('', BASE)).toBe(false);
  });
});

describe('shippedFiles', () => {
  it('ignores specs, testing helpers and fixtures', () => {
    expect(
      shippedFiles([
        'projects/zenit-ui/src/lib/toast/toast.spec.ts',
        'projects/zenit-ui/src/lib/testing/harness.ts',
        'projects/zenit-ui/src/lib/fixtures/data.ts',
        'projects/ui-demo/src/app/app.ts',
        'tools/check-changelog.mjs',
      ]),
    ).toEqual([]);
  });

  it('lists library sources and the package manifest', () => {
    expect(
      shippedFiles(['projects/zenit-ui/package.json', 'projects/zenit-ui/src/lib/toast/toast.ts']),
    ).toEqual(['projects/zenit-ui/package.json', 'projects/zenit-ui/src/lib/toast/toast.ts']);
  });
});
