#!/usr/bin/env node
/**
 * Server-rendering gate: both applications have to prerender without a single
 * render error.
 *
 *   node tools/check-ssr.mjs                checks beispiel-app and ui-demo
 *   node tools/check-ssr.mjs beispiel-app   checks one of them
 *
 * `npm run build:lib` has to have run first, because beispiel-app compiles
 * against dist/zenit-ui.
 *
 * Why this exists next to the other checks: none of them renders on a server.
 * The unit tests run in jsdom, which has `MutationObserver`, `ResizeObserver`
 * and a layout; the Playwright suites run in a real browser; `check:bundle`
 * only loads the package. A component that touches a browser global while it
 * is being constructed therefore passes everything and still takes down the
 * build of a consumer who renders on the server. `ng build --configuration ssr`
 * prerenders every route of both applications in plain Node, where those
 * globals do not exist, which is exactly the environment that consumer has.
 *
 * Exit code alone is not enough. The CLI fails the build when a route throws
 * during rendering, but an error that Angular's error handler catches (inside a
 * signal computation, an effect, a control binding) is only printed as
 * `ERROR <Something>Error: …` and the route still counts as prerendered — the
 * build then reports success and writes a page that is silently broken. So the
 * output is scanned as well, and any of those markers fails the gate.
 *
 * Before building, the arguments are checked against angular.json (only
 * projects with an `ssr` build configuration, exit 2 otherwise) and
 * beispiel-app's dependency on dist/zenit-ui is checked, so a typo or a missing
 * `npm run build:lib` is named as such. After a failure, `ursache` tells a
 * prerender error from a build that failed before prerendering; only the first
 * points at a browser global.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WURZEL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const NG = resolve(WURZEL, 'node_modules/@angular/cli/bin/ng.js');

/** Applications that compile against the built package instead of the sources. */
const BRAUCHEN_DIST = ['beispiel-app'];
/** Relative to the workspace root; written by `npm run build:lib`. */
export const DIST_MANIFEST = 'dist/zenit-ui/package.json';

/**
 * What a render error looks like in the output. `ERROR` covers both the CLI's
 * own `X [ERROR] An error occurred while prerendering route …` and the
 * `ERROR TypeError: …` that Angular's error handler prints; the other two are
 * there so a swallowed missing-global still fails even if that prefix changes.
 */
const MARKER = /\bERROR\b|\bReferenceError\b|is not defined/;

/** Positive evidence: how many routes the CLI actually wrote. */
const GERENDERT = /Prerendered (\d+) static routes?\./;

/** Markers that only a failed prerender prints. */
const PRERENDER_FEHLER = /An error occurred while prerendering|\bReferenceError\b|is not defined/;
/** What Angular's error handler prints during a render: `ERROR TypeError: …`. */
const NACKTES_ERROR = /^\s*ERROR\b/m;
/** Signs that the build stopped before anything was rendered. */
const KOMPILIER_FEHLER =
  /\[ERROR\]|Application bundle generation failed|Project .* does not exist|error TS\d+/;

/**
 * The applications to check: all projects with an `ssr` build configuration,
 * or the ones named on the command line, which must be among them.
 *
 * @param {string[]} argv the arguments after the script name
 * @param {{ projects?: Record<string, any> }} angularJson parsed angular.json
 * @returns {{ anwendungen: string[], fehler?: string }}
 */
export function anwendungenPruefen(argv, angularJson) {
  const gueltig = Object.entries(angularJson.projects ?? {})
    .filter(([, projekt]) => projekt?.architect?.build?.configurations?.ssr)
    .map(([name]) => name)
    .sort();
  if (argv.length === 0) return { anwendungen: gueltig };
  const unbekannt = argv.filter((name) => !gueltig.includes(name));
  if (unbekannt.length === 0) return { anwendungen: [...argv] };
  return {
    anwendungen: [],
    fehler:
      `check-ssr: ${unbekannt.map((n) => `"${n}"`).join(', ')} has no ssr build configuration ` +
      `in angular.json. Valid: ${gueltig.join(', ')}.`,
  };
}

