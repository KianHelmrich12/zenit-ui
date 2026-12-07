import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { statsFile } from './bundle-report.mjs';

describe('statsFile', () => {
  let ws;
  beforeEach(() => {
    ws = mkdtempSync(join(tmpdir(), 'bundle-report-'));
    mkdirSync(join(ws, 'dist', 'p0'), { recursive: true });
  });
  afterEach(() => rmSync(ws, { recursive: true, force: true }));

  it('reads browser-stats.json, which the Angular 22 application builder writes', () => {
    writeFileSync(join(ws, 'dist', 'p0', 'browser-stats.json'), '{}');
    expect(statsFile(ws, 'p0')).toBe(join(ws, 'dist', 'p0', 'browser-stats.json'));
  });

  it('prefers browser-stats.json over stats.json', () => {
    writeFileSync(join(ws, 'dist', 'p0', 'browser-stats.json'), '{}');
    writeFileSync(join(ws, 'dist', 'p0', 'stats.json'), '{}');
    expect(statsFile(ws, 'p0')).toBe(join(ws, 'dist', 'p0', 'browser-stats.json'));
  });

  it('falls back to stats.json of older builders', () => {
    writeFileSync(join(ws, 'dist', 'p0', 'stats.json'), '{}');
    expect(statsFile(ws, 'p0')).toBe(join(ws, 'dist', 'p0', 'stats.json'));
  });

  it('names both files when neither exists', () => {
    expect(() => statsFile(ws, 'p0')).toThrow(/browser-stats\.json.*stats\.json/);
  });
});
