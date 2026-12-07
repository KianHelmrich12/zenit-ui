# Contributing

## Commands

The workspace holds three projects: the library `zenit-ui` (with the `ng add` schematics under `projects/zenit-ui/schematics`), the demo `ui-demo` with one page per package, and the example application `beispiel-app`, which consumes the built package from `dist/zenit-ui`.

```bash
npm ci                 # install exactly what package-lock.json pins
npm run check          # the local gate, the steps are listed below the block
npm run lint           # ESLint over library, demo and example app, then tsc -p tsconfig.e2e.json type-checks e2e/ and the Playwright configs
npm run lint:css       # Stylelint over projects/**/*.css
npm run format         # Prettier over projects/**/*.{ts,css,html}
npm run format:check   # the same as a check, part of npm run check
npm run build:lib      # library into dist/zenit-ui plus the compiled schematics
npm run check:order    # source scan: no load-time reference to a class declared further down, no import cycles
npm run check:readme   # the Component API table of the package README and the API tables of docs/components against every public selector, input and output, the option tables of docs/ng-add.md and docs/migrate-material.md against the schematics' schema.json, and the key table of docs/labels.md against ZLabels and Z_LABELS_EN
npm run check:bundle   # the built bundle loads in plain Node with the JIT compiler, run after build:lib
npm run check:pack     # packs dist/zenit-ui into a temporary folder and checks the tarball (tools/check-pack.mjs), run after build:lib
npm run check:ssr      # both applications prerender in plain Node, run after build:lib
npm run check:ssr beispiel-app # only that one
npm run report:bundle  # docs/bundle-report.md: real production builds against the package, run after build:lib
ng build ui-demo       # build the demo application
npm run build:beispiel # library, snippets and the example application
ng test zenit-ui       # unit tests of the library
npm run test:beispiel:jit # example app specs against the unlinked package, as an installed consumer runs them
npm run test:schematics # the ng-add and migrate-material schematics against generated fixtures
npm run check:themes   # contrast gate over every scheme and accent
npm run check:snippets # the example app still shows its own sources
npm run e2e            # Playwright with axe over the demo pages
npm run e2e:beispiel   # the same checks over the example application
npm run e2e:verhalten  # npm run e2e without the screenshot comparisons, for Linux and macOS
npm run e2e:beispiel:verhalten # npm run e2e:beispiel without the screenshot comparisons
npm run e2e:update     # accept new reference screenshots
npm run docs:api       # TypeDoc reference into docs/api (git-ignored), fails on any warning
npm run test:ci        # library tests with JUnit, coverage and its thresholds, as CI runs them
npm run check:docs     # selectors, inputs and imports in docs/ and the package README exist in the library
npm run check:links    # relative links in every tracked *.md resolve, docs/components/README.md lists every guide
npm run check:changelog # a change to the package has a CHANGELOG entry (against origin/main)
npm run test:tools     # unit tests of the scripts in tools/, plus tools/motion.spec.mjs (motion rules)
ng serve ui-demo       # demo app at http://localhost:4200/
npm run start:beispiel # example app, library build included
```

`npm run check` runs `check:agents`, `lint`, `lint:css`, `check:themes`, `check:snippets`, `check:docs`, `check:links`, `check:order`, `check:readme`, `build:lib`, `check:llms`, `check:bundle`, `check:pack`, both application builds, `check:ssr`, the unit tests of `zenit-ui` and of `beispiel-app`, `test:beispiel:jit`, `test:schematics`, `test:tools` and `format:check`, in this order. `tools/contributing.spec.mjs` (part of `test:tools`) compares this list with `scripts.check` in `package.json`. It has to be green before anything is handed over, and so do the two Playwright runs. `check:changelog` and `docs:api` are not part of it; CI runs them. Node 24 is what CI uses; newer odd-numbered releases print engine warnings but work.

