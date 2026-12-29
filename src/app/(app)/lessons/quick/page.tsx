import Link from 'next/link';
import { requireMontessori } from '@/lib/montessori/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { loadCurriculum, schoolLevels, MIGRATION_NOTE, type RecordRow } from '@/lib/montessori/data.ts';
import { loadRoom, kidLabel } from '@/lib/montessori/classroom.ts';
import { dayIn, mondayOf } from '@/lib/domain/time.ts';
import { currentStatuses, statusKey, readyForNext, activeStatuses, STATUS_TONE, type LessonStatus } from '@/lib/domain/montessori.ts';
import { PageHeader, Notice, Empty, Badge, Field } from '@/components/ui.tsx';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { recordLesson } from '../actions.ts';
import { addObservation } from '../../observations/actions.ts';

export const metadata = { title: 'Quick record' };

/** The next step after a status, for one-tap buttons. */
const NEXT: Partial<Record<LessonStatus, LessonStatus>> = { planned: 'presented', presented: 'practicing', represent: 'practicing', practicing: 'mastered' };

/**
 * Phone screen for recording during the work cycle (PRD F3.2): pick a child, then one tap moves a lesson
 * to its next step. Also a short observation with a camera photo.
 */
export default async function QuickRecordPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requireMontessori();
  const sp = await searchParams;
  const supabase = await supabaseServer();
  const { room, children } = await loadRoom(supabase, ctx.school.id, ctx.school.org_id, sp.classroom);
  const level = room?.program_level ?? (await schoolLevels(supabase, ctx.school.id))[0];
  const cur = await loadCurriculum(supabase, ctx.school.org_id, level);
  if (cur.missing) return (<div><PageHeader title="Quick record" /><Notice tone="amber">{MIGRATION_NOTE}</Notice></div>);

  const child = children.find((c) => c.id === sp.child);
  const base = `/lessons/quick?${room ? `classroom=${room.id}&` : ''}`;
  if (!child) {
    return (
      <div className="mx-auto max-w-lg space-y-4">
        <PageHeader title="Quick record" subtitle={`${room?.name ?? ctx.school.name} · tap a child`} />
        {children.length === 0 ? <Empty>No children in this {ctx.m.roomTerm.toLowerCase()}.</Empty> : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{children.map((c) => (
            <Link key={c.id} href={`${base}child=${c.id}`} className="btn-secondary min-h-14 justify-center text-base">{kidLabel(c)}</Link>
          ))}</div>
        )}
        <Link href={`/lessons${room ? `?classroom=${room.id}` : ''}`} className="muted block text-center text-sm underline">Full lessons view</Link>
      </div>
    );
  }

  const { data: recs } = await supabase.from('lesson_records').select('id, child_id, lesson_id, status, recorded_on, created_at, note, batch_id, guide_id').eq('child_id', child.id);
  const current = currentStatuses((recs ?? []) as RecordRow[]);
  const statusOf = (id: string) => current.get(statusKey(child.id, id))?.status;
  const allowed = activeStatuses(ctx.m);
  const today = dayIn(ctx.school.timezone);
  const canAdvance = (s: LessonStatus | undefined) => !!s && !!NEXT[s] && allowed.includes(NEXT[s]!);
  // In progress, plus anything recorded today (so a lesson just marked Mastered stays visible as confirmation).
  const inProgress = cur.lessons.filter((l) => canAdvance(statusOf(l.id)) || current.get(statusKey(child.id, l.id))?.recorded_on === today)
    .sort((a, b) => (current.get(statusKey(child.id, b.id))!.recorded_on).localeCompare(current.get(statusKey(child.id, a.id))!.recorded_on));
  const lessonById = new Map(cur.lessons.map((l) => [l.id, l]));
  // This week's plan (0006). Before that update the table is missing and the section just doesn't show.
  const week = mondayOf(today);
  const { data: planRows } = await supabase.from('lesson_plans').select('lesson_id').eq('child_id', child.id).eq('week_start', week);
  const planned = (planRows ?? []).map((p) => lessonById.get(p.lesson_id)).filter((l): l is NonNullable<typeof l> => !!l)
    .filter((l) => { const r = current.get(statusKey(child.id, l.id)); return !(r && r.recorded_on >= week && r.status !== 'planned'); });
  const plannedIds = new Set(planned.map((l) => l.id));
  const ready = readyForNext(cur.lessons, statusOf).filter((id) => !plannedIds.has(id)).map((id) => lessonById.get(id)!).slice(0, 6);
  const tap = (lessonId: string, status: LessonStatus, label: React.ReactNode, sub?: string) => (
    <ActionForm key={lessonId} action={recordLesson} className="contents">
      <input type="hidden" name="lesson_id" value={lessonId} /><input type="hidden" name="status" value={status} />
      <input type="hidden" name="child_id" value={child.id} />
      <SubmitButton className="btn-secondary min-h-12 w-full justify-between text-left" pendingText="Saving…">
        <span>{label}</span>{sub && <span className="text-xs text-muted">{sub}</span>}
      </SubmitButton>
    </ActionForm>
  );

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <PageHeader title={kidLabel(child)} subtitle="Tap to record the next step" />
      <Link href={base.replace(/[?&]$/, '')} className="muted text-sm underline">← Another child</Link>

      <section className="card space-y-2">
        <h2 className="h2">Working on</h2>
        {inProgress.filter((l) => !plannedIds.has(l.id)).length === 0 ? <p className="muted text-sm">Nothing else in progress.</p> : inProgress.filter((l) => !plannedIds.has(l.id)).map((l) => {
          const s = statusOf(l.id)!;
          if (!canAdvance(s)) {
            return (
              <div key={l.id} className="flex min-h-12 items-center justify-between rounded-lg border border-rule px-3 text-sm">
                <span>{l.name} <Badge tone={STATUS_TONE[s]}>{ctx.m.labels[s]}</Badge></span><span className="text-xs text-ok">✓ today</span>
              </div>
            );
          }
          const next = NEXT[s]!;
          return tap(l.id, next, <>{l.name} <Badge tone={STATUS_TONE[s]}>{ctx.m.labels[s]}</Badge></>, `→ ${ctx.m.labels[next]}`);
        })}
      </section>

      {planned.length > 0 && (
        <section className="card space-y-2">
          <h2 className="h2">Planned this week</h2>
          {planned.map((l) => { const s = statusOf(l.id); const next = s && NEXT[s] && allowed.includes(NEXT[s]!) ? NEXT[s]! : 'presented';
            return tap(l.id, next, <>{l.name}{s && <> <Badge tone={STATUS_TONE[s]}>{ctx.m.labels[s]}</Badge></>}</>, `→ ${ctx.m.labels[next]}`); })}
        </section>
      )}

      {ready.length > 0 && (
        <section className="card space-y-2">
          <h2 className="h2">Ready for next</h2>
          {ready.map((l) => tap(l.id, 'presented', l.name, `→ ${ctx.m.labels.presented}`))}
        </section>
      )}

      <section className="card">
        <h2 className="h2 mb-2">Another lesson</h2>
        <ActionForm action={recordLesson} resetOnSuccess className="grid gap-2">
          <input type="hidden" name="child_id" value={child.id} />
          <select name="lesson_id" required className="input" defaultValue="">
            <option value="" disabled>Choose a lesson…</option>
            {cur.areas.map((a) => (
              <optgroup key={a.id} label={a.name}>{cur.lessons.filter((l) => l.area_id === a.id).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select name="status" className="input" defaultValue="presented" aria-label="Status">
              {allowed.map((s) => <option key={s} value={s}>{ctx.m.labels[s]}</option>)}
            </select>
            <SubmitButton pendingText="Saving…">Record</SubmitButton>
          </div>
        </ActionForm>
      </section>

      <section className="card">
        <h2 className="h2 mb-2">Quick observation</h2>
        <ActionForm action={addObservation} resetOnSuccess className="grid gap-2">
          <input type="hidden" name="child_id" value={child.id} />
          <textarea name="body" required rows={3} maxLength={5000} className="input" placeholder={`What did you notice about ${child.first_name}?`} />
          <Field label="Photo (optional)"><input name="photo" type="file" accept="image/*" capture="environment" className="input py-1.5" /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="share" /> Share with the family</label>
          <SubmitButton pendingText="Saving…">Save observation</SubmitButton>
        </ActionForm>
      </section>
    </div>
  );
}
