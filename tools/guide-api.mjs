/**
 * Reads the "## API" section of a component guide under docs/components/ for
 * tools/check-readme-api.mjs. Pure functions, no file access, so
 * tools/guide-api.spec.mjs can feed them strings.
 *
 * The section is cut into blocks at every `### ` heading. A block owns the
 * selectors its heading names (`### \`z-panel\``) and, before the first
 * heading, those of a `Selector:` or `Selectors:` line. A heading that names
 * no selector ("### How many at a time") continues the block before it.
 */

/** Backticked tokens of a string, trimmed; `a, b` inside one pair counts as two. */
function backticks(text) {
  return [...text.matchAll(/`([^`]+)`/g)].flatMap((m) => m[1].split(',').map((t) => t.trim()));
}

/** True for `z-panel`, `[zPanelActions]`, `button[zBtn]` and the like. */
export function siehtAusWieSelektor(token) {
  return /^z-[a-z-]+$/.test(token) || /^[a-z]*\[z[A-Z]\w*\]$/.test(token);
}

/** `name`, `name: type`, `[(name)]` and `(name)` give `name`; anything else null. */
export function mitgliedsName(token) {
  const m = token.match(/^(?:\[\(|\()?([a-z][A-Za-z0-9]*)(?:\)\]|\))?(?:\s*:.*)?$/s);
  return m ? m[1] : null;
}

/** Cells of a Markdown table row; `\|` inside a cell is no border. */
function zellen(zeile) {
  return zeile
    .replace(/\\\|/g, '\u0000')
    .split('|')
    .slice(1, -1)
    .map((z) => z.replace(/\u0000/g, '|').trim());
}

/**
 * Blocks of every API section as
 * `{ titel, selektoren: string[], tabellen: { kopf: string, namen: string[] }[] }`:
 * per table the first header cell and the backticked tokens of the first
 * column. A guide in two parts (tabs.md) has two "## API" sections. An empty
 * array when the guide has none.
 */
export function leseGuideApi(text) {
  const bloecke = [];
  let abschnitt = null;
  for (const zeile of text.split('\n')) {
    if (zeile.startsWith('## ')) {
      if (abschnitt) {
        bloecke.push(...leseAbschnitt(abschnitt));
      }
      abschnitt = /^## API\s*$/.test(zeile) ? [] : null;
    } else if (abschnitt) {
      abschnitt.push(zeile);
    }
  }
  if (abschnitt) {
    bloecke.push(...leseAbschnitt(abschnitt));
  }
  return bloecke;
}

function leseAbschnitt(zeilen) {
  const bloecke = [];
  let block = { titel: '(top)', selektoren: [], tabellen: [] };
  bloecke.push(block);
  let tabelle = null;
  for (const zeile of zeilen) {
    if (zeile.startsWith('### ')) {
      tabelle = null;
      const eigene = backticks(zeile).filter(siehtAusWieSelektor);
      if (eigene.length > 0) {
        block = { titel: zeile.slice(4).trim(), selektoren: eigene, tabellen: [] };
        bloecke.push(block);
      }
      continue;
    }
    if (/^Selectors?:/.test(zeile) && block.titel === '(top)') {
      block.selektoren.push(...backticks(zeile).filter(siehtAusWieSelektor));
      continue;
    }
    if (!zeile.startsWith('|')) {
      tabelle = null;
      continue;
    }
    const z = zellen(zeile);
    if (z.every((c) => /^:?-+:?$/.test(c))) {
      continue;
    }
    if (tabelle === null) {
      tabelle = { kopf: z[0] ?? '', namen: [] };
      block.tabellen.push(tabelle);
      continue;
    }
    tabelle.namen.push(...backticks(z[0] ?? ''));
  }
  return bloecke.filter((b) => b.selektoren.length > 0 || b.tabellen.length > 0);
}

/** True for the header of a table that lists inputs, models or outputs. */
export function istMitgliedsTabelle(kopf) {
  return /^(Input|Output|Model)\b/.test(kopf);
}