CI (`.github/workflows/ci.yml`) runs the same steps in parallel jobs. On `ubuntu-latest`: "Lint and repo checks" (everything that needs no build, including `format:check` and `test:tools`), "Changelog entry" (pull requests only, see below), "Build library" (`build:lib`, `check:llms`, `check:bundle` and the tarball check `tools/check-pack.mjs`), then on its build "Unit tests" (the `ci` configuration with JUnit and coverage, `test:beispiel:jit`, `test:schematics`) and "Apps and server rendering" (both application builds, `check:ssr`, `docs:api`). Only "Playwright (Windows)" runs on `windows-latest`, with `npm run e2e` and `npm run e2e:beispiel`: the reference screenshots in `e2e/screenshots` were recorded on Windows and their path carries no platform, while the comparison runs with zero tolerance, so a Linux runner would fail every screenshot test. "Playwright behaviour (Linux)" runs the same suites on `ubuntu-latest` with `npm run e2e:verhalten` and `npm run e2e:beispiel:verhalten`, which pass `--ignore-snapshots`: every `toHaveScreenshot` is skipped (and `toMatchSnapshot` and `toMatchAriaSnapshot`, which the suites do not use; an aria snapshot would only be checked on Windows), while axe, the 360px overflow checks, keyboard, overlay and accessibility tree tests run, without waiting for the Windows job. On Linux or macOS, run these two scripts instead of `npm run e2e` and `npm run e2e:beispiel`. With `CI` set, the three Playwright configs (`playwright.config.ts`, `playwright.interaktion.config.ts`, `playwright.beispiel.config.ts`) stop on a committed `test.only` (`forbidOnly`), write an HTML report to `playwright-report/demo`, `playwright-report/interaktion` and `playwright-report/beispiel` and keep a trace of every failed test; the job uploads `playwright-report/` and `test-results/` when it fails. Local runs keep the list reporter without traces. `tools/workflows.spec.mjs` in `test:tools` fails when a config loses `forbidOnly`, the report or the trace, or when the Linux job stops passing `--ignore-snapshots` or drops out of "CI ok". Re-record with `npm run e2e:update` on Windows, and look at the new images before committing them.

## Rules

