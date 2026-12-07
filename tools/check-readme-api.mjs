#!/usr/bin/env node
/**
 * Checks the "Component API" table of projects/zenit-ui/README.md against the
 * library source. The README ships to npm, and CONTRIBUTING.md declares that
 * table binding, so it must not fall behind the code.
 *
 * (a) Every selector of a component or directive that the public API exports
 *     has to appear as a backticked token in the selector cell of a row.
 * (b) Every input, model and output of such a class has to appear as a
 *     backticked name (`name`, `name: type`, `[(name)]`, `(name)`) in a row
 *     whose selector cell names one of its selectors.
 * (c) Every backticked token in a row that looks like a member has to be a
 *     member of a class whose selector is in the selector cell of that row, or be listed for that
 *     row in EXTRAS (config keys and methods of services). Every backticked
 *     token that looks like a selector has to be a selector of the library.
 *
 * The same for the "## API" sections of the guides in docs/components/,
 * read by tools/guide-api.mjs:
 *
 * (d) Every selector of a public class has to be named in a `### ` heading or
 *     a `Selector:` line of some API section.
 * (e) Every input, model and output of the class has to be a backticked name
 *     in the first column of a table in a block that names one of its
 *     selectors.
 * (f) Every name in the first column of an Input, Output or Model table has to
 *     be a member of a class of its block (`xChange` of a model `x` counts).
 *     Field, Option, Method and Slot tables are free.
 *
 * And for docs/labels.md, read by tools/labels-doc.mjs:
 *
 * (g) Every key of the `ZLabels` interface in
 *     projects/zenit-ui/src/lib/labels/labels.ts has to have exactly one row,
 *     a backticked key in the first column, in the "## Keys" table of
 *     docs/labels.md, every row there has to name a key of `ZLabels`, and
 *     `Z_LABELS_DE` and `Z_LABELS_EN` have to hold exactly those keys.
 *
 * Classes the public API does not export (ZConfirmDialog, ZTooltipPanel) need
 * no row, and a `selector:` inside a doc comment (the `app-theme-switch`
 * example of ZTheme) is no selector.
 *
 * And the schematics, read by tools/schematic-options.mjs:
 *
 * (g) The "## Options" table of every schematic guide (SCHEMATIC_GUIDES) has a
 *     row per property of the schematic's schema.json and no other row but
 *     the CLI's own flags; type, default and "required" match the schema.
 * (h) The list of ng-add options in the package README names exactly the
 *     options of its schema.json.
 *
 * The selector and member regexes are the ones of check-docs-examples.mjs.
 * Plain Node, no dependencies. Exits non-zero on a mismatch.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  istMitgliedsTabelle,
  leseGuideApi,
  mitgliedsName,
  siehtAusWieSelektor,
} from './guide-api.mjs';
import {
  compareOptions,
  compareOptionsList,
  readOptionsList,
  readOptionsTable,
  schemaOptions,
} from './schematic-options.mjs';
import { pruefeLabelsDoku, zLabelsSchluessel } from './labels-doc.mjs';

const WURZEL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LIB = join(WURZEL, 'projects/zenit-ui/src/lib');
const PUBLIC_API = join(WURZEL, 'projects/zenit-ui/src/public-api.ts');
const README = join(WURZEL, 'projects/zenit-ui/README.md');
const GUIDES = join(WURZEL, 'docs/components');
const SCHEMATICS = join(WURZEL, 'projects/zenit-ui/schematics');

/** Guide with the "## Options" table of each schematic in collection.json. */
const SCHEMATIC_GUIDES = {
  'ng-add': 'docs/ng-add.md',
  'migrate-material': 'docs/migrate-material.md',
};
/** Prose lists of options in the package README: schematic and the words before the list. */
const README_OPTION_LISTS = [{ schematic: 'ng-add', marker: 'takes the same options' }];
const LABELS = join(WURZEL, 'projects/zenit-ui/src/lib/labels/labels.ts');
const LABELS_DOKU = join(WURZEL, 'docs/labels.md');

/**
 * Backticked names per row (first cell) that are no input of a component in
 * that row: methods and config keys of a service, or a native attribute the
 * caller writes. Each one still has to occur in the library source.
 */
const EXTRAS = {
  'SkipLink (addition)': ['href'],
  Dialog: ['requireLabel', 'cancelLabel'],
  Toast: [
    'show',
    'success',
    'error',
    'dismiss',
    'status',
    'icon',
    'actionLabel',
    'action',
    'duration',
    'live',
  ],
  Theme: ['schemes', 'accents', 'defaultScheme', 'defaultAccent', 'storageKey', 'target'],
};

const probleme = [];

