import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { argumente, demoRouten, themeListen } from './design-shot.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const gueltig = {
  routen: demoRouten(readFileSync(join(ROOT, 'projects/ui-demo/src/app/app.routes.ts'), 'utf8')),
  ...themeListen(
    readFileSync(join(ROOT, 'projects/zenit-ui/src/lib/theme/init-script.ts'), 'utf8'),
  ),
};

describe('valid values', () => {
  it('reads the demo routes without the empty redirect', () => {
    expect(gueltig.routen).toContain('formulare');
    expect(gueltig.routen).toContain('muster/dashboard');
    expect(gueltig.routen).not.toContain('');
  });

  it('reads schemes and accents from the theme defaults', () => {
    expect(gueltig.schemata).toEqual(['dark', 'light', 'contrast']);
    expect(gueltig.akzente).toContain('rot');
    expect(gueltig.akzente).toContain('blau');
  });
});

describe('argumente', () => {
  it('accepts known values and strips slashes around a route', () => {
    const o = argumente(
      ['/muster/dashboard/', 'formulare', '--scheme', 'light', '--accent', 'blau'],
      gueltig,
    );
    expect(o.routen).toEqual(['muster/dashboard', 'formulare']);
    expect(o.schema).toBe('light');
    expect(o.akzent).toBe('blau');
  });

  it('rejects an unknown route and lists the valid ones', () => {
    expect(() => argumente(['formular'], gueltig)).toThrow(
      /unknown demo route formular, valid routes: grundlage, formulare/,
    );
  });

  it('rejects an unknown scheme and lists the valid ones', () => {
    expect(() => argumente(['grundlage', '--scheme', 'sepia'], gueltig)).toThrow(
      'unknown --scheme sepia, valid schemes: dark, light, contrast',
    );
  });

  it('rejects an unknown accent and lists the valid ones', () => {
    expect(() => argumente(['grundlage', '--accent', 'blue'], gueltig)).toThrow(
      /unknown --accent blue, valid accents: rot, blau/,
    );
  });

  it('renders 1440, 640 and 360px by default and counts overflow', () => {
    const o = argumente(['grundlage'], gueltig);
    expect(o.breiten).toEqual([1440, 640, 360]);
    expect(o.ueberlaufErlaubt).toBe(false);
    expect(argumente(['grundlage', '--allow-overflow'], gueltig).ueberlaufErlaubt).toBe(true);
  });

  it('reads the values of --widths, --url, --focus and --hover', () => {
    const o = argumente(
      [
        'grundlage',
        '--widths',
        '900,375',
        '--url',
        'http://localhost:4200/',
        '--focus',
        '.z-btn',
        '--hover',
        '.z-btn-secondary',
      ],
      gueltig,
    );
    expect(o.breiten).toEqual([900, 375]);
    expect(o.url).toBe('http://localhost:4200');
    expect(o.focus).toEqual(['.z-btn']);
    expect(o.hover).toEqual(['.z-btn-secondary']);
  });

  it.each(['--widths', '--scheme', '--accent', '--url', '--focus', '--hover'])(
    'rejects %s without a value',
    (option) => {
      expect(() => argumente(['grundlage', option], gueltig)).toThrow(`${option} needs a value`);
      expect(() => argumente(['grundlage', option, '--no-axe'], gueltig)).toThrow(
        `${option} needs a value`,
      );
    },
  );
});