- **Tokens only.** Color, spacing, radius, typography and shadow come from `var(--…)`. `projects/zenit-ui/src/styles/tokens.css` is the single place with hex and pixel values. Literal values copied verbatim from `spec/components/bundle.css` are accepted; any new one is a finding unless it is written down as a deviation.
- **Banned.** `linear-gradient`, `radial-gradient`, `conic-gradient`, `backdrop-filter`, `text-shadow`, `filter`, colored `box-shadow`, grid backgrounds, pill badges above headings, all-caps labels, icon backplates, cards with a colored border, metric tiles for marketing numbers, `::ng-deep`, `!important`. The full list is the section "Verboten" in `CLAUDE.md`.
- **No `@angular/material`,** not even temporarily. The only exception is the Material Icons webfont. Dependencies of the library are `@angular/core`, `common`, `forms`, `cdk` and `rxjs`, nothing else.
- **The API table is binding.** Selector, inputs, outputs and slots follow `projects/zenit-ui/README.md`, which mirrors `spec/guidelines/40-bibliothek.md`. Changing a selector or an input name is a breaking change and needs the owner's decision.
- **Form fields are native elements.** `<input>`, `<textarea>`, `<select>`, `<input type="checkbox">`, `<input type="range">`, `<details>`/`<summary>`, carrying the library classes. Controls that hold a value implement `ControlValueAccessor`.
- **Overlays come from the CDK.** `@angular/cdk/dialog`, `/menu`, `/overlay`, `/a11y`. Focus trap, Escape and focus return are not rebuilt.
- **Components have no styles of their own.** No `styles` or `styleUrls`. Every class lives in a partial under `projects/zenit-ui/src/styles/`.
- **Documentation, JSDoc and comments are English.** That includes the Playwright configs and the specs under `e2e/`: `playwright.beispiel.config.ts` and `e2e/beispiel.spec.ts` are English, the older suites next to them are still German and get translated when they are next touched. UI copy inside code examples stays German, because German is the product's language, for example `Server erstellen`. The design system under `spec/`, `CLAUDE.md` and `docs/pakete.md` stay German and are not translated.
- **Declare a class before anything in the same file references it in decorator metadata or in a signal query.** `contentChild(ZTable)` in a class above `ZTable`, a later class in `hostDirectives`, `imports` or `providers`, a static field: all of that is evaluated while the file loads. An AOT build never notices, because the linker moves the reference into a function. A consumer's Vitest run loads the package unlinked and compiles it with the JIT compiler, so the reference hits the temporal dead zone and every spec that imports anything from `zenit-ui` fails with `Cannot access 'X' before initialization`. Order the classes; `forwardRef(() => X)` is for a true cycle only. `inject(X)` in a field initialiser is fine, it runs later. Three checks enforce it: `check:order` scans the sources and names file and line, `check:bundle` imports `dist/zenit-ui/fesm2022/zenit-ui.mjs` in plain Node with `@angular/compiler` loaded and touches every `ɵcmp`, `ɵdir`, `ɵfac` and `ɵprov`, and `test:beispiel:jit` runs the example application's specs with `aot: false` against the package kept outside the test bundle.
- **Copy comes from the caller.** The library holds no German strings except default `aria-label` values, and those are overridable via inputs.
- **Host bindings and caller attributes.** `'[attr.x]': 'y() ? "…" : null'` does not leave the attribute alone when the expression is `null`: it **removes** it, on every change detection run, and thereby deletes what the caller wrote there, a static attribute as well as a binding of its own. So a host binding may own only an attribute no caller would write. For everything a caller plausibly writes (`role`, `aria-*`, `tabindex`, `title`, `id`, `name`, `type`) pick one of three. A value the library alone decides is **borrowed**: `leiheAttribut('role', () => …)` from `lib/a11y/host-attribute.ts` writes only while the library has a value and gives back the caller's **latest** value, which is the rule "the input wins while it is set, the caller's attribute stands while it is not" (`z-segment`, `z-spinner`, `z-table-container`, `aria-disabled` on `button[zBtn]` and `a[zBtn]`). Latest, not the value at borrow time: a binding of the caller keeps writing while the library holds the attribute, so a `MutationObserver` runs for as long as it is borrowed, notes each new value as the one to give back and asserts the library value again. Do not decide such a thing from `HostAttributeToken` alone — that reads the static attribute at construction, when a binding of the caller has written nothing yet. An attribute that is a **list of tokens**, `aria-describedby` above all, gets `ZTokenAttribut` from the same file: it adds and removes exactly one token, keeps a fixed end of the list so two writers on the same element settle, and watches the attribute with a `MutationObserver` while its token stands, because a binding of the caller rewrites the whole attribute (`z-field` through `input[zInput]` and `z-select`, `zTooltip`). At most one writer per attribute **and end** on one element: two of them on the same end move the token past each other forever, which is a frozen tab, and a second claim therefore throws in development. Writing is skipped when nothing changes and the record of an own write is dropped with `takeRecords()` — Chromium queues a mutation record for a `setAttribute` with an unchanged value too, and answering that record with another write freezes the tab. And a **static** attribute that only has to be read once is `inject(new HostAttributeToken('type'), { optional: true })` (`button[zGameTile]`). Both writers create their observer lazily and only where there is one, because a component that writes such an attribute during the first change detection run would otherwise throw `MutationObserver is not defined` on the server. New blocks state in their guide which of the three applies, and the case gets two unit tests: one with the attribute written statically in the host template, one with `[attr.…]` bound to a signal that changes while the library holds the attribute.
- **Browser globals.** `MutationObserver`, `ResizeObserver` and `IntersectionObserver` do not exist on the server, and a constructor, a field initialiser, an `ngOnInit` or an effect of the first change detection run is reached there: constructing one in any of them throws `ReferenceError: X is not defined` and the consumer's page 404s instead of rendering. Create them lazily behind `typeof X === 'undefined' ? undefined : new X(…)` and call through `?.` from then on, or construct them inside `afterNextRender`, which never runs on the server. The first is the way when what the observer guards has to stand in the server HTML anyway — a locked `<a zBtn>` gets its `tabindex="-1"` there and only the re-assertion waits for the browser — the second when the whole job is a browser job, a measurement or projected text that can only be read after a render. The same holds for `window`, `localStorage` and `matchMedia`. **`projects/zenit-ui/src/lib/ssr.spec.ts` gets a case for every new observer**: it renders with all three globals stubbed away and asserts that nothing throws and that the attributes the library owns are in the HTML. It runs in jsdom, so it is not SSR; the real prerender gate is `npm run check:ssr`.
- **What the server withholds beyond the globals.** Its elements exist and answer `setAttribute`, `getAttribute` and `style`, but they have no layout and parse no values: `getBoundingClientRect` and `valueAsNumber` are `undefined` there, not zero and not `NaN`, and `document.defaultView` exists but has no `requestAnimationFrame`. So `!Number.isNaN(x)` is the wrong guard for anything read off an element — it says `true` for `undefined` and lets the missing value through; ask `Number.isFinite(x)` instead. That is what cost `z-slider` its value: it reported `undefined` to the form, the key fell out of the model, and `[formField]` failed with `this.field(...) is not a function`, swallowed by the error handler while the route still counted as prerendered. Which paths the server reaches is the whole question: a constructor, a field initialiser, an `effect` and **every destroy path** run there, while `afterNextRender` and `afterRenderEffect` never do. A destroy is the one that is easy to miss, because it runs after the last render on the server too — `ZStickyBar` measured the bars that were left there and took `/konfigurator` down. Measure in the next frame instead, which the server never reaches. Every DOM read on one of those paths gets a case in `ssr.spec.ts` that stubs away exactly what the server lacks.

