import { describe, expect, it } from 'vitest';
import { fehlendImIndex, links, lokalesZiel, ohneCode } from './check-docs-links.mjs';

describe('links', () => {
  it('finds inline links, images and reference definitions with their line', () => {
    const text = [
      'See [the guide](docs/theming.md) first.',
      '![Panel](assets/panel.png "Panel")',
      '',
      '[api]: ./docs/api/index.html',
    ].join('\n');
    expect(links(text)).toEqual([
      { ziel: 'docs/theming.md', zeile: 1 },
      { ziel: 'assets/panel.png', zeile: 2 },
      { ziel: './docs/api/index.html', zeile: 4 },
    ]);
  });

  it('skips links in code fences and inline code but keeps line numbers', () => {
    const text = [
      '```md',
      '[fake](missing.md)',
      '```',
      'Write `[x](nope.md)` like this, see [real](real.md).',
    ].join('\n');
    expect(ohneCode(text).split('\n')).toHaveLength(4);
    expect(links(text)).toEqual([{ ziel: 'real.md', zeile: 4 }]);
  });

  it('accepts angle-bracket targets', () => {
    expect(links('[a](<docs/my file.md>)')).toEqual([{ ziel: 'docs/my file.md', zeile: 1 }]);
  });
});

describe('lokalesZiel', () => {
  it('resolves relative to the file and strips the anchor', () => {
    expect(lokalesZiel('docs/components/README.md', 'button.md#states')).toBe(
      'docs/components/button.md',
    );
    expect(lokalesZiel('docs/forms.md', '../CLAUDE.md')).toBe('CLAUDE.md');
    expect(lokalesZiel('docs/forms.md', '/spec/README.md')).toBe('spec/README.md');
    expect(lokalesZiel('README.md', 'docs/my%20file.md')).toBe('docs/my file.md');
  });

  it('ignores external links and pure anchors', () => {
    expect(lokalesZiel('README.md', 'https://example.org/x.md')).toBeNull();
    expect(lokalesZiel('README.md', 'mailto:security@example.org')).toBeNull();
    expect(lokalesZiel('README.md', '#install')).toBeNull();
  });

  it('keeps paths that leave the repository visible', () => {
    expect(lokalesZiel('README.md', '../outside.md')).toBe('../outside.md');
  });
});

describe('fehlendImIndex', () => {
  const guides = [
    'docs/components/README.md',
    'docs/components/button.md',
    'docs/components/panel.md',
  ];

  it('reports guides the index does not link', () => {
    expect(fehlendImIndex(guides, '| Button | [button.md](button.md) |')).toEqual([
      'docs/components/panel.md',
    ]);
  });

  it('accepts links with ./ and an anchor', () => {
    const index = '[button.md](./button.md) and [Panel](panel.md#states)';
    expect(fehlendImIndex(guides, index)).toEqual([]);
  });

  it('does not count a guide that is only named in code', () => {
    expect(fehlendImIndex(guides, '`[panel.md](panel.md)` [b](button.md)')).toEqual([
      'docs/components/panel.md',
    ]);
  });
});
