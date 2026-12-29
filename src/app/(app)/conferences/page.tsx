import Link from 'next/link';
import { requireStaff } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { isMissingSchema } from '@/lib/montessori/data.ts';
import { REPORTS_NOTE } from '@/lib/montessori/reports.ts';
import { dayIn, formatDate, formatTime, addDays } from '@/lib/domain/time.ts';
import { PageHeader, Notice, Field, Badge, Empty } from '@/components/ui.tsx';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { createSlots, deleteSlot } from './actions.ts';

export const metadata = { title: 'Conferences' };

/** Parent–teacher conferences (PRD F8): times families book, a prep page per booking, notes and a summary. */
export default async function ConferencesPage() {
  const ctx = await requireStaff();
  const supabase = await supabaseServer();
  const tz = ctx.school.timezone;
  const today = dayIn(tz);
  const since = new Date(Date.now() - 60 * 864e5).toISOString();
  const [slots, { data: rooms }, { data: staff }] = await Promise.all([
    supabase.from('conference_slots').select('id, classroom_id, guide_id, starts_at, minutes, location, child_id, family_questions, child:children(first_name, last_name)')
      .eq('school_id', ctx.school.id).gte('starts_at', since).order('starts_at'),
    supabase.from('classrooms').select('id, name').eq('school_id', ctx.school.id).order('name'),
    supabase.from('school_staff').select('profile_id, profile:profiles(full_name)').eq('school_id', ctx.school.id),
  ]);
  if (slots.error) return (<div><PageHeader title="Conferences" /><Notice tone="amber">{isMissingSchema(slots.error) ? REPORTS_NOTE : slots.error.message}</Notice></div>);
  const one = (x: any) => (Array.isArray(x) ? x[0] : x);
  const guideName = new Map((staff ?? []).map((s: any) => [s.profile_id as string, one(s.profile)?.full_name as string]));
  const roomName = new Map((rooms ?? []).map((r) => [r.id, r.name]));
  const now = Date.now();
  const upcoming = (slots.data ?? []).filter((s) => new Date(s.starts_at).getTime() + s.minutes * 60000 > now);
  const past = (slots.data ?? []).filter((s) => s.child_id && new Date(s.starts_at).getTime() + s.minutes * 60000 <= now).reverse();
  const byDay = new Map<string, typeof upcoming>();
  for (const s of upcoming) { const d = dayIn(tz, new Date(s.starts_at)); byDay.set(d, [...(byDay.get(d) ?? []), s]); }
  const booked = upcoming.filter((s) => s.child_id).length;

  return (
    <div className="space-y-5">
      <PageHeader title="Conferences" subtitle={upcoming.length ? `${booked} of ${upcoming.length} upcoming times booked` : 'Offer times and families book them in the app'} />
      <details className="card" open={!upcoming.length}>
        <summary className="cursor-pointer font-medium">Offer conference times</summary>
        <ActionForm action={createSlots} className="mt-3 grid gap-3 sm:grid-cols-4">
          <Field label="Day"><input name="day" type="date" required min={today} defaultValue={addDays(today, 7)} className="input" /></Field>
          <Field label="First start time"><input name="start" type="time" required defaultValue="15:00" className="input" /></Field>
          <Field label="How many"><input name="count" type="number" min={1} max={30} defaultValue={6} className="input" /></Field>
          <Field label="Minutes each"><input name="minutes" type="number" min={5} max={120} defaultValue={20} className="input" /></Field>
          <Field label="Break between (minutes)"><input name="gap" type="number" min={0} max={60} defaultValue={5} className="input" /></Field>
          <Field label="For"><select name="classroom_id" className="input"><option value="">Any family at the school</option>{(rooms ?? []).map((r) => <option key={r.id} value={r.id}>{r.name} families</option>)}</select></Field>
          <Field label="With"><select name="guide_id" defaultValue={ctx.userId} className="input">{(staff ?? []).map((s: any) => <option key={s.profile_id} value={s.profile_id}>{one(s.profile)?.full_name ?? 'Staff'}</option>)}</select></Field>
          <Field label="Where (room or video link)"><input name="location" maxLength={300} className="input" placeholder="Primary classroom" /></Field>
          <div className="sm:col-span-4"><SubmitButton>Add times</SubmitButton></div>
        </ActionForm>
      </details>

      {upcoming.length === 0 ? <Empty>No upcoming conference times.</Empty> : [...byDay].map(([day, list]) => (
        <section key={day} className="card">
          <h2 className="h2 mb-2">{formatDate(day)}</h2>
          <ul className="divide-y divide-rule">{list.map((s) => {
            const c = one(s.child);
            return (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span className="w-24 font-medium">{formatTime(s.starts_at, tz)}</span>
                <span className="flex-1">
                  {c ? <Link href={`/conferences/${s.id}`} className="font-medium underline">{c.first_name} {c.last_name}</Link> : <Badge>Open</Badge>}
                  <span className="muted block text-xs">{[guideName.get(s.guide_id ?? ''), s.classroom_id ? roomName.get(s.classroom_id) : null, s.location, `${s.minutes} min`].filter(Boolean).join(' · ')}</span>
                  {s.family_questions && <span className="block text-xs">Family asks: {s.family_questions.slice(0, 140)}{s.family_questions.length > 140 ? '…' : ''}</span>}
                </span>
                {c ? <Link href={`/conferences/${s.id}`} className="btn-secondary btn-sm">Prepare</Link> : (
                  <form action={deleteSlot}><input type="hidden" name="id" value={s.id} /><button className="text-xs text-muted underline">Remove</button></form>
                )}
              </li>
            );
          })}</ul>
        </section>
      ))}

      {past.length > 0 && (
        <section className="card">
          <h2 className="h2 mb-2">Recent conferences</h2>
          <ul className="divide-y divide-rule">{past.map((s) => {
            const c = one(s.child);
            return (
              <li key={s.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <span>{formatDate(dayIn(tz, new Date(s.starts_at)))} · {c ? `${c.first_name} ${c.last_name}` : 'Child'}</span>
                <Link href={`/conferences/${s.id}`} className="btn-secondary btn-sm">Notes & summary</Link>
              </li>
            );
          })}</ul>
        </section>
      )}
    </div>
  );
}