## Server rendering

`npm run check:ssr` prerenders every route of `beispiel-app` and of `ui-demo` in
plain Node (`ng build <app> --configuration ssr`, `outputMode: 'static'`). It
exists because **nothing else in this workspace renders on a server**: the unit
tests run in jsdom, which has `MutationObserver`, `ResizeObserver` and a layout;
`e2e` and `e2e:beispiel` run in a real browser; `check:bundle` only loads the
package. A component that touches a browser global while it is constructed
therefore passes every other check and still takes down the build of a consumer
who renders on the server.

**Both the exit code and the output are checked.** The CLI fails the build when
a route throws while rendering, but an error that Angular's error handler
catches — inside a signal computation, an effect, a control binding — is only
printed as `ERROR <Something>Error: …`, the route still counts as prerendered
and the build reports success. `tools/check-ssr.mjs` scans for `ERROR`,
`ReferenceError` and `is not defined` and fails on any of them. Do not
"fix" a finding by making it quieter. Before building, it
exits with code 2 on an application name without an `ssr` configuration in
`angular.json` and, for `beispiel-app`, on a missing `dist/zenit-ui` (run
`npm run build:lib` first); a failed build that never reached prerendering is
reported as such instead of as a browser global.

**What it covers.** One render per route with no user interaction: construction,
the first change detection run and teardown of every component the prerendered
pages instantiate. `beispiel-app` reaches 27 of the 84 selectors, `ui-demo` adds
49 more, so 76 are rendered at least once. The eight that are not:
`z-menu`, `z-menu-separator` and `[zMenuItem]`, `z-confirm-dialog` and
`[zDialogActions]`, and `z-tooltip` live in an `ng-template` that the CDK only
instantiates when a trigger opens the overlay, so no gate of this shape can
reach them; `z-config` and `[zConfigAside]` are used only on two demo pages that
redirect to a URL with query parameters, which a prerender by path never
reaches. The triggers of all of them do render.

**No hydration, on purpose.** The schematic offers `provideClientHydration()`
and it is in neither `app.config.ts`, so no application source file changed for
this gate at all. The browser builds both applications ship are plain
client-side renders that never receive server markup, so the provider would do
nothing there except warn (NG0505) on every dev start. The gate wants the server
render, and the server renders with or without it. An application that really is
served with SSR adds the provider itself.

