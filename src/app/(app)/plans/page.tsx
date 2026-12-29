import Link from 'next/link';
import { requireMontessori } from '@/lib/montessori/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { loadCurriculum, schoolLevels, isMissingSchema, MIGRATION_NOTE, type RecordRow } from '@/lib/montessori/data.ts';
import { REPORTS_NOTE } from '@/lib/montessori/reports.ts';
import { loadRoom, kidLabel } from '@/lib/montessori/classroom.ts';
import { addDays, dayIn, formatDate, mondayOf } from '@/lib/domain/time.ts';
import { currentStatuses, statusKey, readyForNext, STATUS_TONE } from '@/lib/domain/montessori.ts';
import { PageHeader, Notice, Empty, Badge } from '@/components/ui.tsx';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { addPlan, removePlan, carryOver } from './actions.ts';

export const metadata = { title: 'Weekly plans' };

/**
 * Weekly lesson plans per child (PRD F5): suggestions come from lessons whose prerequisites are mastered,
 * plans show up in Quick record for one tap. Staff only; families never see plans.
 */
export default async function PlansPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requireMontessori();
  const sp = await searchParams;
  const supabase = await supabaseServer();
  const today = dayIn(ctx.school.timezone);
  const week = mondayOf(sp.week && /^\d{4}-\d{2}-\d{2}$/.test(sp.week) ? sp.week : today);
  const { rooms, room, children } = await loadRoom(supabase, ctx.school.id, ctx.school.org_id, sp.classroom);
  const level = room?.program_level ?? (await schoolLevels(supabase, ctx.school.id))[0];
  const cur = await loadCurriculum(supabase, ctx.school.org_id, level);
  if (cur.missing) return (<div><PageHeader title="Weekly plans" /><Notice tone="amber">{MIGRATION_NOTE}</Notice></div>);
  const ids = children.map((c) => c.id);
  const none = ['00000000-0000-0000-0000-000000000000'];
  const [plans, recs] = await Promise.all([
    supabase.from('lesson_plans').select('id, child_id, lesson_id').eq('school_id', ctx.school.id).eq('week_start', week).in('child_id', ids.length ? ids : none),
    supabase.from('lesson_records').select('id, child_id, lesson_id, status, recorded_on, created_at, note, batch_id, guide_id').in('child_id', ids.length ? ids : none),
  ]);
  if (plans.error) return (<div><PageHeader title="Weekly plans" /><Notice tone="amber">{isMissingSchema(plans.error) ? REPORTS_NOTE : plans.error.message}</Notice></div>);
  const current = currentStatuses((recs.data ?? []) as RecordRow[]);
  const lessonById = new Map(cur.lessons.map((l) => [l.id, l]));
  const areaName = new Map(cur.areas.map((a) => [a.id, a.name]));
  const weekEnd = addDays(week, 6);
  const qs = (p: Record<string, string | undefined>) => '?' + new URLSearchParams(Object.entries({ classroom: room?.id, week, ...p }).filter(([, v]) => v) as [string, string][]).toString();
  const planned = (plans.data ?? []).length;
  const given = (plans.data ?? []).filter((p) => { const r = current.get(statusKey(p.child_id, p.lesson_id)); return r && r.recorded_on >= week && r.status !== 'planned'; }).length;

  return (
    <div className="space-y-5">
      <PageHeader title="Weekly plans" subtitle={`${room?.name ?? ctx.school.name} · week of ${formatDate(week)}`}
        actions={<Link href={`/lessons/quick${room ? `?classroom=${room.id}` : ''}`} className="btn-secondary btn-sm">Quick record</Link>} />
      <nav className="flex flex-wrap items-center gap-2">
        <Link href={qs({ week: addDays(week, -7) })} className="btn-secondary btn-sm">← Previous week</Link>
        {week !== mondayOf(today) && <Link href={qs({ week: mondayOf(today) })} className="btn-secondary btn-sm">This week</Link>}
        <Link href={qs({ week: addDays(week, 7) })} className="btn-secondary btn-sm">Next week →</Link>
        {rooms.length > 1 && rooms.map((r) => (
          <Link key={r.id} href={qs({ classroom: r.id })} aria-current={r.id === room?.id ? 'page' : undefined}
            className={`chip ${r.id === room?.id ? 'bg-brand text-white' : 'bg-rule text-muted'}`}>{r.name}</Link>
        ))}
      </nav>
      <div className="flex flex-wrap items-center gap-3">
        <span className="muted text-sm">{planned ? `${given} of ${planned} planned lessons given so far (${formatDate(week).replace(/^\w+, /, '')} – ${formatDate(weekEnd).replace(/^\w+, /, '')}).` : 'Nothing planned for this week yet.'}</span>
        <ActionForm action={carryOver} className="flex items-center gap-2">
          <input type="hidden" name="week" value={week} />{room && <input type="hidden" name="classroom_id" value={room.id} />}
          <SubmitButton className="btn-secondary btn-sm" pendingText="Copying…">Carry over last week’s unfinished</SubmitButton>
        </ActionForm>
      </div>
      <p className="muted text-sm">Plans are for the team only; families never see them.</p>

      {children.length === 0 ? <Empty>No children here.</Empty> : (
        <div className="grid gap-4 lg:grid-cols-2">{children.map((c) => {
          const mine = (plans.data ?? []).filter((p) => p.child_id === c.id);
          const statusOf = (id: string) => current.get(statusKey(c.id, id))?.status;
          const plannedIds = new Set(mine.map((p) => p.lesson_id));
          const suggest = readyForNext(cur.lessons, statusOf).filter((id) => !plannedIds.has(id)).slice(0, 4).map((id) => lessonById.get(id)!);
          return (
            <section key={c.id} className="card space-y-2">
              <h2 className="h2"><Link href={`/children/${c.id}`} className="hover:underline">{kidLabel(c)}</Link></h2>
              {mine.length === 0 ? <p className="muted text-sm">No lessons planned.</p> : (
                <ul className="space-y-1">{mine.map((p) => {
                  const l = lessonById.get(p.lesson_id);
                  const r = current.get(statusKey(c.id, p.lesson_id));
                  const done = r && r.recorded_on >= week && r.status !== 'planned';
                  return (
                    <li key={p.id} className="flex items-center gap-2 text-sm">
                      <span className="flex-1">{l?.name ?? 'Lesson'} <span className="muted text-xs">{l ? areaName.get(l.area_id) : ''}</span></span>
                      {r && <Badge tone={STATUS_TONE[r.status]}>{ctx.m.labels[r.status]}</Badge>}
                      {done ? <span className="text-xs text-ok">✓ given</span> : (
                        <form action={removePlan}><input type="hidden" name="id" value={p.id} /><button className="text-xs text-muted underline" aria-label={`Remove ${l?.name ?? 'lesson'}`}>Remove</button></form>
                      )}
                    </li>
                  );
                })}</ul>
              )}
              {suggest.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  <span className="label mb-0 w-full">Ready for next</span>
                  {suggest.map((l) => (
                    <ActionForm key={l.id} action={addPlan} className="contents">
                      <input type="hidden" name="child_id" value={c.id} /><input type="hidden" name="lesson_id" value={l.id} /><input type="hidden" name="week" value={week} />
                      <SubmitButton className="chip bg-brand-light text-brand-dark" pendingText="…">+ {l.name}</SubmitButton>
                    </ActionForm>
                  ))}
                </div>
              )}
              <ActionForm action={addPlan} className="flex gap-2">
                <input type="hidden" name="child_id" value={c.id} /><input type="hidden" name="week" value={week} />
                <select name="lesson_id" required defaultValue="" className="input py-1.5 text-sm" aria-label={`Plan a lesson for ${c.first_name}`}>
                  <option value="" disabled>Plan a lesson…</option>
                  {cur.areas.map((a) => (
                    <optgroup key={a.id} label={a.name}>{cur.lessons.filter((l) => l.area_id === a.id && !plannedIds.has(l.id)).map((l) => {
                      const s = statusOf(l.id);
                      return <option key={l.id} value={l.id}>{l.name}{s ? ` (${ctx.m.labels[s]})` : ''}</option>;
                    })}</optgroup>
                  ))}
                </select>
                <SubmitButton className="btn-secondary btn-sm" pendingText="…">Add</SubmitButton>
              </ActionForm>
            </section>
          );
        })}</div>
      )}
    </div>
  );
}
