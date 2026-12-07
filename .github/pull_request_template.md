## What changes

<!-- One or two sentences: what a consumer of zenit-ui or a reviewer sees differently. -->

## Kind of change

- [ ] Fix (patch)
- [ ] New input, component or style without breaking anything (minor)
- [ ] Breaking change to selectors, inputs, outputs, CSS classes, tokens or peerDependencies (major)
- [ ] Demo, docs, tools or CI only (label `kein-changelog`)

## Checklist

- [ ] `CHANGELOG.md` has an entry under `## [Unreleased]` (the CI job "Changelog entry" checks it)
- [ ] `npm run check` is green locally
- [ ] `npm run e2e` and `npm run e2e:beispiel` are green, or the new screenshots are recorded on Windows
- [ ] Empty, loading, error, disabled, focus, hover and mobile (360px) states are designed
- [ ] Guide in `docs/components/` and the API table in `projects/zenit-ui/README.md` are updated
- [ ] No rule of the review checklist in `CONTRIBUTING.md` is broken

## Screenshots

<!-- Demo page before and after, 1440px and 375px. `npm run design:shot -- <route> --widths 1440,375` renders them. -->