**What it does not cover.** Anything that needs an interaction. An observer
created in an event handler, in an overlay, or on a later change detection run
is never constructed here, so this gate would not see it. The unit test
`projects/zenit-ui/src/lib/**/ssr.spec.ts` covers construction outside a
browser; between the two, a new block that reaches for a browser global has to
be caught. It is also not a hydration check: the prerendered markup is compared
with nothing.

**The rule this enforces.** A browser global is read lazily and only where there
is one — `typeof MutationObserver === 'undefined'` before `new`, the same for
`ResizeObserver`, `matchMedia`, `localStorage` and every layout measurement
(`getBoundingClientRect`). That applies to `DestroyRef.onDestroy` as well: SSR
destroys the application after rendering, so a teardown that measures runs on
the server too.

Adding a page to either application widens the gate for free, and the demo
section that `Adding a building block` already asks for is what keeps the
coverage above current.

**Open findings at the time the gate was introduced.** It is red, and every one
of these is a real defect, not a false positive:

1. `ZButton` creates its `MutationObserver` in the constructor without a guard,
   so every page of both applications fails with
   `ReferenceError: MutationObserver is not defined`. Being fixed separately.
2. `ZStickyBar` measures in its `DestroyRef.onDestroy`: `miss()` calls
   `getBoundingClientRect` on every bar that is still alive, which fails on
   `/konfigurator` (`TypeError: bar.getBoundingClientRect is not a function`)
   because the page has more than one bar. Only visible once 1 is fixed.
3. `TypeError: this.field(...) is not a function` from `FormField` of
   `@angular/forms/signals` on `/formulare` and `/muster/startseite`, three
   times. Server only, in both dev and production mode, and swallowed by the
   error handler — the build reports success, which is what the output scan is
   for. Needs an owner; it is not in `projects/zenit-ui/src/lib`.

Until 2 and 3 are fixed, `npm run check:ssr beispiel-app` is the part that can
be green; narrowing the default list in `tools/check-ssr.mjs` would hide the
other two, so it stays as it is.

## Adding a building block

1. Create the folder `projects/zenit-ui/src/lib/<name>/` with the component or directive and its `index.ts`.
2. Export it from the package barrel `projects/zenit-ui/src/lib/pakete/<paket>.ts`, which `src/public-api.ts` re-exports.
3. Put the styles into the matching partial `projects/zenit-ui/src/styles/_<paket>.css`, taken verbatim from the section in `spec/components/bundle.css`. New partials are imported from `zenit-ui.css`.
4. Add a section to the demo page `projects/ui-demo/src/app/pages/<paket>/` showing the block in every state from `spec/guidelines/15-zustaende.md`: idle, hover, focus, active, disabled, loading, error, empty, success.
5. Write the unit test next to the source as `<name>.spec.ts` if the block holds state, a value or a calculation. The e2e suite picks up the new demo section automatically; run `npm run e2e:update` once to record its screenshots.
6. Add the row to the API table in `projects/zenit-ui/README.md`, a guide under `docs/components/` and an entry to `CHANGELOG.md`. `node tools/check-docs-examples.mjs` checks every example in those guides against the real selectors and inputs, and `npm run check:readme` fails until the row and the guide's "## API" section name the new selectors and every input, model and output.

## Review checklist

Taken from the acceptance points in `spec/guidelines/00-auftrag.md` and `docs/pakete.md`.

- No `@angular/material` import and no `mat-*` in any template.
- No gradient, `backdrop-filter` or `text-shadow` in the computed style; no colored `box-shadow`.
- No hex, `rgb()` or pixel value for color, spacing or radius outside `tokens.css`; no `font-family` outside the three token fonts.
- At most 3 font families and 7 font sizes, nothing below 12px. Radii only 4px and 8px, plus `radius-full` for dot, avatar, toggle and meter.
- `accent` and `accent-text` only on interactive or active elements. At most one primary button per screen height.
- Every control has a visible `:focus-visible` ring. Every status is also spelled out as a word.
- Empty, loading, error and disabled states exist and are designed.
- No horizontal scrolling at 360px; touch targets at least 40px high on mobile. Breakpoints 640px and 900px.
- Transitions only `color`, `background-color`, `border-color`, 150ms, behind `prefers-reduced-motion: no-preference`. No `transform` on hover.
- Page title and navigation link carry the same name. No all-caps label, no pill badge above a heading.
- Selector, inputs and slots match the API table.
- No change to business logic, services or routes: check `git diff --stat`.
- No browser global read while a component is constructed, on its first change detection run or in its teardown; `npm run check:ssr` renders both applications in plain Node.
- `npm run check` green, `npm run e2e` and `npm run e2e:beispiel` green, `npm run docs:api` without warnings, `node tools/check-docs-examples.mjs` without mismatches.

