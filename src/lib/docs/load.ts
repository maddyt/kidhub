import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { ProductDoc } from './catalog.ts';
import { renderDoc } from './render.ts';

/** Reads a doc from the deployed copy of docs/ (bundled via outputFileTracingIncludes in next.config). */
export async function loadDoc(doc: ProductDoc) {
  const markdown = await readFile(path.join(process.cwd(), 'docs', doc.file), 'utf8');
  return renderDoc(markdown);
}

/** The commit this deployment was built from, so readers know which version they're looking at. */
export function deployedCommit(): { sha: string; url: string } | null {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA;
  if (!sha) return null;
  const repo = `https://github.com/${process.env.VERCEL_GIT_REPO_OWNER ?? 'maddyt'}/${process.env.VERCEL_GIT_REPO_SLUG ?? 'kidhub'}`;
  return { sha: sha.slice(0, 7), url: `${repo}/commit/${sha}` };
}
