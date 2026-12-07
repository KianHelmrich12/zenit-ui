/**
 * Compares the option tables of the schematic guides with the `schema.json` of
 * each schematic, for tools/check-readme-api.mjs. Pure functions, no file
 * access, so tools/schematic-options.spec.mjs can feed them strings.
 *
 * A guide documents its options in a "## Options" table whose first column is
 * the backticked flag (`--toast-outlet`), an optional "Type" column the schema
 * type and a "Default" column the default. The rules:
 *
 * - every property of the schema has a row, under its kebab-case name;
 * - every row is a property of the schema or one of the CLI's own flags
 *   (`--dry-run` and the like);
 * - a Type cell equals the schema type;
 * - a schema `default` stands backticked in the Default cell (`false`,
 *   `zenit-migration-report.md`); a comma-separated list may instead be
 *   called "all" when the row names every item of the list;
 * - a property without a `default` (also one with `$default: projectName`)
 *   has no backticked value there, only words ("the only application");
 * - a required property, and only that, says "required".
 */

/** Flags the Angular CLI adds to every schematic; a guide may document them. */
export const CLI_FLAGS = ['--dry-run', '--force', '--interactive', '--defaults'];

/** `toastOutlet` gives `--toast-outlet`. */
export function flagName(property) {
  return `--${property.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
}

/**
 * Options of a parsed schema.json as
 * `{ flag, property, type, default?, required }[]`, in schema order.
 */
export function schemaOptions(schema) {
  const required = new Set(schema.required ?? []);
  return Object.entries(schema.properties ?? {}).map(([property, definition]) => ({
    flag: flagName(property),
    property,
    type: definition.type,
    ...('default' in definition ? { default: definition.default } : {}),
    required: required.has(property),
  }));
}

/** Cells of a Markdown table row; `\|` inside a cell is no border. */
function cells(row) {
  return row
    .replace(/\\\|/g, '\u0000')
    .split('|')
    .slice(1, -1)
    .map((c) => c.replace(/\u0000/g, '|').trim());
}

/**
 * Rows of the first table under "## Options" as
 * `{ flag, type?, default, text }[]`; `type` only when the table has a Type
 * column, `text` is the whole row. Null when there is no such section or table.
 */
export function readOptionsTable(markdown) {
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex((l) => /^## Options\s*$/.test(l));
  if (start === -1) {
    return null;
  }
  let i = start + 1;
  while (i < lines.length && !lines[i].startsWith('|')) {
    if (/^## /.test(lines[i])) {
      return null;
    }
    i++;
  }
  if (i >= lines.length) {
    return null;
  }
  const head = cells(lines[i]).map((c) => c.toLowerCase());
  const typeColumn = head.indexOf('type');
  const defaultColumn = head.indexOf('default');
  const rows = [];
  for (i += 2; i < lines.length && lines[i].startsWith('|'); i++) {
    const row = cells(lines[i]);
    const flag = row[0].match(/^`(--[a-z][a-z0-9-]*)`$/)?.[1] ?? row[0];
    rows.push({
      flag,
      ...(typeColumn === -1 ? {} : { type: row[typeColumn] ?? '' }),
      default: defaultColumn === -1 ? '' : (row[defaultColumn] ?? ''),
      text: lines[i],
    });
  }
  return rows;
}

/**
 * Backticked `--flags` inside the parentheses that follow `marker` in `text`,
 * for a prose list like "takes the same options (`--project`, `--themes`)".
 * Null when the marker or the parentheses are missing.
 */
export function readOptionsList(text, marker) {
  const at = text.indexOf(marker);
  if (at === -1) {
    return null;
  }
  const list = text.slice(at + marker.length).match(/^\s*\(([^)]*)\)/);
  if (!list) {
    return null;
  }
  return [...list[1].matchAll(/`(--[a-z][a-z0-9-]*)`/g)].map((m) => m[1]);
}

/** Problems of one guide table against the options of its schema. */
export function compareOptions(options, rows, where) {
  if (rows === null) {
    return [`${where}: no "## Options" table`];
  }
  const problems = [];
  const byFlag = new Map(rows.map((r) => [r.flag, r]));
  for (const option of options) {
    const row = byFlag.get(option.flag);
    if (!row) {
      problems.push(`${where}: \`${option.flag}\` (${option.property} in schema.json) has no row`);
      continue;
    }
    if (row.type !== undefined && row.type !== option.type) {
      problems.push(
        `${where}: \`${option.flag}\` has type "${row.type}", schema.json says "${option.type}"`,
      );
    }
    const quoted = [...row.default.matchAll(/`([^`]*)`/g)].map((m) => m[1]);
    const saysRequired = /\brequired\b/i.test(row.default);
    if (option.required !== saysRequired) {
      problems.push(
        `${where}: \`${option.flag}\` is ${option.required ? '' : 'not '}required in schema.json, the Default cell says "${row.default}"`,
      );
    }
    if (!('default' in option)) {
      if (quoted.length > 0) {
        problems.push(
          `${where}: \`${option.flag}\` has no default in schema.json, the Default cell says "${row.default}"`,
        );
      }
      continue;
    }
    const expected = String(option.default);
    if (quoted.length === 1 && quoted[0] === expected) {
      continue;
    }
    const items = expected.split(',');
    if (
      quoted.length === 0 &&
      /^all$/i.test(row.default) &&
      items.length > 1 &&
      items.every((item) => new RegExp(`\\b${item}\\b`).test(row.text))
    ) {
      continue;
    }
    problems.push(
      `${where}: \`${option.flag}\` defaults to \`${expected}\` in schema.json, the Default cell says "${row.default}"`,
    );
  }
  const known = new Set(options.map((o) => o.flag));
  for (const row of rows) {
    if (!known.has(row.flag) && !CLI_FLAGS.includes(row.flag)) {
      problems.push(`${where}: row \`${row.flag}\` is no option of schema.json`);
    }
  }
  return problems;
}

/** Problems of a prose list of flags against the options of its schema. */
export function compareOptionsList(options, flags, where) {
  if (flags === null) {
    return [`${where}: the list of options is missing`];
  }
  const problems = [];
  for (const option of options) {
    if (!flags.includes(option.flag)) {
      problems.push(`${where}: \`${option.flag}\` is missing from the list of options`);
    }
  }
  const known = new Set(options.map((o) => o.flag));
  for (const flag of flags) {
    if (!known.has(flag)) {
      problems.push(`${where}: \`${flag}\` in the list of options is no option of schema.json`);
    }
  }
  return problems;
}