/**
 * The message for applications that need `dist/zenit-ui` while it is missing,
 * or `undefined` when nothing is missing.
 *
 * @param {string[]} anwendungen the applications about to be built
 * @param {(pfad: string) => boolean} exists checks a path relative to the root
 * @returns {string | undefined}
 */
export function distFehlt(anwendungen, exists) {
  const betroffen = anwendungen.filter((app) => BRAUCHEN_DIST.includes(app));
  if (betroffen.length === 0 || exists(DIST_MANIFEST)) return undefined;
  return (
    `check-ssr: ${betroffen.join(', ')} compiles against dist/zenit-ui, ` +
    `and ${DIST_MANIFEST} is missing. Run npm run build:lib first.`
  );
}

/**
 * Why a build failed: a render error during prerendering, or a build that
 * failed before prerendering (a compile error, a missing module, an unknown
 * project). Only the first points at a browser global.
 *
 * @param {string} ausgabe stdout and stderr of `ng build`
 * @param {number | null} status its exit code
 * @returns {{ art: 'prerender' | 'build', text: string }}
 */
export function ursache(ausgabe, status) {
  const prerender =
    PRERENDER_FEHLER.test(ausgabe) ||
    (NACKTES_ERROR.test(ausgabe) && !KOMPILIER_FEHLER.test(ausgabe));
  if (prerender) {
    return {
      art: 'prerender',
      text: 'check-ssr: a component touched a browser global while rendering on the server.',
    };
  }
  return {
    art: 'build',
    text:
      `check-ssr: the build failed before prerendering (exit ${status}); ` +
      'fix the first error in the output above, it is not a render error.',
  };
}

function main() {
  const angularJson = JSON.parse(readFileSync(resolve(WURZEL, 'angular.json'), 'utf8'));
  const { anwendungen, fehler: argFehler } = anwendungenPruefen(process.argv.slice(2), angularJson);
  if (argFehler) {
    console.error(argFehler);
    process.exit(2);
  }
  const ohneDist = distFehlt(anwendungen, (pfad) => existsSync(resolve(WURZEL, pfad)));
  if (ohneDist) {
    console.error(ohneDist);
    process.exit(2);
  }

  const fehler = [];
  const ursachen = new Set();
  const start = Date.now();

  for (const app of anwendungen) {
    const t0 = Date.now();
    const lauf = spawnSync(process.execPath, [NG, 'build', app, '--configuration', 'ssr'], {
      cwd: WURZEL,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      // Without this the markers arrive wrapped in ANSI colour codes.
      env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' },
    });
    const ausgabe = `${lauf.stdout ?? ''}${lauf.stderr ?? ''}`;
    const sekunden = ((Date.now() - t0) / 1000).toFixed(1);
    const treffer = ausgabe.split('\n').filter((zeile) => MARKER.test(zeile));
    const routen = ausgabe.match(GERENDERT)?.[1] ?? '0';

    if (lauf.status !== 0 || treffer.length > 0) {
      // The whole output, so the stack under the first marker is readable.
      console.error(ausgabe);
      const grund = ursache(ausgabe, lauf.status);
      ursachen.add(grund.text);
      fehler.push(
        `${app}: exit ${lauf.status}, ${grund.art === 'prerender' ? `${treffer.length} render error(s)` : 'build failed'}, ${routen} route(s) written` +
          (treffer[0] ? `\n    first: ${treffer[0].trim()}` : ''),
      );
      continue;
    }
    console.log(`check-ssr: ${app} prerendered ${routen} routes in ${sekunden}s.`);
  }

  const gesamt = ((Date.now() - start) / 1000).toFixed(1);
  if (fehler.length > 0) {
    console.error(`check-ssr: FAILED after ${gesamt}s\n  ${fehler.join('\n  ')}`);
    for (const text of ursachen) console.error(text);
    process.exit(1);
  }
  console.log(`check-ssr: OK, ${anwendungen.join(' and ')} render on the server (${gesamt}s).`);
}

if (process.argv[1]?.endsWith('check-ssr.mjs')) main();
