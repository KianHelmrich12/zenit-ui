/**
 * The one Node global the specs and Playwright configs read. Declared here
 * because the workspace has no @types/node; `tsconfig.e2e.json` sets `types: []`.
 */
declare const process: { env: Record<string, string | undefined> };
