// angular.json has no default project, and ui-demo and beispiel-app both have
// a `serve` target, all three projects a `build` target. A script like
// `ng serve` or `ng build --watch` without a project name therefore stops
// with "Cannot determine project for command". This spec fails when a script
// in package.json runs such a command.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const root = new URL('../', import.meta.url);
const readJson = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'));

// `ng lint` and `ng test` without a project run the target of every project
// that has it, one after the other, so they need no project name. `ng build`,
// `ng serve` and the rest pick exactly one project and stop when the choice is
// ambiguous.
const RUNS_ALL_PROJECTS = new Set(['lint', 'test']);
const COMMANDS = new Set(['build', 'serve', 'test', 'lint', 'e2e', 'extract-i18n']);

/**
 * The `ng <command>` calls of a script that name no project although more than
 * one project of `projects` (the `projects` object of angular.json) has that
 * architect target. Each problem is the shell segment as written.
 */
export function ambiguousNgCalls(script, projects) {
  const problems = [];
  for (const segment of script.split(/&&|\|\||;|\|/)) {
    const words = segment.trim().split(/\s+/);
    const ng = words.indexOf('ng');
    if (ng === -1) continue;
    const command = words[ng + 1];
    if (!COMMANDS.has(command) || RUNS_ALL_PROJECTS.has(command)) continue;
    const withTarget = Object.entries(projects)
      .filter(([, project]) => command in (project.architect ?? {}))
      .map(([name]) => name);
    if (withTarget.length <= 1) continue;
    const named = words.slice(ng + 2).some((word) => withTarget.includes(word));
    if (!named) problems.push(segment.trim());
  }
  return problems;
}

describe('ambiguousNgCalls', () => {
  const projects = {
    lib: { architect: { build: {}, test: {}, lint: {} } },
    app: { architect: { build: {}, serve: {}, lint: {} } },
    other: { architect: { build: {}, serve: {}, test: {} } },
  };

  it('reports build and serve without a project', () => {
    expect(ambiguousNgCalls('ng serve', projects)).toEqual(['ng serve']);
    expect(ambiguousNgCalls('ng build --watch --configuration development', projects)).toEqual([
      'ng build --watch --configuration development',
    ]);
    expect(ambiguousNgCalls('npm run x && npx ng serve --port 4300', projects)).toEqual([
      'npx ng serve --port 4300',
    ]);
  });

  it('accepts a project name anywhere after the command', () => {
    expect(ambiguousNgCalls('ng serve app', projects)).toEqual([]);
    expect(ambiguousNgCalls('ng build --watch lib --configuration development', projects)).toEqual(
      [],
    );
  });

  it('does not count an option value as a project', () => {
    expect(ambiguousNgCalls('ng build --configuration development', projects)).toHaveLength(1);
  });

  it('leaves lint, test, ng run and unique targets alone', () => {
    expect(ambiguousNgCalls('ng lint && ng test --watch=false', projects)).toEqual([]);
    expect(ambiguousNgCalls('ng run other:serve', projects)).toEqual([]);
    expect(ambiguousNgCalls('ng build', { lib: { architect: { build: {} } } })).toEqual([]);
  });
});

describe('package.json scripts', () => {
  const { projects } = readJson('angular.json');
  const { scripts } = readJson('package.json');

  it('name a project for every ng command that needs one', () => {
    const problems = Object.entries(scripts).flatMap(([name, script]) =>
      ambiguousNgCalls(script, projects).map((segment) => `${name}: ${segment}`),
    );
    expect(problems).toEqual([]);
  });

  it('start the demo application and watch the library', () => {
    expect(scripts.start).toBe('ng serve ui-demo');
    expect(scripts.watch).toBe('ng build zenit-ui --watch --configuration development');
  });
});