/* ---------------------------------------------------------------- sources */

function tsDateien(ordner) {
  const raus = [];
  for (const eintrag of readdirSync(ordner)) {
    const pfad = join(ordner, eintrag);
    if (statSync(pfad).isDirectory()) {
      raus.push(...tsDateien(pfad));
    } else if (eintrag.endsWith('.ts') && !eintrag.endsWith('.spec.ts')) {
      raus.push(pfad);
    }
  }
  return raus;
}

/** Body of `export class <name>`, up to the next top-level export. */
function klassenRumpf(quelle, ab) {
  const ende = quelle.slice(ab).search(/\nexport (class|function|const|interface|type|abstract) /);
  return ende === -1 ? quelle.slice(ab) : quelle.slice(ab, ab + ende);
}

/** True when the offset lies on a comment line (`*` or `//`), e.g. an @example. */
function inKommentar(quelle, offset) {
  const zeile = quelle.slice(quelle.lastIndexOf('\n', offset) + 1, offset);
  return /^\s*(\*|\/\/)/.test(zeile);
}

/** `{ selektoren: Map<klasse, string[]>, mitglieder: Map<klasse, Set> }`. */
function leseBibliothek() {
  const selektoren = new Map();
  const mitglieder = new Map();
  for (const datei of tsDateien(LIB)) {
    const quelle = readFileSync(datei, 'utf8');
    const selektor = /selector:\s*'([^']+)'/g;
    let treffer;
    while ((treffer = selektor.exec(quelle)) !== null) {
      if (inKommentar(quelle, treffer.index)) {
        continue;
      }
      const nachKlasse = /\nexport class (\w+)/g;
      nachKlasse.lastIndex = treffer.index;
      const klasseTreffer = nachKlasse.exec(quelle);
      if (!klasseTreffer) {
        continue;
      }
      const klasse = klasseTreffer[1];
      const rumpf = klassenRumpf(quelle, klasseTreffer.index + klasseTreffer[0].length);
      const namen = mitglieder.get(klasse) ?? new Set();
      for (const m of rumpf.matchAll(/(\w+)\s*=\s*(input|model|output)(?:\.required)?[(<]/g)) {
        namen.add(m[1]);
      }
      for (const m of rumpf.matchAll(/alias:\s*'([^']+)'/g)) {
        namen.add(m[1]);
      }
      const kopf = quelle.slice(treffer.index, klasseTreffer.index);
      for (const m of kopf.matchAll(/(?:inputs|outputs):\s*\[([^\]]*)\]/g)) {
        for (const eintrag of m[1].matchAll(/'([^']+)'/g)) {
          namen.add(eintrag[1].split(':').pop().trim());
        }
      }
      mitglieder.set(klasse, namen);
      const teile = treffer[1].split(',').map((t) => t.trim());
      selektoren.set(klasse, [...(selektoren.get(klasse) ?? []), ...teile]);
    }
  }
  return { selektoren, mitglieder };
}

/** Every identifier the public API exports, by following the barrels. */
function leseExporte() {
  const raus = new Set();
  const gesehen = new Set();
  const aufloesen = (basis, spez) => {
    const roh = resolve(dirname(basis), spez);
    for (const kandidat of [`${roh}.ts`, join(roh, 'index.ts')]) {
      try {
        if (statSync(kandidat).isFile()) {
          return kandidat;
        }
      } catch {
        /* next candidate */
      }
    }
    return null;
  };
  const gehe = (datei) => {
    if (gesehen.has(datei)) {
      return;
    }
    gesehen.add(datei);
    const quelle = readFileSync(datei, 'utf8');
    for (const m of quelle.matchAll(/export\s+\*\s+from\s+'([^']+)'/g)) {
      const ziel = aufloesen(datei, m[1]);
      if (ziel) {
        gehe(ziel);
      }
    }
    for (const m of quelle.matchAll(/export\s+(?:type\s+)?\{([^}]*)\}\s*from\s+'([^']+)'/g)) {
      for (const name of m[1].split(',')) {
        const sauber = name.replace(/^\s*type\s+/, '').trim();
        if (sauber) {
          raus.add(
            sauber
              .split(/\s+as\s+/)
              .pop()
              .trim(),
          );
        }
      }
    }
    for (const m of quelle.matchAll(
      /export\s+(?:declare\s+)?(?:abstract\s+)?(?:class|interface|type|const|function|enum)\s+(\w+)/g,
    )) {
      raus.add(m[1]);
    }
  };
  gehe(PUBLIC_API);
  return raus;
}

/* ------------------------------------------------------------------ README */

/**
 * Rows of the table below "## Component API" as `{ name, selektoren, tokens }`:
 * the backticked tokens of the selector cell, and of selector and API cell.
 */
