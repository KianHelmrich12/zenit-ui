# zenit-ui-workspace

[![CI](https://github.com/KianHelmrich12/zenit-ui/actions/workflows/ci.yml/badge.svg)](https://github.com/KianHelmrich12/zenit-ui/actions/workflows/ci.yml)
[![Security](https://github.com/KianHelmrich12/zenit-ui/actions/workflows/security.yml/badge.svg)](https://github.com/KianHelmrich12/zenit-ui/actions/workflows/security.yml)
[![npm](https://img.shields.io/npm/v/@zenit-hosting/zenit-ui)](https://www.npmjs.com/package/@zenit-hosting/zenit-ui)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

Angular workspace for the Zenit design system. It holds the library `zenit-ui` with every building block of the website, the customer area and the server panels, plus a demo application that shows each building block in all of its states. The workspace is independent of the existing Zenit-Hosting frontend and contains no business logic, no API calls and no real customer data.

## Install in an application

The library is published on npmjs.org as `@zenit-hosting/zenit-ui`. Install it under the alias `zenit-ui`, so imports and stylesheet paths stay `zenit-ui`, then run the setup schematic:

```bash
npm install zenit-ui@npm:@zenit-hosting/zenit-ui
ng generate zenit-ui:ng-add --themes
```

Never `npm i zenit-ui` or `ng add zenit-ui`: the unscoped name on npm belongs to somebody else. Details in `projects/zenit-ui/README.md`.

## Folders

| Folder | Contents |
| --- | --- |
| `projects/zenit-ui` | the library: building blocks in `src/lib`, tokens and styles in `src/styles` |
| `projects/ui-demo` | demo application, one page per package, each building block in all states |
| `projects/beispiel-app` | example application: one complete page, built against the package in `dist/zenit-ui` |
| `e2e/` | Playwright: screenshots at 1440px and 375px, axe checks per demo page |
| `spec/` | the design system as the specification: tokens, component READMEs, previews, guidelines |
| `docs/pakete.md` | cut of the work packages, decisions and acceptance points |
| `docs/theming.md` | colour schemes, accents, `provideZenitTheme`, the page width, the contrast gate |
| `docs/layout.md` | the classes a page sets by hand, the page shell, what scales with `--container` |
| `docs/labels.md` | the label registry and how to switch the library's own texts |
| `docs/ng-add.md` | what the `ng-add` schematic does, its options and its tests |
| `docs/signals.md` | the signal conventions of this workspace, the audit table and its exceptions |
| `docs/forms.md` | the three ways to bind a form control, Signal Forms first |
| `docs/components/` | one usage guide per building block, checked by `node tools/check-docs-examples.mjs` |
| `docs/migration-from-material.md` | how a page moves off Angular Material |
| `docs/legacy.md` | `.z-legacy`: keeping the library out of the pages that are not migrated yet |
| `docs/bundle-report.md` | size of the package per entry point |
| `docs/veroeffentlichen.md` | how a version is released to npm |
| `docs/api/` | generated TypeDoc reference, not committed |
| `tools/` | schematics build, schematics tests, contrast gate, example snippets |

`CLAUDE.md` in the root is the overview of the system: principles, language, color, typography, form, motion and the list of banned constructs. It applies to every change. The design system under `spec/`, `CLAUDE.md`, `docs/pakete.md` and `docs/veroeffentlichen.md` are written in German; everything else, including the generated API documentation and the JSDoc in the source, is English. UI copy inside code examples stays German, because German is the product's language.

## Commands

```bash
npm run build:lib      # library into dist/zenit-ui plus the compiled schematics
npm run build          # build:lib and ng build ui-demo
ng test zenit-ui       # unit tests of the library
npm run test:schematics # the ng-add and migrate-material schematics against generated fixtures
npm run check:themes   # contrast gate over every scheme and accent
npm run check:snippets # the example app still shows its own sources
npm run lint           # ESLint over library, demo and example app
npm run lint:css       # Stylelint over projects/**/*.css
npm run e2e            # Playwright with axe over the demo pages
npm run e2e:beispiel   # the same checks over the example app, in all three schemes
npm run docs:api       # TypeDoc reference into docs/api
npm run test:ci        # library tests with JUnit, coverage and its thresholds, as CI runs them
npm run check:docs     # selectors, inputs and imports in docs/ and the package README exist in the library
npm run check:links    # relative links in every tracked *.md resolve, docs/components/README.md lists every guide
npm run check:changelog # a change to the package has a CHANGELOG entry (against origin/main)
npm run test:tools     # unit tests of the scripts in tools/
npm run check          # everything above except the Playwright runs
ng serve ui-demo       # demo app at http://localhost:4200/
npm run start:beispiel # example app, library build included
npm run release:vorbereiten -- minor # bump the version, turn [Unreleased] into its changelog section
```

## Continuous integration

Everything runs on GitHub Actions; the jobs, the one-time setup and the required check are described in [`docs/veroeffentlichen.md`](docs/veroeffentlichen.md).

| Workflow | Runs on | Does |
| --- | --- | --- |
| [`ci.yml`](.github/workflows/ci.yml) | pull request, push to `main`, merge queue | lint and repo checks, changelog gate, library build and tarball check, unit tests with JUnit and coverage, apps with server rendering, Playwright on Windows; one required check "CI ok" |
| [`publish.yml`](.github/workflows/publish.yml) | version change on `main`, tag `v*` | publishes to npmjs.org with provenance, creates tag and GitHub release from `CHANGELOG.md` |
| [`pages.yml`](.github/workflows/pages.yml) | push to `main` | demo application and API reference on GitHub Pages |
| [`security.yml`](.github/workflows/security.yml) | pull request, push to `main`, weekly | CodeQL, Dependency Review, `npm audit` |

Dependabot (`.github/dependabot.yml`) proposes grouped updates every Monday. Vulnerabilities are reported privately, see [`SECURITY.md`](SECURITY.md).

## Example application

`projects/beispiel-app` is the page to copy from: the Gameserver list of the customer area with every state it can have, consuming `zenit-ui` from the built package in `dist/zenit-ui` exactly as the package README describes. It is at the same time the proof that the shipped package works, and it shows its own wiring: every region of the page has a disclosure with its real source, and the page "Einbindung" walks through the setup file by file. Those blocks are generated from the sources by `tools/generate-example-snippets.mjs`, so they cannot drift; `npm run check:snippets` fails when they do. How to run it, how each region maps to a rule of the design system and what to replace in a real application is in `projects/beispiel-app/README.md`.

## Package zenit-ui

How to pull the library into an application is described in `projects/zenit-ui/README.md`: requirements, installation from npm under the alias `zenit-ui`, style order, `z-root`, fonts, toast outlet, Minecraft subtheme, the full component API and the documented deviations from the reference styles. That README ships with the package.

## Further reading

- `projects/zenit-ui/README.md` — using the library
- `projects/beispiel-app/README.md` — the example page and how it consumes the package
- `docs/theming.md` — colour schemes, accents, `provideZenitTheme`, the page width, the contrast gate
- `docs/layout.md` — layout classes, the page shell, `--container` as an application setting
- `docs/labels.md` — the label registry, `provideZenitLabels`, `Z_LABELS_EN`
- `docs/ng-add.md` — the `ng-add` schematic: what it changes, options, tests
- `docs/veroeffentlichen.md` — releasing a version to npm (German)
- `docs/signals.md` — signals, `resource()`, `linkedSignal()`, and what is deliberately not a signal
- `docs/forms.md` — Signal Forms, reactive forms and `ngModel` against the library's fields
- `docs/components/` — one guide per building block: API, examples, states, accessibility
- `CHANGELOG.md` — what changed per version
- `CONTRIBUTING.md` — commands, rules, how to add a building block, review checklist
- `SECURITY.md` — supported versions and how to report a vulnerability

## Release

A release is a merge to `main`: write the notes under `## [Unreleased]` in `CHANGELOG.md`, run `npm run release:vorbereiten -- patch` (or `minor`, `major`, an explicit version), then open a PR to `main`; its required check "CI ok" includes the Playwright runs on Windows. When the merge changes the version in `projects/zenit-ui/package.json`, `.github/workflows/publish.yml` publishes `@zenit-hosting/zenit-ui` to npmjs.org and creates the tag `v<version>` and a GitHub release with the changelog section. A push without a version change publishes nothing. The GitLab pipeline in `.gitlab-ci.yml` remains as an alternative. Details in [`docs/veroeffentlichen.md`](docs/veroeffentlichen.md).

## License

MIT, see [`LICENSE`](LICENSE). The license covers the code, the styles and the documentation in this repository, not the name Zenit-Hosting or its logo; the details are in the [package README](projects/zenit-ui/README.md#license). Contributions are accepted under the same license (see `CONTRIBUTING.md`).
