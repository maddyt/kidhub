import Link from 'next/link';
import { requireStaff } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { dailyReport, formatDuration } from '@/lib/domain/report.ts';
import { dayBounds, dayIn, formatDate, formatTime, ageLabel } from '@/lib/domain/time.ts';
import { isInfantRoom } from '@/lib/domain/montessori.ts';
import { PageHeader, Badge, Empty } from '@/components/ui.tsx';
import { AutoRefresh } from '@/components/AutoRefresh.tsx';

export const metadata = { title: 'Room day' };

/**
 * One screen per classroom for the day (PRD F14.3): for each child, care (bottles, diapers, naps, meals) and
 * observations side by side, newest first. Made for infant and toddler rooms, works for any.
 */
export default async function RoomDayPage({ searchParams }: { searchParams: Promise<{ classroom?: string }> }) {
  const ctx = await requireStaff();
  const sp = await searchParams;
  const supabase = await supabaseServer();
  const tz = ctx.school.timezone, today = dayIn(tz);
  const { data: rooms } = await supabase.from('classrooms').select('id, name, age_group').eq('school_id', ctx.school.id).order('name');
  const ordered = [...(rooms ?? [])].sort((a, b) => Number(isInfantRoom(b.age_group)) - Number(isInfantRoom(a.age_group)));
  const room = ordered.find((r) => r.id === sp.classroom) ?? ordered[0];
  if (!room) return <div><PageHeader title="Room day" /><Empty>No classrooms yet.</Empty></div>;
  const { start, end } = dayBounds(today, tz);
  const { data: kids } = await supabase.from('children').select('id, first_name, last_name, birth_date, allergies').eq('classroom_id', room.id).eq('status', 'enrolled').order('first_name');
  const ids = (kids ?? []).map((k) => k.id);
  const none = ['00000000-0000-0000-0000-000000000000'];
  const [{ data: acts }, { data: links }, { data: att }] = await Promise.all([
    supabase.from('activities').select('id, child_id, type, occurred_at, note, details').in('child_id', ids.length ? ids : none).gte('occurred_at', start.toISOString()).lt('occurred_at', end.toISOString()),
    // Observations (0004); ignored if that update isn't run.
    supabase.from('observation_children').select('child_id, observation:observations!inner(id, body, observed_at, tags)').in('child_id', ids.length ? ids : none)
      .gte('observation.observed_at', start.toISOString()).lt('observation.observed_at', end.toISOString()),
    supabase.from('attendance').select('child_id, check_in_at, check_out_at').in('child_id', ids.length ? ids : none).eq('day', today),
  ]);
  const one = (x: any) => (Array.isArray(x) ? x[0] : x);
  const lastOf = (rows: any[], types: string[]) => rows.filter((r) => types.includes(r.type)).sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))[0]?.occurred_at as string | undefined;

  return (
    <div className="space-y-5">
      <AutoRefresh seconds={60} />
      <PageHeader title={`${room.name} today`} subtitle={formatDate(today)}
        actions={<span className="flex gap-2"><Link href="/log" className="btn-primary btn-sm">Log care</Link><Link href="/observations" className="btn-secondary btn-sm">Observe</Link></span>} />
      {ordered.length > 1 && (
        <nav className="flex flex-wrap gap-2">{ordered.map((r) => (
          <Link key={r.id} href={`/log/day?classroom=${r.id}`} className={`chip ${r.id === room.id ? 'bg-brand text-white' : 'bg-rule text-muted'}`}>{r.name}</Link>
        ))}</nav>
      )}
      {(kids ?? []).length === 0 ? <Empty>No children in this room.</Empty> : (
        <div className="grid gap-4 lg:grid-cols-2">{(kids ?? []).map((k) => {
          const mine = (acts ?? []).filter((a) => a.child_id === k.id);
          const rep = dailyReport(mine as any, tz);
          const obs = (links ?? []).filter((l) => l.child_id === k.id).map((l) => one(l.observation)).filter((o) => o && o.observed_at >= start.toISOString() && o.observed_at < end.toISOString());
          const items = [
            ...rep.timeline.map((t) => ({ key: t.id, at: mine.find((m) => m.id === t.id)!.occurred_at, text: t.label, note: t.note, kind: 'care' })),
            ...obs.map((o: any) => ({ key: o.id, at: o.observed_at, text: (o.tags ?? []).join(', ') || 'Observation', note: o.body, kind: 'obs' })),
          ].sort((a, b) => b.at.localeCompare(a.at));
          const a = (att ?? []).find((x) => x.child_id === k.id);
          const sleeping = rep.naps.some((n) => !n.end);
          const lastDiaper = lastOf(mine, ['diaper', 'potty']), lastBottle = lastOf(mine, ['bottle']);
          return (
            <section key={k.id} className="card space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/children/${k.id}`} className="font-semibold hover:underline">{k.first_name} {k.last_name} <span className="text-xs font-normal text-muted">{ageLabel(k.birth_date, today)}</span></Link>
                <span className="flex gap-1">
                  {sleeping && <Badge tone="brand">Asleep</Badge>}
                  {!a ? <Badge>Not here</Badge> : a.check_out_at ? <Badge>Gone home</Badge> : <Badge tone="green">Here</Badge>}
                </span>
              </div>
              {k.allergies && <div className="text-xs font-medium text-danger">Allergies: {k.allergies}</div>}
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                <span>Bottles {rep.summary.bottles}{rep.summary.bottleOz ? ` · ${rep.summary.bottleOz} oz` : ''}{lastBottle ? ` (last ${formatTime(lastBottle, tz)})` : ''}</span>
                <span>Diapers {rep.summary.diapers}{lastDiaper ? ` (last ${formatTime(lastDiaper, tz)})` : ''}</span>
                <span>Sleep {formatDuration(rep.summary.napMinutes)}</span>
                <span>Meals {rep.summary.meals}</span>
              </div>
              {items.length === 0 ? <p className="muted text-sm">Nothing logged yet today.</p> : (
                <ul className="space-y-1 text-sm">{items.slice(0, 10).map((i) => (
                  <li key={i.key} className="flex gap-2">
                    <span className="w-16 shrink-0 text-xs text-muted">{formatTime(i.at, tz)}</span>
                    <span>{i.kind === 'obs' ? <Badge tone="brand">Observed</Badge> : null} <b className="font-medium">{i.text}</b>{i.note ? <span className="text-muted"> · {i.note.length > 140 ? `${i.note.slice(0, 140)}…` : i.note}</span> : null}</span>
                  </li>
                ))}</ul>
              )}
            </section>
          );
        })}</div>
      )}
    </div>
  );
}
