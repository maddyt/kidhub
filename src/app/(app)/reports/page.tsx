import Link from 'next/link';
import { requireMontessori } from '@/lib/montessori/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { loadRoom, kidLabel } from '@/lib/montessori/classroom.ts';
import { isMissingSchema } from '@/lib/montessori/data.ts';
import { REPORTS_NOTE, loadTemplates } from '@/lib/montessori/reports.ts';
import { defaultTerms, STATUS_LABEL, STATUS_TONE, REPORT_STATUSES, type ReportStatus } from '@/lib/domain/reports.ts';
import { dayIn, formatDate } from '@/lib/domain/time.ts';
import { PageHeader, Notice, Empty, Badge, Field } from '@/components/ui.tsx';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { startReport, startRoomReports } from './actions.ts';

export const metadata = { title: 'Progress reports' };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requireMontessori();
  const sp = await searchParams;
  const supabase = await supabaseServer();
  const today = dayIn(ctx.school.timezone);
  const { rooms, room, children } = await loadRoom(supabase, ctx.school.id, ctx.school.org_id, sp.classroom);
  const all = await supabase.from('progress_reports').select('id, child_id, title, period_start, period_end, status, version, previous_id, updated_at')
    .eq('school_id', ctx.school.id).order('period_end', { ascending: false });
  if (all.error) return (<div><PageHeader title="Progress reports" /><Notice tone="amber">{isMissingSchema(all.error) ? REPORTS_NOTE : all.error.message}</Notice></div>);

  // Periods: the school year's fall and spring, plus any titles already used.
  const terms = defaultTerms(today);
  for (const r of all.data ?? []) if (!terms.some((t) => t.title === r.title)) terms.push({ title: r.title, start: r.period_start, end: r.period_end });
  const current = terms.find((t) => t.title === sp.term) ?? terms.find((t) => today >= t.start && today <= t.end) ?? terms[0];
  const inTerm = (all.data ?? []).filter((r) => r.title === current.title);
  // Newest version per child (a correction replaces the published one).
  const byChild = new Map<string, (typeof inTerm)[number]>();
  for (const r of inTerm) { const cur = byChild.get(r.child_id); if (!cur || r.version > cur.version) byChild.set(r.child_id, r); }
  const { templates } = await loadTemplates(supabase, ctx.school.org_id, room?.program_level ?? undefined);
  const active = templates.filter((t) => !t.archived);
  const qs = (p: Record<string, string | undefined>) => '?' + new URLSearchParams(Object.entries({ classroom: room?.id, term: current.title, ...p }).filter(([, v]) => v) as [string, string][]).toString();

  // Completion by classroom (F7.7), for the head of school.
  const { data: allKids } = ctx.isAdmin ? await supabase.from('children').select('id, classroom_id').eq('school_id', ctx.school.id).eq('status', 'enrolled') : { data: [] as any[] };
  const latestByChild = new Map<string, ReportStatus>();
  for (const r of inTerm) { const prev = inTerm.find((x) => x.child_id === r.child_id && x.version > r.version); if (!prev) latestByChild.set(r.child_id, r.status as ReportStatus); }

  return (
    <div className="space-y-5">
      <PageHeader title="Progress reports" subtitle={`${current.title} · ${formatDate(current.start)} – ${formatDate(current.end)}`}
        actions={ctx.isAdmin ? <Link href="/reports/templates" className="btn-secondary btn-sm">Report templates</Link> : undefined} />

      <nav className="flex flex-wrap items-center gap-2" aria-label="Reporting period">
        <span className="label mb-0">Period</span>
        {terms.map((t) => (
          <Link key={t.title} href={qs({ term: t.title })} aria-current={t.title === current.title ? 'page' : undefined}
            className={`chip ${t.title === current.title ? 'bg-brand text-white' : 'bg-rule text-muted'}`}>{t.title}</Link>
        ))}
      </nav>
      {rooms.length > 1 && (
        <nav className="flex flex-wrap items-center gap-2" aria-label={ctx.m.roomTerm}>
          <span className="label mb-0">{ctx.m.roomTerm}</span>
          {rooms.map((r) => (
            <Link key={r.id} href={qs({ classroom: r.id })} aria-current={r.id === room?.id ? 'page' : undefined}
              className={`chip ${r.id === room?.id ? 'bg-brand text-white' : 'bg-rule text-muted'}`}>{r.name}</Link>
          ))}
        </nav>
      )}

      {ctx.isAdmin && rooms.length > 0 && (
        <section className="card overflow-x-auto">
          <h2 className="h2 mb-2">Where reports stand</h2>
          <table className="table">
            <thead><tr><th>{ctx.m.roomTerm}</th><th>Children</th>{REPORT_STATUSES.map((s) => <th key={s}>{STATUS_LABEL[s]}</th>)}<th>Not started</th></tr></thead>
            <tbody>{rooms.map((r) => {
              const ids = (allKids ?? []).filter((k: any) => k.classroom_id === r.id).map((k: any) => k.id as string);
              const count = (s: ReportStatus) => ids.filter((id) => latestByChild.get(id) === s).length;
              const started = ids.filter((id) => latestByChild.has(id)).length;
              return (
                <tr key={r.id}><td><Link href={qs({ classroom: r.id })} className="underline">{r.name}</Link></td><td>{ids.length}</td>
                  {REPORT_STATUSES.map((s) => <td key={s}>{count(s) || <span className="text-muted">0</span>}</td>)}
                  <td>{ids.length - started || <span className="text-muted">0</span>}</td></tr>
              );
            })}</tbody>
          </table>
        </section>
      )}

      <section className="card">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="h2">{room?.name ?? ctx.school.name}</h2>
          {room && children.some((c) => !byChild.has(c.id)) && (
            <ActionForm action={startRoomReports} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="classroom_id" value={room.id} /><input type="hidden" name="title" value={current.title} />
              <input type="hidden" name="period_start" value={current.start} /><input type="hidden" name="period_end" value={current.end} />
              {active.length > 1 && <select name="template_id" className="input w-48 py-1.5 text-sm" aria-label="Template">{active.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>}
              <SubmitButton className="btn-secondary btn-sm" pendingText="Starting…">Start reports for everyone</SubmitButton>
            </ActionForm>
          )}
        </div>
        {children.length === 0 ? <Empty>No children here.</Empty> : (
          <ul className="divide-y divide-rule">{children.map((c) => {
            const r = byChild.get(c.id);
            return (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="font-medium">{kidLabel(c)}</span>
                {r ? (
                  <span className="flex items-center gap-2">
                    <Badge tone={STATUS_TONE[r.status as ReportStatus]}>{STATUS_LABEL[r.status as ReportStatus]}</Badge>
                    {r.version > 1 && <span className="muted text-xs">v{r.version}</span>}
                    <Link href={`/reports/${r.id}`} className="btn-secondary btn-sm">{r.status === 'published' ? 'View' : 'Open'}</Link>
                  </span>
                ) : (
                  <ActionForm action={startReport} className="flex items-center gap-2">
                    <input type="hidden" name="child_id" value={c.id} /><input type="hidden" name="title" value={current.title} />
                    <input type="hidden" name="period_start" value={current.start} /><input type="hidden" name="period_end" value={current.end} />
                    <SubmitButton className="btn-secondary btn-sm" pendingText="Starting…">Start report</SubmitButton>
                  </ActionForm>
                )}
              </li>
            );
          })}</ul>
        )}
      </section>

      <details className="card">
        <summary className="cursor-pointer font-medium">A different reporting period</summary>
        <p className="muted my-2 text-sm">Start a report for any dates, e.g. a mid-year update or a transition report.</p>
        <ActionForm action={startReport} className="grid gap-3 sm:grid-cols-4">
          <Field label="Child"><select name="child_id" required className="input">{children.map((c) => <option key={c.id} value={c.id}>{kidLabel(c)}</option>)}</select></Field>
          <Field label="Title"><input name="title" required maxLength={120} className="input" placeholder="Transition report" /></Field>
          <Field label="From"><input name="period_start" type="date" required className="input" defaultValue={current.start} /></Field>
          <Field label="To"><input name="period_end" type="date" required className="input" defaultValue={current.end} /></Field>
          {active.length > 0 && <Field label="Template" className="sm:col-span-2"><select name="template_id" className="input">{active.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>}
          <div className="sm:col-span-4"><SubmitButton>Start report</SubmitButton></div>
        </ActionForm>
      </details>
      {active.length === 0 && (
        <p className="muted text-sm">No report template for this level yet, so reports use one section per curriculum area plus social and emotional growth.{ctx.isAdmin && <> <Link href="/reports/templates" className="underline">Set up a template</Link>.</>}</p>
      )}
    </div>
  );
}
