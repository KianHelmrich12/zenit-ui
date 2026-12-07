// The motion rules of CLAUDE.md ("Bewegung"): transitions last 150ms and touch
// only color, background-color and border-color, and every transition and
// animation stands behind `prefers-reduced-motion: no-preference`. Loading
// states are the one exception, so the spinner (z-spin) and the skeleton
// (z-skel) may animate, still behind the media query.
//
// Stylelint only bans `transform` and `all` inside the `transition` shorthand
// and never reads the inline `styles:` of components. This spec walks every
// tracked stylesheet under `projects/` and the `styles:` template literals of
// the TypeScript sources, so a regression fails `npm run test:tools`.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Properties a transition may animate. */
export const TRANSITION_PROPERTIES = new Set(['color', 'background-color', 'border-color']);
/** The one transition duration. */
export const TRANSITION_DURATION = '150ms';
/** Animations CLAUDE.md allows: the loading states. */
export const ANIMATIONS = new Set(['z-spin', 'z-skel']);

const MOTION = /^(transition|animation)(-[a-z-]+)?$/;
const NO_PREFERENCE = /^@media\b.*prefers-reduced-motion\s*:\s*no-preference/;
const TIME = /^[+-]?(\d+\.?\d*|\.\d+)(ms|s)$/i;
const TIMING =
  /^(ease|ease-in|ease-out|ease-in-out|linear|step-start|step-end)$|^(cubic-bezier|steps|linear)\(/;
const ANIMATION_KEYWORDS = new Set([
  'infinite',
  'normal',
  'reverse',
  'alternate',
  'alternate-reverse',
  'none',
  'forwards',
  'backwards',
  'both',
  'running',
  'paused',
]);
const GLOBAL_VALUES = new Set(['initial', 'inherit', 'unset', 'revert', 'revert-layer']);

/**
 * Walks CSS by brace depth. Returns every declaration with its property, its
 * value, its 1-based line and the preludes of the blocks around it, outermost
 * first (`@media (...)`, `.z-btn`). Comments and strings are skipped.
 */
export function declarations(css) {
  const result = [];
  const stack = [];
  let buffer = '';
  let line = 1;
  let startLine = 1;
  const flush = () => {
    const text = buffer.trim();
    buffer = '';
    if (!text || text.startsWith('@')) return;
    const colon = text.indexOf(':');
    if (colon < 0) return;
    result.push({
      property: text.slice(0, colon).trim().toLowerCase(),
      value: text
        .slice(colon + 1)
        .replace(/\s+/g, ' ')
        .trim(),
      line: startLine,
      blocks: [...stack],
    });
  };
  for (let i = 0; i < css.length; i++) {
    const char = css[i];
    if (char === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      const stop = end < 0 ? css.length : end + 2;
      line += (css.slice(i, stop).match(/\n/g) ?? []).length;
      i = stop - 1;
      continue;
    }
    if (!buffer.trim()) startLine = line;
    if (char === '"' || char === "'") {
      let j = i + 1;
      while (j < css.length && css[j] !== char) j += css[j] === '\\' ? 2 : 1;
      buffer += css.slice(i, j + 1);
      i = j;
      continue;
    }
    if (char === '\n') line++;
    if (char === '{') {
      stack.push(buffer.replace(/\s+/g, ' ').trim());
      buffer = '';
    } else if (char === '}') {
      flush();
      stack.pop();
    } else if (char === ';') {
      flush();
    } else {
      buffer += char;
    }
  }
  flush();
  return result;
}

/** The `styles:` template literals of a TypeScript source, each with the line it starts on. */
export function inlineStyles(source) {
  const result = [];
  const start = /\bstyles\s*:\s*\[?\s*/g;
  let match;
  while ((match = start.exec(source))) {
    let i = match.index + match[0].length;
    while (source[i] === '`') {
      let j = i + 1;
      let css = '';
      while (j < source.length && source[j] !== '`') {
        if (source[j] === '\\') {
          css += source.slice(j, j + 2);
          j += 2;
        } else if (source[j] === '$' && source[j + 1] === '{') {
          const close = source.indexOf('}', j);
          css += ' ';
          j = close < 0 ? source.length : close + 1;
        } else {
          css += source[j++];
        }
      }
      result.push({ css, line: source.slice(0, i).split('\n').length });
      i = j + 1;
      const next = /^\s*,\s*/.exec(source.slice(i));
      if (!next) break;
      i += next[0].length;
    }
  }
  return result;
}

/** Splits a value at top-level commas. */
function list(value) {
  const parts = [];
  let depth = 0;
  let current = '';
  for (const char of value) {
    if (char === '(') depth++;
    if (char === ')') depth--;
    if (char === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
    } else current += char;
  }
  parts.push(current.trim());
  return parts;
}

/** Splits one list item at top-level spaces. */
function tokens(item) {
  return (item.match(/[^\s(]+(\([^)]*\))?/g) ?? []).map((token) => token.toLowerCase());
}

/** What is wrong with one transition shorthand item: an empty list when it follows the rules. */
function transitionItem(item) {
  const problems = [];
  const parts = tokens(item);
  const times = parts.filter((part) => TIME.test(part));
  const properties = parts.filter((part) => !TIME.test(part) && !TIMING.test(part));
  const property = properties[0] ?? 'all';
  if (!TRANSITION_PROPERTIES.has(property)) problems.push(`transitions "${property}"`);
  if (times[0] !== TRANSITION_DURATION) problems.push(`lasts ${times[0] ?? '0s'}, not 150ms`);
  if (times[1] && parseFloat(times[1]) !== 0) problems.push(`waits ${times[1]}`);
  return problems;
}

/** The names a value of `animation` or `animation-name` starts. */
function animationNames(property, value) {
  return list(value).flatMap((item) =>
    tokens(item).filter(
      (part) =>
        property === 'animation-name' ||
        (!TIME.test(part) &&
          !TIMING.test(part) &&
          !ANIMATION_KEYWORDS.has(part) &&
          !/^[\d.]+$/.test(part)),
    ),
  );
}

/** The motion problems of a stylesheet, as "line: message". */
export function motionProblems(css) {
  const problems = [];
  for (const { property, value, line, blocks } of declarations(css)) {
    if (!MOTION.test(property) || blocks.some((block) => /^@keyframes\b/.test(block))) continue;
    const plain = value.replace(/\s*!important$/i, '').toLowerCase();
    if (plain === 'none' || GLOBAL_VALUES.has(plain)) continue;
    const where = `${line}: ${property}: ${value}`;
    if (!blocks.some((block) => NO_PREFERENCE.test(block)))
      problems.push(`${where} (not inside @media (prefers-reduced-motion: no-preference))`);
    const issues = [];
    if (property === 'transition') issues.push(...list(plain).flatMap(transitionItem));
    else if (property === 'transition-property')
      issues.push(
        ...list(plain)
          .filter((name) => !TRANSITION_PROPERTIES.has(name))
          .map((name) => `transitions "${name}"`),
      );
    else if (property === 'transition-duration')
      issues.push(
        ...list(plain)
          .filter((time) => time !== TRANSITION_DURATION)
          .map((time) => `lasts ${time}, not 150ms`),
      );
    else if (property === 'transition-delay')
      issues.push(
        ...list(plain)
          .filter((time) => parseFloat(time) !== 0)
          .map((time) => `waits ${time}`),
      );
    else if (property === 'animation' || property === 'animation-name') {
      const names = animationNames(property, plain);
      if (!names.length) issues.push('names no animation');
      issues.push(
        ...names
          .filter((name) => !ANIMATIONS.has(name))
          .map((name) => `animates "${name}", only z-spin and z-skel may`),
      );
    }
    for (const issue of issues) problems.push(`${where} (${issue})`);
  }
  return problems;
}

/** Tracked files that match the git pathspecs. */
function tracked(...patterns) {
  return execFileSync('git', ['ls-files', '-z', '--', ...patterns], { cwd: ROOT, encoding: 'utf8' })
    .split('\0')
    .filter(Boolean);
}

describe('declarations', () => {
  it('keeps the blocks around a declaration, outermost first', () => {
    const css =
      '.a { color: red; }\n@media (prefers-reduced-motion: no-preference) {\n  .b { transition: color 150ms; }\n}';
    expect(declarations(css)).toEqual([
      { property: 'color', value: 'red', line: 1, blocks: ['.a'] },
      {
        property: 'transition',
        value: 'color 150ms',
        line: 3,
        blocks: ['@media (prefers-reduced-motion: no-preference)', '.b'],
      },
    ]);
  });

  it('skips comments and braces in strings', () => {
    const css = '/* .x { transition: all 1s; } */\n.a { content: "{"; animation: z-spin 1s }';
    expect(declarations(css).map((d) => d.property)).toEqual(['content', 'animation']);
    expect(declarations(css)[1]).toMatchObject({ line: 2, value: 'z-spin 1s', blocks: ['.a'] });
  });
});

describe('inlineStyles', () => {
  it('reads a single literal and an array of literals', () => {
    const source = [
      '@Component({',
      '  styles: `',
      '    :host { display: block; }',
      '  `,',
      '})',
      'class A {}',
      '@Component({ styles: [`.a { color: red; }`, `.b { transition: opacity 1s; }`] })',
      'class B {}',
    ].join('\n');
    expect(inlineStyles(source)).toEqual([
      { css: '\n    :host { display: block; }\n  ', line: 2 },
      { css: '.a { color: red; }', line: 7 },
      { css: '.b { transition: opacity 1s; }', line: 7 },
    ]);
  });

  it('ignores a styles key that holds no literal', () => {
    expect(inlineStyles('const options = { styles: { minify: true } };')).toEqual([]);
  });
});

describe('motionProblems', () => {
  const gated = (body) => `@media (prefers-reduced-motion: no-preference) { .a { ${body} } }`;

  it('accepts the rules of CLAUDE.md', () => {
    expect(
      motionProblems(gated('transition: color 150ms, background-color 150ms, border-color 150ms;')),
    ).toEqual([]);
    expect(motionProblems(gated('transition: color 150ms ease-out 0s;'))).toEqual([]);
    expect(
      motionProblems(
        gated('transition-property: color, border-color; transition-duration: 150ms;'),
      ),
    ).toEqual([]);
    expect(motionProblems(gated('animation: z-spin 0.7s linear infinite;'))).toEqual([]);
    expect(motionProblems(gated('animation: z-skel 1.2s ease-in-out infinite alternate;'))).toEqual(
      [],
    );
    expect(motionProblems('.a { transition: none; animation: none; }')).toEqual([]);
  });

  it('accepts the gate in a combined media query and around a nested rule', () => {
    const css =
      '@media (min-width: 640px) and (prefers-reduced-motion: no-preference) { .a { transition: color 150ms; } }\n' +
      '@media (prefers-reduced-motion:no-preference) { @supports (display: grid) { .b { transition: color 150ms; } } }';
    expect(motionProblems(css)).toEqual([]);
  });

  it('ignores the declarations inside @keyframes', () => {
    expect(
      motionProblems(gated('') + '@keyframes z-spin { to { transform: rotate(360deg); } }'),
    ).toEqual([]);
  });

  it('fails motion outside the reduced-motion query', () => {
    expect(motionProblems('.a { transition: color 150ms; }')).toEqual([
      '1: transition: color 150ms (not inside @media (prefers-reduced-motion: no-preference))',
    ]);
    expect(
      motionProblems('@media (prefers-reduced-motion: reduce) { .a { animation: z-spin 1s; } }'),
    ).toHaveLength(1);
    expect(
      motionProblems('@media (max-width: 640px) { .a { transition-property: color; } }'),
    ).toHaveLength(1);
  });

  it('fails other properties, other durations and delays', () => {
    expect(motionProblems(gated('transition: opacity 300ms;'))).toEqual([
      '1: transition: opacity 300ms (transitions "opacity")',
      '1: transition: opacity 300ms (lasts 300ms, not 150ms)',
    ]);
    expect(motionProblems(gated('transition: 150ms;'))).toEqual([
      '1: transition: 150ms (transitions "all")',
    ]);
    expect(motionProblems(gated('transition: box-shadow 150ms;'))).toHaveLength(1);
    expect(motionProblems(gated('transition: color 150ms 50ms;'))).toEqual([
      '1: transition: color 150ms 50ms (waits 50ms)',
    ]);
    expect(motionProblems(gated('transition-property: transform;'))).toHaveLength(1);
    expect(motionProblems(gated('transition-duration: 0.15s;'))).toHaveLength(1);
    expect(motionProblems(gated('transition-delay: 100ms;'))).toHaveLength(1);
  });

  it('fails animations other than the loading states', () => {
    expect(motionProblems(gated('animation: z-pulse 2s infinite;'))).toEqual([
      '1: animation: z-pulse 2s infinite (animates "z-pulse", only z-spin and z-skel may)',
    ]);
    expect(motionProblems(gated('animation-name: fade-in;'))).toHaveLength(1);
    expect(motionProblems(gated('animation-duration: 1s;'))).toEqual([]);
  });
});

describe('motion rules in the repository', () => {
  it('every stylesheet under projects/ follows them', () => {
    const problems = tracked('projects/**/*.css').flatMap((file) =>
      motionProblems(readFileSync(join(ROOT, file), 'utf8')).map((problem) => `${file}:${problem}`),
    );
    expect(problems).toEqual([]);
  });

  it('every inline styles: block under projects/ follows them', () => {
    const files = tracked('projects/**/*.ts').filter((file) => !file.endsWith('.spec.ts'));
    const problems = files.flatMap((file) =>
      inlineStyles(readFileSync(join(ROOT, file), 'utf8')).flatMap(({ css, line }) =>
        motionProblems(css).map((problem) => {
          const [at, ...rest] = problem.split(': ');
          return `${file}:${line + Number(at) - 1}: ${rest.join(': ')}`;
        }),
      ),
    );
    expect(problems).toEqual([]);
  });

  it('finds the library rules it guards', () => {
    const css = readFileSync(join(ROOT, 'projects/zenit-ui/src/styles/_grundlage.css'), 'utf8');
    const motion = declarations(css).filter((d) => MOTION.test(d.property));
    expect(motion.map((d) => d.property)).toEqual(['transition', 'animation']);
    expect(
      inlineStyles(
        readFileSync(
          join(ROOT, 'projects/ui-demo/src/app/pages/konfigurator/konfigurator.page.ts'),
          'utf8',
        ),
      ),
    ).toHaveLength(1);
  });
});
