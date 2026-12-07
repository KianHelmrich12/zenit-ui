import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { DIST_MANIFEST, anwendungenPruefen, distFehlt, ursache } from './check-ssr.mjs';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');
const ANGULAR_JSON = JSON.parse(readFileSync(join(WURZEL, 'angular.json'), 'utf8'));

describe('anwendungenPruefen', () => {
  it('takes every project with an ssr build configuration when no name is given', () => {
    expect(anwendungenPruefen([], ANGULAR_JSON)).toEqual({
      anwendungen: ['beispiel-app', 'ui-demo'],
    });
  });

  it('accepts a named application with an ssr configuration', () => {
    expect(anwendungenPruefen(['beispiel-app'], ANGULAR_JSON)).toEqual({
      anwendungen: ['beispiel-app'],
    });
  });

  it('rejects a typo and lists the valid names', () => {
    const { anwendungen, fehler } = anwendungenPruefen(['beispiel'], ANGULAR_JSON);
    expect(anwendungen).toEqual([]);
    expect(fehler).toContain('"beispiel"');
    expect(fehler).toContain('Valid: beispiel-app, ui-demo.');
  });

  it('rejects the library, which has no ssr configuration', () => {
    expect(anwendungenPruefen(['zenit-ui'], ANGULAR_JSON).fehler).toContain('"zenit-ui"');
  });
});

describe('distFehlt', () => {
  it('names beispiel-app and build:lib when the package manifest is missing', () => {
    const text = distFehlt(['beispiel-app', 'ui-demo'], () => false);
    expect(text).toContain('beispiel-app');
    expect(text).not.toContain('ui-demo');
    expect(text).toContain(DIST_MANIFEST);
    expect(text).toContain('npm run build:lib');
  });

  it('is quiet when the manifest exists', () => {
    expect(distFehlt(['beispiel-app'], (pfad) => pfad === DIST_MANIFEST)).toBeUndefined();
  });

  it('is quiet for ui-demo, which compiles against the sources', () => {
    expect(distFehlt(['ui-demo'], () => false)).toBeUndefined();
  });
});

describe('ursache', () => {
  const BROWSER_GLOBAL = /browser global/;

  it('blames a browser global for a failed prerender', () => {
    const ausgabe = [
      'Prerendered 3 static routes.',
      "X [ERROR] An error occurred while prerendering route '/server'.",
      'ReferenceError: MutationObserver is not defined',
    ].join('\n');
    expect(ursache(ausgabe, 1)).toMatchObject({ art: 'prerender', text: BROWSER_GLOBAL });
  });

  it('blames a browser global for an error the error handler swallowed', () => {
    const ausgabe = [
      "ERROR TypeError: Cannot read properties of undefined (reading 'x')",
      'Prerendered 12 static routes.',
      'Application bundle generation complete. [8.1 seconds]',
    ].join('\n');
    expect(ursache(ausgabe, 0)).toMatchObject({ art: 'prerender', text: BROWSER_GLOBAL });
  });

  it('reports a compile error without the missing package as a build failure', () => {
    const ausgabe = [
      "X [ERROR] TS2307: Cannot find module 'zenit-ui' or its corresponding type declarations.",
      'Application bundle generation failed. [3.2 seconds]',
    ].join('\n');
    const grund = ursache(ausgabe, 1);
    expect(grund.art).toBe('build');
    expect(grund.text).toContain('the build failed before prerendering');
    expect(grund.text).not.toMatch(BROWSER_GLOBAL);
  });

  it('reports an unknown project as a build failure', () => {
    const grund = ursache('Error: Project "beispiel" does not exist.', 1);
    expect(grund.art).toBe('build');
    expect(grund.text).toContain('exit 1');
  });
});
