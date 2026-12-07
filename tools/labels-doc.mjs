/**
 * Compares the "## Keys" table of docs/labels.md with the label registry in
 * projects/zenit-ui/src/lib/labels/labels.ts, for tools/check-readme-api.mjs.
 * Pure functions, no file access, so tools/labels-doc.spec.mjs can feed them
 * strings.
 *
 * The source is read as Prettier writes it (`npm run format:check` enforces
 * that): a key of the `ZLabels` interface or of a `Z_LABELS_*` object is a
 * line indented by exactly two spaces that starts with the key and a colon.
 * Doc comments (` * …`) and wrapped types or values (four spaces) are no keys.
 */

/** Lines between `<kopf>` and the first line that is only `}` or `};`, or null. */
function rumpf(quelle, kopf) {
  const zeilen = quelle.split('\n');
  const start = zeilen.findIndex((z) => z.startsWith(kopf));
  if (start === -1) {
    return null;
  }
  const raus = [];
  for (const zeile of zeilen.slice(start + 1)) {
    if (/^}/.test(zeile)) {
      return raus;
    }
    raus.push(zeile);
  }
  return null;
}

/** Top-level keys of a Prettier-formatted interface or object literal body. */
function schluessel(zeilen) {
  return zeilen.map((z) => z.match(/^ {2}([A-Za-z_$][\w$]*)\??:/)?.[1]).filter(Boolean);
}

/** Property names of `export interface ZLabels`, in source order; null if absent. */
export function zLabelsSchluessel(quelle) {
  const zeilen = rumpf(quelle, 'export interface ZLabels {');
  return zeilen && schluessel(zeilen);
}

/** Keys of `export const <name> = {`, in source order; null if absent. */
export function objektSchluessel(quelle, name) {
  const zeilen = rumpf(quelle, `export const ${name} = {`);
  return zeilen && schluessel(zeilen);
}

/**
 * Rows of the table below "## Keys" as `{ zeile, key }`: `key` is the single
 * backticked identifier of the first cell, or null when the cell holds
 * anything else. Header and separator rows are skipped. Null when the
 * section is missing.
 */
export function dokuSchluessel(markdown) {
  const zeilen = markdown.split('\n');
  const start = zeilen.findIndex((z) => /^## Keys\s*$/.test(z));
  if (start === -1) {
    return null;
  }
  const raus = [];
  let kopf = true;
  for (const [i, zeile] of zeilen.slice(start + 1).entries()) {
    if (zeile.startsWith('## ')) {
      break;
    }
    if (!zeile.startsWith('|')) {
      kopf = true;
      continue;
    }
    const zelle = zeile.split('|')[1].trim();
    if (kopf || /^:?-+:?$/.test(zelle)) {
      kopf = false;
      continue;
    }
    raus.push({ zeile: start + 2 + i, key: zelle.match(/^`([A-Za-z_$][\w$]*)`$/)?.[1] ?? null });
  }
  return raus;
}

/**
 * Problems between labels.ts (`quelle`) and docs/labels.md (`doku`), as
 * sentences. Empty when every `ZLabels` key has exactly one row, every row
 * names a `ZLabels` key, and `Z_LABELS_DE` and `Z_LABELS_EN` have exactly the
 * keys of the interface.
 */
export function pruefeLabelsDoku(quelle, doku) {
  const probleme = [];
  const interfaceKeys = zLabelsSchluessel(quelle);
  if (!interfaceKeys || interfaceKeys.length === 0) {
    return ['labels.ts: found no keys in `export interface ZLabels {`'];
  }
  const keys = new Set(interfaceKeys);

  for (const name of ['Z_LABELS_DE', 'Z_LABELS_EN']) {
    const werte = objektSchluessel(quelle, name);
    if (!werte) {
      probleme.push(`labels.ts: found no \`export const ${name} = {\``);
      continue;
    }
    const vorhanden = new Set(werte);
    for (const key of interfaceKeys.filter((k) => !vorhanden.has(k))) {
      probleme.push(`labels.ts: \`${key}\` of ZLabels has no entry in ${name}`);
    }
    for (const key of werte.filter((k) => !keys.has(k))) {
      probleme.push(`labels.ts: \`${key}\` in ${name} is no key of ZLabels`);
    }
  }

  const zeilen = dokuSchluessel(doku);
  if (!zeilen) {
    probleme.push('docs/labels.md has no section "## Keys"');
    return probleme;
  }
  const gesehen = new Set();
  for (const { zeile, key } of zeilen) {
    if (key === null) {
      probleme.push(
        `docs/labels.md:${zeile}: the first cell of a "## Keys" row has to be one backticked key`,
      );
    } else if (!keys.has(key)) {
      probleme.push(`docs/labels.md:${zeile}: \`${key}\` is no key of ZLabels`);
    } else if (gesehen.has(key)) {
      probleme.push(`docs/labels.md:${zeile}: \`${key}\` has a second row`);
    }
    gesehen.add(key);
  }
  for (const key of interfaceKeys.filter((k) => !gesehen.has(k))) {
    probleme.push(`docs/labels.md: \`${key}\` of ZLabels has no row in "## Keys"`);
  }
  return probleme;
}
