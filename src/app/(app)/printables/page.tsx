import Link from 'next/link';
import { requireStaff } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { loadRoom } from '@/lib/montessori/classroom.ts';
import { PRINTABLES } from '@/components/print/Sheets.tsx';
import { PageHeader } from '@/components/ui.tsx';

export const metadata = { title: 'Printables' };

/** Printable sheets filled from the school's records, or blank (PRD F16). */
export default async function PrintablesPage({ searchParams }: { searchParams: Promise<{ classroom?: string }> }) {
  const ctx = await requireStaff();
  const sp = await searchParams;
  const supabase = await supabaseServer();
  const { rooms, room, children } = await loadRoom(supabase, ctx.school.id, ctx.school.org_id, sp.classroom);
  const q = room ? `classroom=${room.id}` : '';
  return (
    <div className="space-y-5">
      <PageHeader title="Printables" subtitle="Sheets for the classroom wall, the binder or a conference. Open one, then print it or save it as a PDF." />
      {rooms.length > 1 && (
        <nav className="flex flex-wrap gap-2">{rooms.map((r) => (
          <Link key={r.id} href={`/printables?classroom=${r.id}`} className={`chip ${r.id === room?.id ? 'bg-brand text-white' : 'bg-rule text-muted'}`}>{r.name}</Link>
        ))}</nav>
      )}
      <div className="grid gap-4 sm:grid-cols-2">{Object.entries(PRINTABLES).map(([k, p]) => (
        <section key={k} className="card space-y-2">
          <h2 className="h2">{p.title}</h2>
          <p className="muted text-sm">{p.blurb}</p>
          {k === 'conference' ? (
            <form action={`/print/conference`} className="flex flex-wrap items-center gap-2">
              {room && <input type="hidden" name="classroom" value={room.id} />}
              <select name="child" className="input w-auto">{children.map((c) => <option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>)}</select>
              <button className="btn-primary btn-sm">Open</button>
              <Link href={`/print/conference?${q}&blank=1`} className="text-sm text-brand underline">Blank</Link>
            </form>
          ) : (
            <div className="flex gap-3 text-sm">
              <Link href={`/print/${k}?${q}`} className="btn-primary btn-sm">Filled in</Link>
              <Link href={`/print/${k}?${q}&blank=1`} className="btn-secondary btn-sm">Blank with names</Link>
            </div>
          )}
        </section>
      ))}</div>
      <p className="muted text-sm">Blank versions anyone can use, without an account, are at <Link href="/templates" className="text-brand underline">/templates</Link>.</p>
    </div>
  );
}
