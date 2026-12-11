import Link from 'next/link';
import { PRODUCT_DOCS } from '@/lib/docs/catalog.ts';

export function ProductTabs({ current }: { current?: string }) {
  return (
    <nav className="no-print flex flex-wrap gap-1.5" aria-label="Product documents">
      {PRODUCT_DOCS.map((d) => (
        <Link key={d.slug} href={`/product/${d.slug}`} aria-current={current === d.slug ? 'page' : undefined}
          className={`chip ${current === d.slug ? 'bg-brand text-white' : 'border border-rule bg-white hover:bg-canvas'}`}>
          {d.title}
        </Link>
      ))}
    </nav>
  );
}
