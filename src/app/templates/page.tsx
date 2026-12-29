import Link from 'next/link';
import { PRINTABLES } from '@/components/print/Sheets.tsx';

export const metadata = { title: 'Free printable templates' };

/** Blank printable templates anyone can use, no account needed (PRD F16.3). */
export default function TemplatesPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-6">
      <h1 className="h1">Free printable classroom templates</h1>
      <p className="muted">Blank sheets for Montessori and early-childhood classrooms. Print them, or save them as PDF. In KidHub they fill themselves in from your records.</p>
      <ul className="space-y-3">{Object.entries(PRINTABLES).map(([k, p]) => (
        <li key={k} className="card"><Link href={`/templates/${k}`} className="font-medium text-brand underline">{p.title}</Link><p className="muted text-sm">{p.blurb}</p></li>
      ))}</ul>
    </main>
  );
}
