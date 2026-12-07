import { describe, expect, it } from 'vitest';
import {
  checkAll,
  cliTargets,
  entries,
  manifestTargetProblems,
  packProblems,
} from './check-pack.mjs';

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

/** The manifest ng-packagr writes for 0.2.4, reduced to the fields the check reads. */
const MANIFEST = {
  module: 'fesm2022/zenit-hosting-zenit-ui.mjs',
  typings: 'types/zenit-hosting-zenit-ui.d.ts',
  schematics: './schematics/collection.json',
  exports: {
    './styles/*': { default: './styles/*' },
    './llms.txt': { default: './llms.txt' },
    './llms-full.txt': { default: './llms-full.txt' },
    './package.json': { default: './package.json' },
    '.': {
      types: './types/zenit-hosting-zenit-ui.d.ts',
      default: './fesm2022/zenit-hosting-zenit-ui.mjs',
    },
  },
};

const COLLECTION = JSON.stringify({
  schematics: {
    'ng-add': { factory: './ng-add/index#ngAdd', schema: './ng-add/schema.json' },
  },
});

const FILES = [
  'package.json',
  'llms.txt',
  'llms-full.txt',
  'fesm2022/zenit-hosting-zenit-ui.mjs',
  'types/zenit-hosting-zenit-ui.d.ts',
  'styles/tokens.css',
  'schematics/collection.json',
  'schematics/ng-add/index.js',
  'schematics/ng-add/schema.json',
];

const read = (path) => (path === 'schematics/collection.json' ? COLLECTION : undefined);
const checkManifest = (manifest, files = FILES) => manifestTargetProblems(manifest, files, read);
const without = (path) => FILES.filter((f) => f !== path);

describe('manifestTargetProblems', () => {
  it('accepts the manifest of the built package', () => {
    expect(checkManifest(MANIFEST)).toEqual([]);
  });

  it('reports a missing target of a conditional export', () => {
    expect(checkManifest(MANIFEST, without('types/zenit-hosting-zenit-ui.d.ts'))).toEqual([
      'package.json: typings "types/zenit-hosting-zenit-ui.d.ts" is not in the tarball',
      'package.json: exports["."] ./types/zenit-hosting-zenit-ui.d.ts is not in the tarball',
    ]);
  });

  it('reports a renamed bundle in module and exports', () => {
    const manifest = {
      ...MANIFEST,
      module: 'fesm2022/zenit-ui.mjs',
      exports: { ...MANIFEST.exports, '.': { default: './fesm2022/zenit-ui.mjs' } },
    };
    expect(checkManifest(manifest)).toEqual([
      'package.json: module "fesm2022/zenit-ui.mjs" is not in the tarball',
      'package.json: exports["."] ./fesm2022/zenit-ui.mjs is not in the tarball',
    ]);
  });

  it('needs at least one file for a pattern export', () => {
    expect(checkManifest(MANIFEST, without('styles/tokens.css'))).toEqual([
      'package.json: exports["./styles/*"] ./styles/* is not in the tarball',
    ]);
    const manifest = { exports: { './themes/*.css': './themes/*.css' } };
    expect(checkManifest(manifest, ['themes/dark.css'])).toEqual([]);
    expect(checkManifest(manifest, ['themes/dark.scss'])).toEqual([
      'package.json: exports["./themes/*.css"] ./themes/*.css is not in the tarball',
    ]);
  });

  it('walks string, array and nested condition exports and skips null', () => {
    expect(checkManifest({ exports: './index.mjs' }, ['index.mjs'])).toEqual([]);
    const manifest = {
      exports: {
        '.': { node: { import: './a.mjs' }, default: ['./b.mjs', './c.mjs'] },
        './intern': null,
      },
    };
    expect(checkManifest(manifest, ['a.mjs', 'b.mjs'])).toEqual([
      'package.json: exports["."] ./c.mjs is not in the tarball',
    ]);
  });

  it('rejects export targets outside the package root', () => {
    expect(checkManifest({ exports: { '.': '../other/index.mjs' } }, [])).toEqual([
      'package.json: exports["."] ../other/index.mjs does not start with ./',
    ]);
  });

  it('reports the schematics collection and its factories and schemas', () => {
    expect(checkManifest(MANIFEST, without('schematics/collection.json'))).toEqual([
      'package.json: schematics "./schematics/collection.json" is not in the tarball',
    ]);
    expect(checkManifest(MANIFEST, without('schematics/ng-add/index.js'))).toEqual([
      'schematics/collection.json: factory ./ng-add/index#ngAdd of ng-add is not in the tarball',
    ]);
    expect(checkManifest(MANIFEST, without('schematics/ng-add/schema.json'))).toEqual([
      'schematics/collection.json: schema ./ng-add/schema.json of ng-add is not in the tarball',
    ]);
  });

  it('reports a collection that is not JSON', () => {
    const problems = manifestTargetProblems({ schematics: 'c.json' }, ['c.json'], () => '{');
    expect(problems).toEqual(['c.json: not valid JSON']);
  });
});

// `node tools/check-pack.mjs pack/*.tgz` used to read only the first argument: after a
// version bump next to a stale tarball, the shell expanded two files and the old one was
// the only one checked.
describe('cliTargets and checkAll', () => {
  it('packs dist/zenit-ui when no file is given', () => {
    expect(cliTargets([])).toEqual({ pack: true, files: [] });
    expect(cliTargets(['--pack'])).toEqual({ pack: true, files: [] });
  });

  it('checks the given files without packing', () => {
    expect(cliTargets(['pack/a-0.2.4.tgz', 'pack/a-0.2.5.tgz'])).toEqual({
      pack: false,
      files: ['pack/a-0.2.4.tgz', 'pack/a-0.2.5.tgz'],
    });
  });

  it('packs and checks the given files with --pack', () => {
    expect(cliTargets(['a.tgz', '--pack'])).toEqual({ pack: true, files: ['a.tgz'] });
  });

  it('checks every file and names each one with problems', () => {
    const seen = [];
    const failed = checkAll(['old.tgz', 'new.tgz', 'other.tgz'], (file) => {
      seen.push(file);
      return file === 'new.tgz' ? [] : ['package.json: version 0.2.4, expected 0.2.5'];
    });
    expect(seen).toEqual(['old.tgz', 'new.tgz', 'other.tgz']);
    expect(failed).toEqual(['old.tgz', 'other.tgz']);
  });

  it('passes when every file passes', () => {
    expect(checkAll(['a.tgz', 'b.tgz'], () => [])).toEqual([]);
  });
});