function leseTabelle() {
  const text = readFileSync(README, 'utf8');
  const start = text.indexOf('\n## Component API');
  if (start === -1) {
    probleme.push('README has no section "## Component API"');
    return [];
  }
  const rest = text.slice(start + 1);
  const ende = rest.indexOf('\n## ');
  const abschnitt = ende === -1 ? rest : rest.slice(0, ende);
  const raus = [];
  for (const zeile of abschnitt.split('\n')) {
    if (!zeile.startsWith('| ') || /^\| (Component|---)/.test(zeile)) {
      continue;
    }
    // `\|` inside a cell is an escaped pipe, not a cell border.
    const zellen = zeile
      .replace(/\\\|/g, '\u0000')
      .split('|')
      .map((z) => z.replace(/\u0000/g, '|').trim());
    const backticks = (zelle) => [...zelle.matchAll(/`([^`]+)`/g)].map((m) => m[1].trim());
    raus.push({
      name: zellen[1],
      selektoren: backticks(zellen[2] ?? ''),
      tokens: backticks(zellen.slice(2).join(' ')),
    });
  }
  return raus;
}

/* ------------------------------------------------------------------- check */

const { selektoren, mitglieder } = leseBibliothek();
const exporte = leseExporte();
const zeilen = leseTabelle();
const alleSelektoren = new Set([...selektoren.values()].flat());
const quelltext = tsDateien(LIB)
  .map((d) => readFileSync(d, 'utf8'))
  .join('\n');

const oeffentlich = [...selektoren.keys()].filter((k) => exporte.has(k));

let geprueft = 0;
for (const klasse of oeffentlich.sort()) {
  const eigene = selektoren.get(klasse);
  const treffer = zeilen.filter((z) => eigene.some((s) => z.selektoren.includes(s)));
  // A slot or marker directive without members may be named anywhere in its
  // row ("slot `[zPanelActions]`"); a class with an API needs the selector cell.
  const ohneApi = mitglieder.get(klasse).size === 0;
  for (const s of eigene) {
    geprueft++;
    const zelle = (z) => (ohneApi ? z.tokens : z.selektoren);
    if (!zeilen.some((z) => zelle(z).includes(s))) {
      probleme.push(
        `${klasse}: selector \`${s}\` is in ${ohneApi ? 'no row' : 'the selector cell of no row'}`,
      );
    }
  }
  if (treffer.length === 0) {
    continue;
  }
  const genannt = new Set(treffer.flatMap((z) => z.tokens.map(mitgliedsName).filter(Boolean)));
  for (const name of mitglieder.get(klasse)) {
    geprueft++;
    if (!genannt.has(name)) {
      probleme.push(`${klasse}: \`${name}\` is missing in the row "${treffer[0].name}"`);
    }
  }
}

for (const zeile of zeilen) {
  const klassen = oeffentlich.filter((k) =>
    selektoren.get(k).some((s) => zeile.selektoren.includes(s)),
  );
  const erlaubt = new Set(klassen.flatMap((k) => [...mitglieder.get(k)]));
  const extras = EXTRAS[zeile.name] ?? [];
  for (const token of zeile.tokens) {
    if (siehtAusWieSelektor(token)) {
      geprueft++;
      if (!alleSelektoren.has(token)) {
        probleme.push(`row "${zeile.name}": \`${token}\` is no selector of the library`);
      }
      continue;
    }
    const name = mitgliedsName(token);
    if (!name || erlaubt.has(name) || extras.includes(name)) {
      continue;
    }
    // A model() is two-way bindable, so `[(x)]` and `xChange` are both fine.
    if (name.endsWith('Change') && erlaubt.has(name.slice(0, -'Change'.length))) {
      continue;
    }
    geprueft++;
    probleme.push(
      `row "${zeile.name}": \`${token}\` is no input, model or output of ${klassen.join(', ') || 'a selector in this row'}`,
    );
  }
  for (const name of extras) {
    if (!zeile.tokens.some((t) => mitgliedsName(t) === name)) {
      probleme.push(`EXTRAS of "${zeile.name}": \`${name}\` no longer appears in the row`);
    } else if (!new RegExp(`\\b${name}\\b`).test(quelltext)) {
      probleme.push(`EXTRAS of "${zeile.name}": \`${name}\` occurs nowhere in the library`);
    }
  }
}
for (const name of Object.keys(EXTRAS)) {
  if (!zeilen.some((z) => z.name === name)) {
    probleme.push(`EXTRAS: there is no row "${name}"`);
  }
}

/* ------------------------------------------------------------------ guides */

