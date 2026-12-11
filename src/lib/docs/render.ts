// Renders the repository's Markdown docs for the portal, keeping GitHub's heading anchors so the
// cross-links written for GitHub keep working here.
import { Marked, type Tokens } from 'marked';
import { docByFile, REPO_BLOB_URL } from './catalog.ts';

export interface RenderedDoc { html: string; toc: { id: string; text: string }[] }

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Plain text of a heading, as GitHub sees it (formatting and link targets removed). */
function headingText(raw: string): string {
  return raw.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`~]/g, '').trim();
}

/** GitHub's anchor slug: lowercase, punctuation dropped, spaces to hyphens. */
export function githubSlug(text: string): string {
  return headingText(text).toLowerCase().replace(/[^\p{L}\p{N}\- _]/gu, '').replace(/ /g, '-');
}

/**
 * Where a link in a doc should point inside the portal: other portal docs → /product/<slug>,
 * same-page anchors unchanged, other repository files → GitHub, external links unchanged.
 */
export function rewriteHref(href: string): { href: string; external: boolean } {
  if (/^(https?:|mailto:)/i.test(href)) return { href, external: !href.startsWith('mailto:') };
  if (href.startsWith('#')) return { href, external: false };
  const [path, anchor] = href.split('#');
  const doc = docByFile(path.split('/').pop() ?? '');
  if (doc && !path.includes('..')) return { href: `/product/${doc.slug}${anchor ? `#${anchor}` : ''}`, external: false };
  const repoPath = path.startsWith('../') ? path.slice(3) : `docs/${path}`;
  return { href: `${REPO_BLOB_URL}${repoPath}${anchor ? `#${anchor}` : ''}`, external: true };
}

export function renderDoc(markdown: string): RenderedDoc {
  const toc: RenderedDoc['toc'] = [];
  const used = new Map<string, number>();
  const marked = new Marked({
    gfm: true,
    renderer: {
      heading(this: { parser: { parseInline: (t: Tokens.Generic[]) => string } }, { tokens, depth, text }: Tokens.Heading) {
        let id = githubSlug(text);
        const n = used.get(id) ?? 0;
        used.set(id, n + 1);
        if (n) id = `${id}-${n}`;
        if (depth === 2) toc.push({ id, text: headingText(text) });
        return `<h${depth} id="${id}">${this.parser.parseInline(tokens)}</h${depth}>\n`;
      },
      link(this: { parser: { parseInline: (t: Tokens.Generic[]) => string } }, { href, title, tokens }: Tokens.Link) {
        const { href: to, external } = rewriteHref(href);
        const attrs = external ? ' target="_blank" rel="noopener noreferrer"' : '';
        return `<a href="${escapeHtml(to)}"${title ? ` title="${escapeHtml(title)}"` : ''}${attrs}>${this.parser.parseInline(tokens)}</a>`;
      },
      // The docs are plain Markdown; show any raw HTML as text rather than rendering it.
      html({ text }: Tokens.HTML | Tokens.Tag) {
        return escapeHtml(text);
      },
    },
  });
  const html = (marked.parse(markdown, { async: false }) as string)
    .replace(/<table>/g, '<div class="doc-table"><table>').replace(/<\/table>/g, '</table></div>');
  return { html, toc };
}
