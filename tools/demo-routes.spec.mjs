import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * The demo routes are written down in several places: `app.routes.ts` (path and
 * `titel()`), `seiten` in `app.ts` (navigation link), `ROUTEN` in
 * `e2e/demo.spec.ts` (screenshots, axe, 360px, style rules) and in
 * `e2e/a11y-baum.spec.ts` (accessibility tree). This spec keeps them in step,
 * so a new page cannot slip past the generic e2e checks and the page title
 * stays the name of the navigation link (CLAUDE.md: "Seitentitel und
 * Navigationslink heißen gleich").
 */

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');
const lies = (pfad) => readFileSync(join(WURZEL, pfad), 'utf8');

/**
 * Routes that stay out of the navigation and out of the generic route lists on
 * purpose (see the comment above them in app.routes.ts): a navigation link
 * would change every full-page screenshot, and both pages break the style
 * rules on purpose. Each has a suite of its own.
 */
const VERSTECKT = {
  'muster/kopfzeile': 'measuring page for the header, e2e/kopfzeile.spec.ts',
  'muster/legacy': 'page with an old stylesheet of its own, e2e/legacy.spec.ts',
};

/**
 * Navigation routes that `e2e/demo.spec.ts` leaves out, with the suite that
 * covers them instead.
 */
const OHNE_DEMO_SPEC = {
  themes: 'e2e/themes.spec.ts checks it in every scheme and accent',
};

/** The text between `start` and the first `ende` after it. */
function block(quelle, start, ende, datei) {
  const anfang = quelle.indexOf(start);
  if (anfang < 0) throw new Error(`${datei}: "${start}" not found`);
  const schluss = quelle.indexOf(ende, anfang + start.length);
  if (schluss < 0) throw new Error(`${datei}: no "${ende}" after "${start}"`);
  return quelle.slice(anfang + start.length, schluss);
}

/** Every route of `app.routes.ts` with path and the argument of `titel()`. */
export function appRouten(quelle) {
  const teile = quelle.split(/(?=\bpath:\s*')/).slice(1);
  return teile.map((teil) => ({
    pfad: teil.match(/^path:\s*'([^']*)'/)[1],
    titel: teil.match(/\btitle:\s*titel\('([^']*)'\)/)?.[1] ?? null,
    weiterleitung: /\bredirectTo:/.test(teil),
  }));
}

/** `seiten` of `app.ts`: path without the leading slash and link name. */
export function navSeiten(quelle) {
  const liste = block(quelle, 'seiten = [', '];', 'app.ts');
  return [...liste.matchAll(/pfad:\s*'\/?([^']*)',\s*name:\s*'([^']*)'/g)].map((m) => ({
    pfad: m[1],
    name: m[2],
  }));
}

/** The string entries of `const ROUTEN = [...]`. */
export function routenListe(quelle, datei) {
  const liste = block(quelle, 'const ROUTEN = [', '] as const', datei).replace(/\/\/.*$/gm, '');
  return [...liste.matchAll(/'([^']*)'/g)].map((m) => m[1]);
}

/** The `{ pfad, nav }` entries of `ROUTEN` in `e2e/a11y-baum.spec.ts`. */
export function baumRouten(quelle) {
  const liste = block(quelle, 'const ROUTEN = [', '] as const', 'a11y-baum.spec.ts').replace(
    /\/\/.*$/gm,
    '',
  );
  return [...liste.matchAll(/pfad:\s*'([^']*)',\s*nav:\s*'([^']*)'/g)].map((m) => ({
    pfad: m[1],
    nav: m[2],
  }));
}

const quelleRouten = lies('projects/ui-demo/src/app/app.routes.ts');
const routen = appRouten(quelleRouten);
const seiten = navSeiten(lies('projects/ui-demo/src/app/app.ts'));
const demoSpec = routenListe(lies('e2e/demo.spec.ts'), 'demo.spec.ts');
const baum = baumRouten(lies('e2e/a11y-baum.spec.ts'));
const weitereSpecs = {
  'e2e/themes.spec.ts': routenListe(lies('e2e/themes.spec.ts'), 'themes.spec.ts'),
  'e2e/konfigurator.spec.ts': routenListe(lies('e2e/konfigurator.spec.ts'), 'konfigurator.spec.ts'),
};

const allePfade = routen.filter((r) => !r.weiterleitung).map((r) => r.pfad);
/** Routes that belong into the navigation, in the order of app.routes.ts. */
const sichtbar = routen.filter((r) => !r.weiterleitung && !(r.pfad in VERSTECKT));

describe('parsing', () => {
  it('reads every route of app.routes.ts, each page with a title', () => {
    const anzahl = [...quelleRouten.matchAll(/\bpath:/g)].length;
    expect(routen).toHaveLength(anzahl);
    expect(routen.filter((r) => r.weiterleitung).map((r) => r.pfad)).toEqual(['']);
    for (const route of routen.filter((r) => !r.weiterleitung)) {
      expect(route.titel, `/${route.pfad} has no title: titel('…')`).toBeTypeOf('string');
    }
    expect(sichtbar.length).toBeGreaterThan(10);
  });

  it('reads the lists of app.ts and the e2e specs', () => {
    expect(seiten.length).toBeGreaterThan(10);
    expect(demoSpec.length).toBeGreaterThan(10);
    expect(baum.length).toBeGreaterThan(10);
  });

  it('names only existing routes as exceptions', () => {
    for (const pfad of [...Object.keys(VERSTECKT), ...Object.keys(OHNE_DEMO_SPEC)]) {
      expect(allePfade, `exception "${pfad}" is not a route`).toContain(pfad);
    }
  });
});

describe('navigation (seiten in app.ts)', () => {
  it('links every visible route, in route order, named like its title', () => {
    expect(seiten.map((s) => ({ pfad: s.pfad, name: s.name }))).toEqual(
      sichtbar.map((r) => ({ pfad: r.pfad, name: r.titel })),
    );
  });
});

describe('e2e/a11y-baum.spec.ts', () => {
  it('lists every visible route, in route order, with nav equal to the link name', () => {
    expect(baum).toEqual(seiten.map((s) => ({ pfad: s.pfad, nav: s.name })));
  });
});

describe('e2e/demo.spec.ts', () => {
  it('lists every visible route except the named exceptions, in route order', () => {
    expect(demoSpec).toEqual(
      sichtbar.map((r) => r.pfad).filter((pfad) => !(pfad in OHNE_DEMO_SPEC)),
    );
  });
});

describe('other route lists', () => {
  for (const [datei, liste] of Object.entries(weitereSpecs)) {
    it(`${datei} names only routes of app.routes.ts`, () => {
      expect(liste.length).toBeGreaterThan(0);
      for (const pfad of liste) {
        expect(allePfade, `${datei}: "${pfad}" is not a route`).toContain(pfad);
      }
    });
  }
});