const bloecke = readdirSync(GUIDES)
  .filter((f) => f.endsWith('.md') && f !== 'README.md')
  .sort()
  .flatMap((datei) =>
    leseGuideApi(readFileSync(join(GUIDES, datei), 'utf8')).map((b) => ({ ...b, datei })),
  );
const ort = (b) => `docs/components/${b.datei}, "${b.titel}"`;

let geprueftGuides = 0;
for (const klasse of oeffentlich) {
  const eigene = selektoren.get(klasse);
  const treffer = bloecke.filter((b) => eigene.some((s) => b.selektoren.includes(s)));
  geprueftGuides++;
  if (treffer.length === 0) {
    probleme.push(
      `${klasse}: \`${eigene.join('`, `')}\` has no "### " heading or "Selector:" line in the "## API" of any guide`,
    );
    continue;
  }
  const genannt = new Set(
    treffer.flatMap((b) => b.tabellen.flatMap((t) => t.namen.map(mitgliedsName).filter(Boolean))),
  );
  for (const name of mitglieder.get(klasse)) {
    geprueftGuides++;
    if (!genannt.has(name)) {
      probleme.push(`${klasse}: \`${name}\` is in no API table of ${ort(treffer[0])}`);
    }
  }
}

for (const block of bloecke) {
  const klassen = oeffentlich.filter((k) =>
    selektoren.get(k).some((s) => block.selektoren.includes(s)),
  );
  const erlaubt = new Set(klassen.flatMap((k) => [...mitglieder.get(k)]));
  for (const tabelle of block.tabellen.filter((t) => istMitgliedsTabelle(t.kopf))) {
    for (const token of tabelle.namen) {
      const name = mitgliedsName(token);
      geprueftGuides++;
      if (
        name &&
        (erlaubt.has(name) ||
          (name.endsWith('Change') && erlaubt.has(name.slice(0, -'Change'.length))))
      ) {
        continue;
      }
      probleme.push(
        `${ort(block)}: \`${token}\` in the ${tabelle.kopf} table is no input, model or output of ${klassen.join(', ') || 'a selector of this block'}`,
      );
    }
  }
}

/* -------------------------------------------------------------- schematics */

const sammlung = JSON.parse(readFileSync(join(SCHEMATICS, 'collection.json'), 'utf8'));
const schemaOptionen = new Map();
for (const [name, eintrag] of Object.entries(sammlung.schematics)) {
  const schema = JSON.parse(readFileSync(join(SCHEMATICS, eintrag.schema), 'utf8'));
  schemaOptionen.set(name, schemaOptions(schema));
  const guide = SCHEMATIC_GUIDES[name];
  if (!guide) {
    probleme.push(
      `schematic "${name}": no guide in SCHEMATIC_GUIDES of tools/check-readme-api.mjs`,
    );
    continue;
  }
  const zeilenOptionen = readOptionsTable(readFileSync(join(WURZEL, guide), 'utf8'));
  probleme.push(...compareOptions(schemaOptionen.get(name), zeilenOptionen, guide));
}
for (const name of Object.keys(SCHEMATIC_GUIDES)) {
  if (!schemaOptionen.has(name)) {
    probleme.push(`SCHEMATIC_GUIDES: there is no schematic "${name}" in collection.json`);
  }
}
const readmeText = readFileSync(README, 'utf8');
for (const { schematic, marker } of README_OPTION_LISTS) {
  probleme.push(
    ...compareOptionsList(
      schemaOptionen.get(schematic) ?? [],
      readOptionsList(readmeText, marker),
      `projects/zenit-ui/README.md, "${marker}"`,
    ),
  );
}
const labelsQuelle = readFileSync(LABELS, 'utf8');
probleme.push(...pruefeLabelsDoku(labelsQuelle, readFileSync(LABELS_DOKU, 'utf8')));

if (probleme.length > 0) {
  console.error(`API tables: ${probleme.length} problem(s)\n`);
  for (const p of probleme) {
    console.error(`  ${p}`);
  }
  process.exit(1);
}
console.log(
  `README API table: ${zeilen.length} rows, ${oeffentlich.length} public classes, ${geprueft} names checked, all in sync.`,
);
console.log(
  `Guide API tables: ${bloecke.length} blocks in docs/components, ${geprueftGuides} names checked, all in sync.`,
);
console.log(
  `Schematic options: ${[...schemaOptionen.values()].flat().length} options of ${schemaOptionen.size} schematics, guides and README in sync.`,
);
console.log(
  `Label keys: ${zLabelsSchluessel(labelsQuelle).length} keys of ZLabels in docs/labels.md, Z_LABELS_DE and Z_LABELS_EN, all in sync.`,
);
