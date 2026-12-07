// CONTRIBUTING.md lists the steps of `npm run check` in one paragraph. This
// spec keeps that paragraph in step with `scripts.check` in package.json.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const root = new URL('../', import.meta.url);
const scripts = JSON.parse(readFileSync(new URL('package.json', root), 'utf8')).scripts;
const contributing = readFileSync(new URL('CONTRIBUTING.md', root), 'utf8');

const steps = scripts.check.split('&&').map((step) => step.trim());
// The list is the first sentence of the paragraph, up to "in this order.".
const paragraph = contributing
  .split('\n')
  .find((line) => line.startsWith('`npm run check` runs '))
  ?.split(', in this order.')[0];

describe('CONTRIBUTING.md and scripts.check', () => {
  it('has the paragraph that lists the steps', () => {
    expect(paragraph).toBeDefined();
    expect(paragraph).not.toContain('. ');
  });

  it('names every npm script of scripts.check in the same order', () => {
    const fromCheck = steps
      .map((step) => /^npm run ([\w:-]+)$/.exec(step)?.[1])
      .filter((name) => name !== undefined);
    const listed = [...paragraph.matchAll(/`([\w:-]+)`/g)]
      .map((match) => match[1])
      .filter((name) => name in scripts);
    expect(listed).toEqual(fromCheck);
  });

  it('mentions the application builds and unit tests that scripts.check runs', () => {
    expect(steps).toEqual(
      expect.arrayContaining([
        'ng build ui-demo',
        'ng build beispiel-app',
        'ng test zenit-ui --watch=false',
        'ng test beispiel-app --watch=false',
      ]),
    );
    const otherSteps = steps.filter((step) => !/^npm run /.test(step));
    expect(otherSteps).toHaveLength(4);
    expect(paragraph).toContain('both application builds');
    expect(paragraph).toContain('the unit tests of `zenit-ui` and of `beispiel-app`');
  });
});

describe('scripts["test:tools"]', () => {
  // A bare `vitest run tools` treats `tools` as a file-name filter and also
  // collects tools/*.spec.mjs inside the git-ignored agent worktrees
  // (.claude/worktrees/, .worktrees/), so stale copies ran next to the real
  // specs. `--dir tools` makes tools/ the only root.
  it('scopes vitest to tools/ with --dir', () => {
    expect(scripts['test:tools']).toBe('vitest run --dir tools');
  });
});
