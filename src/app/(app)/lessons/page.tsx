import Link from 'next/link';
import { requireMontessori } from '@/lib/montessori/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { loadCurriculum, schoolLevels, MIGRATION_NOTE, type RecordRow } from '@/lib/montessori/data.ts';
import { loadRoom, kidLabel } from '@/lib/montessori/classroom.ts';
import { areaActivity } from '@/lib/domain/montessori.ts';
import { addDays } from '@/lib/domain/time.ts';
import { activeStatuses, currentStatuses, statusKey, statusMarks, STATUS_TONE, PROGRAM_LEVELS } from '@/lib/domain/montessori.ts';
import { dayIn, formatDate } from '@/lib/domain/time.ts';
import { PageHeader, Field, Notice, Empty, Badge } from '@/components/ui.tsx';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { ChildPicker } from '@/components/ChildPicker.tsx';
import { recordLesson, updateEntry, deleteRecords } from './actions.ts';

export const metadata = { title: 'Lessons' };

const CELL: Record<string, string> = {
  planned: 'bg-rule text-muted', presented: 'bg-brand-light text-brand-dark', practicing: 'bg-warn/15 text-warn',
  mastered: 'bg-ok/15 text-ok', represent: 'bg-danger/10 text-danger',
};

export default async function LessonsPage({ searchParams }: { searchParams: Promise<{ classroom?: string; area?: string; child?: string; lesson?: string }> }) {
  const ctx = await requireMontessori();
  const sp = await searchParams;
  const supabase = await supabaseServer();
  const { rooms, room, children } = await loadRoom(supabase, ctx.school.id, ctx.school.org_id, sp.classroom);
  const level = room?.program_level ?? (await schoolLevels(supabase, ctx.school.id))[0];
  const cur = await loadCurriculum(supabase, ctx.school.org_id, level);
  if (cur.missing) return (<div><PageHeader title="Lessons" /><Notice tone="amber">{MIGRATION_NOTE}</Notice></div>);

  const ids = children.map((c) => c.id);
  const { data: recs } = ids.length
    ? await supabase.from('lesson_records').select('id, child_id, lesson_id, status, recorded_on, created_at, note, batch_id, guide_id')
        .in('child_id', ids).order('recorded_on', { ascending: false }).order('created_at', { ascending: false }).limit(5000)
    : { data: [] as RecordRow[] };
  const records = (recs ?? []) as RecordRow[];
  const current = currentStatuses(records);
  const marks = statusMarks(ctx.m);
  const statuses = activeStatuses(ctx.m);
  // Tapping a matrix cell pre-fills the form with that child and lesson.
  const pickLesson = cur.lessons.find((l) => l.id === sp.lesson);
  const pickChild = children.find((c) => c.id === sp.child);
  const area = cur.areas.find((a) => a.id === (sp.area ?? pickLesson?.area_id)) ?? cur.areas[0];
  const areaLessons = cur.lessons.filter((l) => l.area_id === area?.id);
  // Suggested status for a tapped cell: the next step after the child's current one.
  const curPick = pickChild && pickLesson ? current.get(statusKey(pickChild.id, pickLesson.id)) : undefined;
  const nextStatus = !curPick ? 'presented' : curPick.status === 'presented' || curPick.status === 'represent' ? 'practicing' : curPick.status === 'practicing' ? 'mastered' : curPick.status === 'planned' ? 'presented' : curPick.status;
  const lessonName = new Map(cur.lessons.map((l) => [l.id, l.name]));
  const kidName = new Map(children.map((c) => [c.id, kidLabel(c)]));
  const today = dayIn(ctx.school.timezone);
  // Areas with few presentations in the last 30 days (PRD F3.9): staff-only planning prompt, never a score.
  const activity = areaActivity(records, new Map(cur.lessons.map((l) => [l.id, l.area_id])), cur.areas.filter((x) => cur.lessons.some((l) => l.area_id === x.id)).map((x) => x.id), addDays(today, -30));
  const totalPresentations = activity.reduce((n, a) => n + a.presentations, 0);
  const quiet = totalPresentations >= 5 && children.length > 0
    ? activity.filter((a) => a.presentations <= Math.max(1, Math.floor(totalPresentations / Math.max(1, activity.length) / 4))) : [];
  const areaName = new Map(cur.areas.map((x) => [x.id, x.name]));
  const qs = (p: Record<string, string | undefined>) => '?' + new URLSearchParams(Object.entries({ classroom: room?.id, area: area?.id, ...p }).filter(([, v]) => v) as [string, string][]).toString();

  // Recent entries: one row per batch (several children) or single record.
  const entries = new Map<string, RecordRow[]>();
  for (const r of records.slice(0, 400)) {
    const k = r.batch_id ?? r.id;
    entries.set(k, [...(entries.get(k) ?? []), r]);
    if (entries.size > 10) { entries.delete(k); break; }
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Lessons" subtitle={`${room ? room.name : ctx.school.name}${room?.age_range ? ` (ages ${room.age_range})` : ''} · ${PROGRAM_LEVELS.find((l) => l.key === level)!.label}`} />

      {rooms.length > 1 && (
        <nav className="flex flex-wrap items-center gap-2" aria-label={ctx.m.roomTerm}><span className="label mb-0">{ctx.m.roomTerm}</span>{rooms.map((r) => (
          <Link key={r.id} href={`/lessons?classroom=${r.id}`} aria-current={r.id === room?.id ? 'page' : undefined}
            className={`chip ${r.id === room?.id ? 'bg-brand text-white' : 'bg-rule text-muted'}`}>{r.name}</Link>
        ))}</nav>
      )}

      <div className="flex flex-wrap gap-2">
        <Link href={`/lessons/quick${room ? `?classroom=${room.id}` : ''}`} className="btn-primary btn-sm">Quick record (phone)</Link>
      </div>

      {quiet.length > 0 && (
        <Notice>
          Fewer lessons lately in <strong>{quiet.map((a) => areaName.get(a.area_id)).join(', ')}</strong>
          {' '}({quiet.map((a) => `${a.presentations} in 30 days`).join(', ')}, out of {totalPresentations} across all areas). Worth a look when planning.
        </Notice>
      )}

      {cur.areas.length === 0 ? (
        <Empty>No curriculum yet for this level. {ctx.isAdmin ? <Link href={`/curriculum?level=${level}`} className="underline">Set it up in Curriculum</Link> : 'Ask your director to set it up in Curriculum.'}</Empty>
      ) : (<>
        <section className="card scroll-mt-4" id="record">
          <h2 className="h2 mb-3">Record a lesson</h2>
          <ActionForm key={`${pickChild?.id}:${pickLesson?.id}`} action={recordLesson} resetOnSuccess className="grid gap-3">
            <div className="grid gap-3 sm:grid-cols-4">
              <Field label="Lesson" className="sm:col-span-2">
                <select name="lesson_id" required className="input" defaultValue={pickLesson?.id ?? areaLessons[0]?.id}>
                  {cur.areas.map((a) => (
                    <optgroup key={a.id} label={a.name}>
                      {cur.lessons.filter((l) => l.area_id === a.id).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                    </optgroup>
                  ))}
                </select>
              </Field>
              <Field label="Status">
                <select name="status" className="input" defaultValue={nextStatus}>
                  {statuses.map((s) => <option key={s} value={s}>{ctx.m.labels[s]}</option>)}
                </select>
              </Field>
              <Field label="Date"><input name="recorded_on" type="date" defaultValue={today} max={today} className="input" /></Field>
            </div>
            <ChildPicker kids={children.map((c) => ({ id: c.id, label: kidLabel(c) }))} preselect={pickChild ? [pickChild.id] : []} />
            <Field label="Note (optional, for guides)"><input name="note" className="input" maxLength={2000} placeholder="e.g. Chose it again on her own after the presentation" /></Field>
            <div><SubmitButton pendingText="Saving…">Record</SubmitButton></div>
          </ActionForm>
        </section>

        <section className="card overflow-x-auto">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="h2">Progress</h2>
            <div className="flex flex-wrap gap-1 text-xs">
              {statuses.map((s) => <span key={s} className={`chip ${CELL[s]}`}><b>{marks[s]}</b> {ctx.m.labels[s]}</span>)}
            </div>
          </div>
          <nav className="mb-3 flex flex-wrap gap-2" aria-label="Area">{cur.areas.map((a) => (
            <Link key={a.id} href={qs({ area: a.id })} aria-current={a.id === area?.id ? 'page' : undefined}
              className={`chip ${a.id === area?.id ? 'bg-brand-dark text-white' : 'bg-rule text-muted'}`}>{a.name}</Link>
          ))}</nav>
          {children.length === 0 || areaLessons.length === 0 ? <Empty>Nothing to show yet.</Empty> : (
            <table className="text-sm">
              <thead>
                <tr>
                  <th className="sticky left-0 bg-white" />
                  {areaLessons.map((l) => (
                    <th key={l.id} className="h-36 w-8 px-0.5 align-bottom font-normal text-muted" title={l.name}>
                      <span className="inline-block max-h-36 overflow-hidden text-ellipsis whitespace-nowrap text-xs [writing-mode:vertical-rl] rotate-180">{l.name}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>{children.map((c) => (
                <tr key={c.id} className="border-t border-rule">
                  <th scope="row" className="sticky left-0 whitespace-nowrap bg-white py-1 pr-3 text-left font-medium">
                    <Link href={`/children/${c.id}#lessons`} className="hover:underline">{kidLabel(c)}</Link>
                  </th>
                  {areaLessons.map((l) => {
                    const r = current.get(statusKey(c.id, l.id));
                    const label = r ? `${kidLabel(c)}, ${l.name}: ${ctx.m.labels[r.status]}, ${formatDate(r.recorded_on)}` : `${kidLabel(c)}, ${l.name}: not yet presented`;
                    const picked = pickChild?.id === c.id && pickLesson?.id === l.id;
                    return (
                      <td key={l.id} className="p-0.5 text-center">
                        <Link href={`${qs({ child: c.id, lesson: l.id })}#record`} title={`${label}. Tap to record.`} aria-label={`${label}. Record a lesson.`}
                          className={`inline-block w-7 rounded py-0.5 text-xs font-semibold hover:ring-2 hover:ring-brand ${r ? CELL[r.status] : 'text-rule'} ${picked ? 'ring-2 ring-brand-dark' : ''}`}>
                          {r ? marks[r.status] : '·'}
                        </Link>
                      </td>
                    );
                  })}
                </tr>
              ))}</tbody>
            </table>
          )}
          <p className="muted mt-2 text-xs">Tap a cell to record that lesson for that child. Each child follows their own path: this view is for planning the next presentation, not for comparing children.</p>
        </section>

        <section className="card">
          <h2 className="h2 mb-2">Recent entries</h2>
          {entries.size === 0 ? <Empty>Recorded lessons appear here, and you can correct them.</Empty> : (
            <ul className="divide-y divide-rule">{[...entries.values()].map((rs) => {
              const r = rs[0], batch = r.batch_id;
              return (
                <li key={batch ?? r.id} className="py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{lessonName.get(r.lesson_id) ?? 'Lesson'}</span>
                    <Badge tone={STATUS_TONE[r.status]}>{ctx.m.labels[r.status]}</Badge>
                    <span className="muted text-xs">{formatDate(r.recorded_on)}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1">{rs.map((x) => (
                    <form key={x.id} action={deleteRecords} className="chip bg-rule text-ink">
                      {kidName.get(x.child_id) ?? 'Child'}
                      <input type="hidden" name="id" value={x.id} />
                      {rs.length > 1 && <button className="text-muted hover:text-danger" aria-label={`Remove ${kidName.get(x.child_id) ?? 'child'} from this entry`}>×</button>}
                    </form>
                  ))}</div>
                  {r.note && <p className="muted mt-1 text-xs">{r.note}</p>}
                  <details className="mt-1">
                    <summary className="cursor-pointer text-xs text-muted hover:underline">Correct this entry</summary>
                    <ActionForm action={updateEntry} className="mt-2 grid gap-2 sm:grid-cols-4">
                      {batch ? <input type="hidden" name="batch_id" value={batch} /> : <input type="hidden" name="id" value={r.id} />}
                      <Field label="Status"><select name="status" defaultValue={r.status} className="input">{statuses.map((s) => <option key={s} value={s}>{ctx.m.labels[s]}</option>)}</select></Field>
                      <Field label="Date"><input name="recorded_on" type="date" defaultValue={r.recorded_on} max={today} className="input" /></Field>
                      <Field label="Note"><input name="note" defaultValue={r.note ?? ''} className="input" /></Field>
                      <div className="flex items-end gap-2"><SubmitButton className="btn-secondary btn-sm">Save</SubmitButton></div>
                    </ActionForm>
                    <form action={deleteRecords} className="mt-1">
                      {batch ? <input type="hidden" name="batch_id" value={batch} /> : <input type="hidden" name="id" value={r.id} />}
                      <button className="text-xs text-muted hover:text-danger">Delete this entry{rs.length > 1 ? ` for all ${rs.length} children` : ''}</button>
                    </form>
                  </details>
                </li>
              );
            })}</ul>
          )}
        </section>
      </>)}
    </div>
  );
}
