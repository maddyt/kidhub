import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/context.ts';
import { canViewProductDocs } from '@/lib/docs/access.ts';
import { PRODUCT_DOCS } from '@/lib/docs/catalog.ts';
import { deployedCommit } from '@/lib/docs/load.ts';
import { PageHeader } from '@/components/ui.tsx';

export const metadata = { title: 'Product & roadmap' };

export default async function ProductIndex() {
  const ctx = await requireUser();
  if (!canViewProductDocs(ctx)) notFound();
  const commit = deployedCommit();
  return (
    <div className="max-w-4xl space-y-5">
      <PageHeader title="Product & roadmap"
        subtitle="How KidHub compares with other Montessori software, and what we’re building next." />
      <ul className="grid gap-3 sm:grid-cols-2">
        {PRODUCT_DOCS.map((d) => (
          <li key={d.slug}>
            <Link href={`/product/${d.slug}`} className="card block h-full hover:border-brand">
              <div className="font-semibold">{d.title}</div>
              <p className="muted mt-1">{d.summary}</p>
            </Link>
          </li>
        ))}
      </ul>
      <p className="muted text-xs">
        These pages are generated from the <code>docs/</code> folder in GitHub, so they always match the repository
        {commit ? <> (this deployment: <a href={commit.url} target="_blank" rel="noopener noreferrer" className="underline">{commit.sha}</a>)</> : null}.
        To change them, edit the file in GitHub; the portal updates on the next deploy.
      </p>
    </div>
  );
}
