import { describe, expect, it } from 'vitest';
import { dokuDateien, leseBibliothek, leseExporte, pruefeText } from './check-docs-examples.mjs';

const bibliothek = leseBibliothek();
const exporte = leseExporte();
const pruefe = (text) => pruefeText('beispiel.md', text, bibliothek, exporte);

describe('dokuDateien', () => {
  it('lists the component guides, the other guides and the package README', () => {
    const dateien = dokuDateien();
    expect(dateien).toContain('docs/components/button.md');
    expect(dateien).toContain('docs/forms.md');
    expect(dateien).toContain('docs/migration-from-material.md');
    expect(dateien).toContain('projects/zenit-ui/README.md');
  });
});

describe('pruefeText', () => {
  it('accepts the Signal Forms directive [formField] on a library field', () => {
    const r = pruefe(['```html', '<input zInput [formField]="form.name" />', '```'].join('\n'));
    expect(r.probleme).toEqual([]);
    expect(r.attribute).toBe(1);
  });

  it('reports an element that is no selector of the library', () => {
    const r = pruefe(['```html', '<z-gibt-es-nicht></z-gibt-es-nicht>', '```'].join('\n'));
    expect(r.probleme).toEqual([
      {
        datei: 'beispiel.md',
        art: 'selector',
        text: '<z-gibt-es-nicht> is no selector of the library',
      },
    ]);
  });

  it('reports an import that the public API does not export', () => {
    const r = pruefe(['```ts', "import { ZGibtEsNicht } from 'zenit-ui';", '```'].join('\n'));
    expect(r.importe).toBe(1);
    expect(r.probleme.map((p) => p.art)).toEqual(['import']);
  });
});
