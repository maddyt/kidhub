import { notFound } from 'next/navigation';
import { requireStaff } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { loadCurriculum, schoolLevels } from '@/lib/montessori/data.ts';
import { loadRoom } from '@/lib/montessori/classroom.ts';
import { dailyReport, formatDuration } from '@/lib/domain/report.ts';
import { addDays, ageLabel, dayBounds, dayIn, formatDate, formatTime } from '@/lib/domain/time.ts';
import { PRINTABLES, isPrintKind, Sheet, MatrixSheet, ObservationSheet, CareSheet, ConferenceSheet } from '@/components/print/Sheets.tsx';

export const metadata = { title: 'Print' };
const NONE = ['00000000-0000-0000-0000-000000000000'];

/** A printable sheet filled in from this school's records (PRD F16). ?blank=1 for an empty one with names. */
export default async function PrintPage({ params, searchParams }: { params: Promise<{ kind: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { kind } = await params;
  if (!isPrintKind(kind)) notFound();
  const sp = await searchParams;
  const ctx = await requireStaff();
  const supabase = await supabaseServer();
  const tz = ctx.school.timezone, today = dayIn(tz), blank = sp.blank === '1';
  const { room, children: roomKids } = await loadRoom(supabase, ctx.school.id, ctx.school.org_id, sp.classroom);
  const kids = roomKids.map((k) => ({ id: k.id, name: `${k.first_name} ${k.last_name.slice(0, 1)}.` }));
  const ids = kids.length ? kids.map((k) => k.id) : NONE;
  const t = PRINTABLES[kind];
  const sub = `${ctx.school.name}${room ? ` · ${room.name}` : ''} · ${formatDate(today)}`;

  if (kind === 'matrix') {
    const level = room?.program_level ?? (await schoolLevels(supabase, ctx.school.id))[0];
    const cur = await loadCurriculum(supabase, ctx.school.org_id, level);
    const status = new Map<string, string>();
    if (!blank) {
      const { data } = await supabase.from('lesson_records').select('child_id, lesson_id, status, recorded_on, created_at').in('child_id', ids).order('recorded_on').order('created_at');
      for (const r of data ?? []) status.set(`${r.child_id}:${r.lesson_id}`, r.status); // later rows win: the latest status
    }
    const areas = cur.areas.map((a) => ({ name: a.name, lessons: cur.lessons.filter((l) => l.area_id === a.id).map((l) => ({ id: l.id, name: l.name })) }));
    return <Sheet title={t.title} sub={sub} back="/printables" landscape><MatrixSheet kids={kids} areas={areas} status={status} /></Sheet>;
  }

  if (kind === 'observations') {
    if (blank) return <Sheet title={t.title} sub={sub} back="/printables"><ObservationSheet /></Sheet>;
    const since = dayBounds(addDays(today, -14), tz).start.toISOString();
    const { data } = await supabase.from('observation_children').select('child_id, observation:observations!inner(body, observed_at, tags)').in('child_id', ids).gte('observation.observed_at', since);
    const name = new Map(kids.map((k) => [k.id, k.name]));
    const rows = (data ?? []).map((l: any) => ({ o: Array.isArray(l.observation) ? l.observation[0] : l.observation, child: name.get(l.child_id) ?? '' }))
      .sort((a, b) => b.o.observed_at.localeCompare(a.o.observed_at))
      .map(({ o, child }) => ({ date: `${formatDate(o.observed_at.slice(0, 10))} ${formatTime(o.observed_at, tz)}`, child, text: o.body, tags: (o.tags ?? []).join(', ') }));
    return <Sheet title={`${t.title} · last 14 days`} sub={sub} back="/printables"><ObservationSheet rows={rows} /></Sheet>;
  }

  if (kind === 'care') {
    const { data: kidRows } = await supabase.from('children').select('id, first_name, last_name, allergies').in('id', ids).order('first_name');
    const { start, end } = dayBounds(today, tz);
    const { data: acts } = blank ? { data: [] as any[] } : await supabase.from('activities').select('id, child_id, type, occurred_at, note, details').in('child_id', ids).gte('occurred_at', start.toISOString()).lt('occurred_at', end.toISOString());
    const rows = (kidRows ?? []).map((k) => {
      const mine = (acts ?? []).filter((a) => a.child_id === k.id);
      const rep = dailyReport(mine as any, tz);
      const of = (types: string[]) => rep.timeline.filter((x) => types.includes(x.type)).map((x) => `${x.time} ${x.label}`).join('\n');
      return {
        name: `${k.first_name} ${k.last_name.slice(0, 1)}.`, allergies: k.allergies,
        bottles: of(['bottle']), meals: of(['meal']), diapers: of(['diaper', 'potty']),
        sleep: rep.naps.map((n) => `${formatTime(n.start, tz)}–${n.end ? formatTime(n.end, tz) : '…'}`).join('\n') + (rep.summary.napMinutes ? `\n(${formatDuration(rep.summary.napMinutes)})` : ''),
        notes: of(['note', 'medication', 'incident']),
      };
    });
    return <Sheet title={t.title} sub={sub} back="/printables" landscape><CareSheet kids={rows} /></Sheet>;
  }

  // Conference template, for one child.
  const childId = sp.child && kids.some((k) => k.id === sp.child) ? sp.child : null;
  if (blank || !childId) return <Sheet title={t.title} sub={sub} back="/printables"><ConferenceSheet /></Sheet>;
  const [{ data: child }, { data: recs }, { data: obs }] = await Promise.all([
    supabase.from('children').select('first_name, last_name, birth_date').eq('id', childId).single(),
    supabase.from('lesson_records').select('status, recorded_on, lesson:lessons(name, area:curriculum_areas(name))').eq('child_id', childId).gte('recorded_on', addDays(today, -120)).order('recorded_on', { ascending: false }),
    supabase.from('observation_children').select('observation:observations!inner(body, observed_at)').eq('child_id', childId).gte('observation.observed_at', dayBounds(addDays(today, -60), tz).start.toISOString()),
  ]);
  const one = (x: any) => (Array.isArray(x) ? x[0] : x);
  const byArea = new Map<string, Set<string>>(), working = new Set<string>();
  for (const r of recs ?? []) {
    const l = one(r.lesson); if (!l) continue;
    if (r.status === 'mastered') byArea.set(one(l.area)?.name ?? 'Other', (byArea.get(one(l.area)?.name ?? 'Other') ?? new Set()).add(l.name));
    else if (r.status === 'practicing' || r.status === 'presented') working.add(l.name);
  }
  const data = {
    child: `${child?.first_name ?? ''} ${child?.last_name ?? ''}`, age: child?.birth_date ? ageLabel(child.birth_date, today) : '',
    mastered: [...byArea].map(([area, s]) => ({ area, lessons: [...s].slice(0, 12) })),
    working: [...working].filter((w) => ![...byArea.values()].some((s) => s.has(w))).slice(0, 15),
    observations: (obs ?? []).map((o: any) => one(o.observation)).sort((a, b) => b.observed_at.localeCompare(a.observed_at)).slice(0, 5).map((o) => (o.body.length > 300 ? `${o.body.slice(0, 300)}…` : o.body)),
  };
  return <Sheet title={t.title} sub={sub} back="/printables"><ConferenceSheet data={data} /></Sheet>;
}
