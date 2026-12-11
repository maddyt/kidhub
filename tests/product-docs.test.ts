import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderDoc, githubSlug, rewriteHref } from '../src/lib/docs/render.ts';
import { PRODUCT_DOCS } from '../src/lib/docs/catalog.ts';
import { canViewProductDocs } from '../src/lib/docs/access.ts';

test('heading anchors match GitHub', () => {
  assert.equal(githubSlug('4. Competitive parity'), '4-competitive-parity');
  assert.equal(githubSlug('F9. Family journal (home connection)'), 'f9-family-journal-home-connection');
  assert.equal(githubSlug('5.1 Must-haves to be considered at all (Montessori sale)'), '51-must-haves-to-be-considered-at-all-montessori-sale');
  assert.equal(githubSlug('**Bold** and `code` [link](x.md)'), 'bold-and-code-link');
});

test('links: portal docs stay in the portal, other files go to GitHub, external links open a new tab', () => {
  assert.deepEqual(rewriteHref('COMPETITIVE.md#8-sources'), { href: '/product/competitive#8-sources', external: false });
  assert.deepEqual(rewriteHref('#f2-curriculum-library'), { href: '#f2-curriculum-library', external: false });
  assert.match(rewriteHref('PACKET-GENERATOR.md').href, /\/blob\/main\/docs\/PACKET-GENERATOR\.md$/);
  assert.match(rewriteHref('../README.md').href, /\/blob\/main\/README\.md$/);
  assert.equal(rewriteHref('https://msphere.biz/pricing').external, true);
});

test('raw HTML in a doc is shown as text, not rendered', () => {
  const { html } = renderDoc('Hello <script>alert(1)</script>\n\n<img src=x onerror=alert(1)>');
  assert.ok(!html.includes('<script>') && !html.includes('<img'), html);
});

test('tables are wrapped for horizontal scrolling and the TOC lists h2 sections', () => {
  const { html, toc } = renderDoc('# T\n\n## One\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n## Two\n');
  assert.match(html, /<div class="doc-table"><table>/);
  assert.deepEqual(toc.map((t) => t.id), ['one', 'two']);
});

test('every portal doc renders, and every link between portal docs lands on a real heading', () => {
  const rendered = new Map(PRODUCT_DOCS.map((d) => [d.slug, renderDoc(readFileSync(`docs/${d.file}`, 'utf8')).html]));
  const ids = new Map([...rendered].map(([slug, html]) => [slug, new Set([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]))]));
  const broken: string[] = [];
  for (const [slug, html] of rendered) {
    for (const [, href] of html.matchAll(/href="([^"]+)"/g)) {
      const m = /^(?:\/product\/([^#]+))?#(.+)$/.exec(href);
      if (!m) continue;
      const target = m[1] ?? slug;
      if (!ids.get(target)?.has(m[2])) broken.push(`${slug} → ${href}`);
    }
  }
  assert.deepEqual(broken, []);
});

test('only the demo owner and listed emails can see product docs', () => {
  const prev = { demo: process.env.NEXT_PUBLIC_DEMO_MODE, viewers: process.env.PRODUCT_DOCS_VIEWERS };
  process.env.NEXT_PUBLIC_DEMO_MODE = 'true';
  process.env.PRODUCT_DOCS_VIEWERS = 'Friend@School.org, me@example.com';
  assert.equal(canViewProductDocs({ email: 'owner.demo@example.com', role: 'owner' }), true);
  assert.equal(canViewProductDocs({ email: 'director.demo@example.com', role: 'director' }), false);
  assert.equal(canViewProductDocs({ email: 'someone@otherschool.org', role: 'owner' }), false, 'other schools’ owners never see it');
  assert.equal(canViewProductDocs({ email: 'friend@school.org', role: 'director' }), true);
  process.env.NEXT_PUBLIC_DEMO_MODE = 'false';
  assert.equal(canViewProductDocs({ email: 'owner.demo@example.com', role: 'owner' }), false, 'demo off: demo owner loses access');
  process.env.NEXT_PUBLIC_DEMO_MODE = prev.demo; process.env.PRODUCT_DOCS_VIEWERS = prev.viewers;
  if (prev.demo === undefined) delete process.env.NEXT_PUBLIC_DEMO_MODE;
  if (prev.viewers === undefined) delete process.env.PRODUCT_DOCS_VIEWERS;
});
