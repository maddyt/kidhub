import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireStaff } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { childSummaries, sharedObservations } from '@/lib/montessori/reports.ts';
import { resolveSettings } from '@/lib/domain/montessori.ts';
import { STATUS_LABEL, STATUS_TONE, type ReportStatus } from '@/lib/domain/reports.ts';
import { addDays, dayIn, formatDate, formatDateTime, formatTime } from '@/lib/domain/time.ts';
import { PageHeader, Badge, Field } from '@/components/ui.tsx';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { saveNotes, saveSummary, releaseSlot } from '../actions.ts';

export const metadata = { title: 'Conference' };

/** One booked conference (PRD F8.3): a prep packet, private notes and a summary the family can see once shared. */
export default async function ConferencePage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireStaff();
  const { id } = await params;
  const supabase = await supabaseServer();
  const tz = ctx.school.timezone;
  const { data: slot } = await supabase.from('conference_slots').select('*').eq('id', id).eq('school_id', ctx.school.id).maybeSingle();
  if (!slot || !slot.child_id) notFound();
  const today = dayIn(tz);
  const since = addDays(today, -120);
  const m = resolveSettings(ctx.school.program_type, ctx.school.montessori);
  const [{ data: child }, { data: notes }, { data: summary }, { data: reports }, { data: home }, obs, work] = await Promise.all([
    supabase.from('children').select('first_name, last_name').eq('id', slot.child_id).single(),
    supabase.from('conference_notes').select('notes, updated_at').eq('slot_id', id).maybeSingle(),
    supabase.from('conference_summaries').select('summary, next_steps, shared, updated_at').eq('slot_id', id).maybeSingle(),
    supabase.from('progress_reports').select('id, title, status, version, period_end').eq('child_id', slot.child_id).order('period_end', { ascending: false }).order('version', { ascending: false }).limit(3),
    supabase.from('home_notes').select('id, body, created_at').eq('child_id', slot.child_id).order('created_at', { ascending: false }).limit(5),
    sharedObservations(supabase, slot.child_id, since, today),
    m.enabled ? childSummaries(supabase, ctx.school.org_id, slot.child_id, since, today) : Promise.resolve(new Map()),
  ]);
  const name = child ? `${child.first_name} ${child.last_name}` : 'Child';
  const past = new Date(slot.starts_at).getTime() < Date.now();

  return (
    <div className="space-y-5">
      <PageHeader title={`Conference: ${name}`} subtitle={`${formatDate(dayIn(tz, new Date(slot.starts_at)))} · ${formatTime(slot.starts_at, tz)} · ${slot.minutes} min${slot.location ? ` · ${slot.location}` : ''}`}
        actions={<span className="flex gap-2"><Link href={`/children/${slot.child_id}`} className="btn-secondary btn-sm">Child profile</Link><Link href="/conferences" className="btn-secondary btn-sm">All conferences</Link></span>} />

      <section className="card space-y-2">
        <h2 className="h2">The family’s questions</h2>
        {slot.family_questions ? <p className="whitespace-pre-line">{slot.family_questions}</p> : <p className="muted text-sm">None sent yet.</p>}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card space-y-2">
          <h2 className="h2">Reports</h2>
          {(reports ?? []).length === 0 ? <p className="muted text-sm">No progress reports yet.</p> : (
            <ul className="space-y-1 text-sm">{(reports ?? []).map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2"><Link href={`/reports/${r.id}`} className="underline">{r.title}{r.version > 1 ? ` (v${r.version})` : ''}</Link>
                <Badge tone={STATUS_TONE[r.status as ReportStatus]}>{STATUS_LABEL[r.status as ReportStatus]}</Badge></li>
            ))}</ul>
          )}
          <a href={`/api/portfolio/${slot.child_id}?from=${since}&to=${today}`} className="btn-secondary btn-sm inline-flex">Portfolio PDF (last 4 months)</a>
        </section>
        {work.size > 0 && (
          <section className="card space-y-2">
            <h2 className="h2">Work in the last 4 months</h2>
            {[...work].map(([area, s]) => (
              <div key={area} className="text-sm"><div className="font-medium">{area}</div>
                {s.mastered.length > 0 && <div className="muted">{m.labels.mastered}: {s.mastered.join(', ')}</div>}
                {s.practicing.length > 0 && <div className="muted">{m.labels.practicing}: {s.practicing.join(', ')}</div>}
                {s.presented.length > 0 && <div className="muted">{m.labels.presented}: {s.presented.join(', ')}</div>}
              </div>
            ))}
          </section>
        )}
        {obs.length > 0 && (
          <section className="card space-y-2">
            <h2 className="h2">Shared observations</h2>
            <ul className="space-y-2 text-sm">{obs.slice(0, 5).map((o) => <li key={o.id}><span className="muted text-xs">{formatDate(o.observed_at.slice(0, 10))}</span><p>{o.body}</p></li>)}</ul>
          </section>
        )}
        {(home ?? []).length > 0 && (
          <section className="card space-y-2">
            <h2 className="h2">From home</h2>
            <ul className="space-y-2 text-sm">{(home ?? []).map((n) => <li key={n.id}><span className="muted text-xs">{formatDateTime(n.created_at, tz)}</span><p>{n.body}</p></li>)}</ul>
          </section>
        )}
      </div>

      <section className="card space-y-2">
        <h2 className="h2">Private notes</h2>
        <p className="muted text-sm">For the team only. Families never see these.</p>
        <ActionForm action={saveNotes} className="space-y-2">
          <input type="hidden" name="id" value={id} />
          <textarea name="notes" rows={6} maxLength={10000} defaultValue={notes?.notes ?? ''} className="input" aria-label="Private notes" />
          <SubmitButton className="btn-secondary">Save notes</SubmitButton>
        </ActionForm>
      </section>

      <section className="card space-y-2">
        <h2 className="h2">Summary for the family</h2>
        <p className="muted text-sm">What you talked about and agreed next steps. The family sees it once you tick “Share”.</p>
        <ActionForm action={saveSummary} className="space-y-3">
          <input type="hidden" name="id" value={id} />
          <Field label="What we talked about"><textarea name="summary" rows={4} maxLength={5000} defaultValue={summary?.summary ?? ''} className="input" /></Field>
          <Field label="Next steps"><textarea name="next_steps" rows={3} maxLength={3000} defaultValue={summary?.next_steps ?? ''} className="input" /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="shared" defaultChecked={summary?.shared ?? false} /> Share with the family</label>
          <SubmitButton>Save summary</SubmitButton>
        </ActionForm>
      </section>

      {!past && (
        <form action={releaseSlot}><input type="hidden" name="id" value={id} />
          <SubmitButton className="btn-secondary btn-sm" pendingText="…">Cancel this booking (frees the time)</SubmitButton></form>
      )}
    </div>
  );
}
