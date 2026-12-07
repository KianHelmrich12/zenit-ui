# Security policy

## Supported versions

Only the latest minor release of `@zenit-hosting/zenit-ui` gets security fixes. Before 1.0.0 a fix lands in a new patch or minor version; there are no backports.

| Version | Supported |
| ------- | --------- |
| 0.2.x   | yes       |
| < 0.2   | no        |

## Reporting a vulnerability

Report privately through [GitHub Security Advisories](https://github.com/KianHelmrich12/zenit-ui/security/advisories/new), never in a public issue or pull request. Name the version, the building block and the smallest template that shows the problem.

You get an answer within 7 days. A confirmed vulnerability is fixed in a release whose `CHANGELOG.md` section lists it under `Security`, and the advisory is published together with that release.

## What the package does to stay safe

- It contains no business logic, no API calls and no network access; the only runtime dependency is `tslib`.
- Templates bind text with Angular's escaping. No building block uses `innerHTML`, `bypassSecurityTrust*` or `eval`.
- Each release is published from GitHub Actions with [npm provenance](https://docs.npmjs.com/generating-provenance-statements), so npmjs.org shows the commit and the workflow run that built it.
- `tools/check-pack.mjs` checks every tarball before the upload for sources, config files and token patterns.
- CodeQL, Dependency Review and `npm audit` run on every pull request and weekly (`.github/workflows/security.yml`); Dependabot proposes updates weekly.
