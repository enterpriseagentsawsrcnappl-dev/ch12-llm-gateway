// Helpers for tests that check the UI text against the real repository files.
// `npm test` runs in ui/, so the repository root is one level up.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const REPO_ROOT = resolve(process.cwd(), '..');

export function repoFile(relPath: string): string {
  return readFileSync(resolve(REPO_ROOT, relPath), 'utf8');
}

export function repoFileExists(relPath: string): boolean {
  return existsSync(resolve(REPO_ROOT, relPath));
}

/** Collapses runs of whitespace so an excerpt matches regardless of indentation or padding. */
export function squash(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}