## Pull requests

- Every pull request that changes what the package ships (`projects/zenit-ui/` without specs) needs an entry under `## [Unreleased]` in `CHANGELOG.md`; the CI job "Changelog entry" (`tools/check-changelog.mjs`) fails without one. A pull request a consumer does not notice gets the label `kein-changelog`.
- The only required check is "CI ok". It is green when every job of `ci.yml` succeeded or was skipped on purpose.
- Library coverage may not fall below the thresholds of the `ci` configuration in `angular.json` (statements 95 %, branches 93 %, functions 92 %, lines 95 %). The job summary lists coverage per folder.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/) as in the history: `feat(faq): …`, `fix(game-tile): …`, `docs: …`, `ci: …`, `chore(deps): …`.

## Release

The library is published on npmjs.org as `@zenit-hosting/zenit-ui`, and a release is a merge to `main`:

1. Write the notes under `## [Unreleased]` in `CHANGELOG.md`, as with every change.
2. `npm run release:vorbereiten -- patch` (or `minor`, `major`, an explicit version such as `0.3.0-rc.1`). It raises the version in `projects/zenit-ui/package.json` and turns `[Unreleased]` into `## [<version>] - <date>`; with an empty `[Unreleased]` it stops. The release pull request needs no label `kein-changelog`: the changelog gate counts the new version section as the entry.
   Pre-releases work like `npm version`: `npm run release:vorbereiten -- preminor --preid rc` turns `0.2.4` into `0.3.0-rc.0` (also `prepatch`, `premajor`), `prerelease` counts on (`0.3.0-rc.0` to `0.3.0-rc.1`; with another `--preid` it starts again at `.0`), and `minor` after `0.3.0-rc.1` releases `0.3.0` (`patch` and `major` likewise finish their pre-release). Each candidate gets its own changelog section, so write the notes for it under `[Unreleased]` first.
3. Wait for the required check "CI ok" of the pull request. The screenshot baselines exist for Windows only: the job "Playwright (Windows)" of `.github/workflows/ci.yml` runs them, `publish.yml` runs on Linux and skips them.
4. PR to `main`, merge.

On the merge, `.github/workflows/publish.yml` sees the changed version, runs the checks, publishes to npm (`latest`, prereleases as `next`) and creates the tag `v<version>` and a GitHub release with the changelog section. A version below the current `latest` on npm, a hotfix for an older line for example, gets the dist-tag `wartung` and is not marked as the latest GitHub release, so `latest` never moves back. A push whose version is already on npm publishes nothing, and a missing changelog section fails the run (`tools/check-release.mjs`). Consumers pick new versions up themselves; the Zenit frontend opens a PR for each through its own `.github/workflows/zenit-ui-update.yml`. The GitLab pipeline in `.gitlab-ci.yml` (package name `@hosting/zenit-ui`, GitLab npm registry, protected tag `v<version>`) remains as an alternative. Details, including both pipelines' jobs, are in [`docs/veroeffentlichen.md`](docs/veroeffentlichen.md).

## License of contributions

The project is licensed under MIT (`LICENSE`). By opening a pull request you agree that your contribution is published under the same license, and you confirm that you wrote it yourself or have the right to submit it under MIT. Do not copy code, styles, fonts or images whose license is incompatible with MIT or unknown. `LICENSE` at the root and `projects/zenit-ui/LICENSE` stay identical: ng-packagr ships the second one, and `tools/check-pack.mjs` fails the release when they differ.
