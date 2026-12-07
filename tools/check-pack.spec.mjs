import { describe, expect, it } from 'vitest';
import { entries, packProblems } from './check-pack.mjs';

const LICENSE = 'MIT License\n';
const NAME = '@zenit-hosting/zenit-ui';
const VERSION = '0.2.4';

const file = (rel, content) => ({ path: `package/${rel}`, body: Buffer.from(content) });

/** The files of a correct build, with `extra` added and the named paths left out. */
function build({ extra = [], without = [], manifest = {} } = {}) {
  const pkg = {
    name: NAME,
    version: VERSION,
    license: 'MIT',
    module: 'fesm2022/zenit-ui.mjs',
    ...manifest,
  };
  return [
    file('package.json', JSON.stringify(pkg)),
    file('README.md', '# zenit-ui'),
    file('LICENSE', LICENSE),
    file('fesm2022/zenit-ui.mjs', 'export {};'),
    file('types/zenit-ui.d.ts', 'export {};'),
    file('styles/tokens.css', ':root {}'),
    file('schematics/collection.json', '{}'),
    ...extra,
  ].filter((f) => !without.includes(f.path.slice('package/'.length)));
}

const check = (files, packedSize = 1000) =>
  packProblems({
    packedSize,
    files,
    expectedName: NAME,
    expectedVersion: VERSION,
    licenseText: LICENSE,
  }).problems;

describe('packProblems', () => {
  it('passes a correct build', () => {
    expect(check(build())).toEqual([]);
  });

  it('reports files outside a built package and source or tooling', () => {
    expect(
      check(
        build({
          extra: [
            file('src/lib/button.ts', ''),
            file('.npmrc', ''),
            { path: 'x', body: Buffer.from('') },
          ],
        }),
      ),
    ).toEqual([
      'src/lib/button.ts: not part of a built package',
      'src/lib/button.ts: source, tooling or config',
      '.npmrc: not part of a built package',
      '.npmrc: source, tooling or config',
      'x: outside package/',
    ]);
  });

  it('allows declarations but not other TypeScript under types/', () => {
    expect(check(build({ extra: [file('types/extra.ts', '')] }))).toEqual([
      'types/extra.ts: not part of a built package',
      'types/extra.ts: source, tooling or config',
    ]);
  });

  it('reports a schematic spec and fixtures although schematics/ is allowed', () => {
    expect(
      check(
        build({
          extra: [
            file('schematics/ng-add/index.spec.js', ''),
            file('schematics/fixtures/a.json', ''),
          ],
        }),
      ),
    ).toEqual([
      'schematics/ng-add/index.spec.js: source, tooling or config',
      'schematics/fixtures/a.json: source, tooling or config',
    ]);
  });

  it('reports content shaped like a credential', () => {
    const token = `npm_${'a'.repeat(36)}`;
    const problems = check(build({ extra: [file('styles/leak.css', `/* ${token} */`)] }));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^styles\/leak\.css: matches the credential pattern /);
  });

  it('checks name, version, licence and module of package.json', () => {
    expect(
      check(
        build({
          manifest: {
            name: 'zenit-ui',
            version: '0.2.5',
            license: undefined,
            module: 'fesm2022/x.mjs',
          },
        }),
      ),
    ).toEqual([
      'package.json: license (not set), expected MIT',
      'package.json: module fesm2022/x.mjs is not in the tarball',
      `package.json: name zenit-ui, expected ${NAME}`,
      `package.json: version 0.2.5, expected ${VERSION}`,
    ]);
  });

  it('reports missing required files and a foreign LICENSE', () => {
    expect(
      check(
        build({ without: ['package.json', 'styles/tokens.css', 'schematics/collection.json'] }),
      ),
    ).toEqual([
      'package.json: missing',
      'styles/tokens.css: missing',
      'schematics/collection.json: missing',
    ]);
    expect(check(build({ without: ['LICENSE'] }))).toEqual(['LICENSE: missing']);
    const foreign = build().map((f) => (f.path === 'package/LICENSE' ? file('LICENSE', 'ISC') : f));
    expect(check(foreign)).toEqual(['LICENSE: differs from the LICENSE at the repository root']);
  });

  it('reports a tarball past the size limits', () => {
    const big = file('styles/big.css', 'a'.repeat(4_000_001));
    expect(check(build({ extra: [big] }), 1_000_001)).toEqual([
      'packed 1000001 B > 1000000 B',
      expect.stringMatching(/^unpacked \d+ B > 4000000 B$/),
    ]);
  });
});

/** One 512-byte ustar header plus its padded body. */
function tarEntry(name, body, { type = '0', prefix = '' } = {}) {
  const header = Buffer.alloc(512);
  header.write(name, 0, 100, 'utf8');
  header.write(body.length.toString(8).padStart(11, '0') + '\0', 124, 12, 'utf8');
  header.write(type, 156, 1, 'utf8');
  header.write(prefix, 345, 155, 'utf8');
  return Buffer.concat([header, body, Buffer.alloc((512 - (body.length % 512)) % 512)]);
}

describe('entries', () => {
  it('reads regular files, joins the ustar prefix and honours pax paths', () => {
    const long = `package/${'a'.repeat(120)}.css`;
    const tar = Buffer.concat([
      tarEntry('package/', Buffer.alloc(0), { type: '5' }),
      tarEntry('package.json', Buffer.from('{}'), { prefix: 'package' }),
      tarEntry('PaxHeader', Buffer.from(`${long.length + 9} path=${long}\n`), { type: 'x' }),
      tarEntry('truncated', Buffer.from('body')),
      tarEntry('package/README.md', Buffer.from('a'.repeat(600))),
      Buffer.alloc(1024),
    ]);
    const found = entries(tar);
    expect(found.map((e) => e.path)).toEqual(['package/package.json', long, 'package/README.md']);
    expect(found[1].body.toString()).toBe('body');
    expect(found[2].body.length).toBe(600);
  });
});
