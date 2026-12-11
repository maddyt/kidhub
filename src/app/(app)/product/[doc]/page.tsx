import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/context.ts';
import { canViewProductDocs } from '@/lib/docs/access.ts';
import { docBySlug, REPO_BLOB_URL } from '@/lib/docs/catalog.ts';
import { deployedCommit, loadDoc } from '@/lib/docs/load.ts';
import { ProductTabs } from '../ProductTabs.tsx';

export async function generateMetadata({ params }: { params: Promise<{ doc: string }> }) {
  return { title: docBySlug((await params).doc)?.title ?? 'Product' };
}

export default async function ProductDocPage({ params }: { params: Promise<{ doc: string }> }) {
  const ctx = await requireUser();
  if (!canViewProductDocs(ctx)) notFound();
  const doc = docBySlug((await params).doc);
  if (!doc) notFound();
  const { html, toc } = await loadDoc(doc);
  const commit = deployedCommit();

  return (
    <div className="space-y-4">
      <ProductTabs current={doc.slug} />
      <p className="muted text-xs">
        From <a href={`${REPO_BLOB_URL}docs/${doc.file}`} target="_blank" rel="noopener noreferrer" className="underline">docs/{doc.file}</a> on GitHub
        {commit ? <> at commit <a href={commit.url} target="_blank" rel="noopener noreferrer" className="underline">{commit.sha}</a></> : null}.
        Edit it there; this page updates on the next deploy.
      </p>
      <div className="flex gap-8">
        {toc.length > 2 && (
          <nav className="no-print sticky top-6 hidden max-h-[85vh] w-56 shrink-0 self-start overflow-y-auto text-sm xl:block" aria-label="On this page">
            <div className="label">On this page</div>
            <ul className="space-y-1">
              {toc.map((t) => <li key={t.id}><a href={`#${t.id}`} className="text-muted hover:text-ink hover:underline">{t.text}</a></li>)}
            </ul>
          </nav>
        )}
        {/* Rendered from our own repository's Markdown; raw HTML in the source is escaped by the renderer. */}
        <article className="doc card min-w-0 flex-1" dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    </div>
  );
}
