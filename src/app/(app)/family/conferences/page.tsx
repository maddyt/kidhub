import { requireFamily } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { loadFamilyChildren } from '@/lib/data/family.ts';
import { dayIn, formatDate, formatTime } from '@/lib/domain/time.ts';
import { PageHeader, Notice, Empty, Field } from '@/components/ui.tsx';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { bookSlot, updateQuestions, cancelBooking } from '../../conferences/actions.ts';

export const metadata = { title: 'Conferences' };

/** Families book a conference time, send questions ahead, and read the shared summary afterwards (PRD F8.2). */
export default async function FamilyConferences() {
  const ctx = await requireFamily();
  const supabase = await supabaseServer();
  const kids = (await loadFamilyChildren(supabase, ctx)).filter((k) => k.access === 'full');
  if (!kids.length) return (<div className="mx-auto max-w-2xl"><PageHeader title="Conferences" /><Empty>No children linked to your account.</Empty></div>);
  const ids = kids.map((k) => k.id);
  const [{ data: rooms }, slots] = await Promise.all([
    supabase.from('children').select('id, classroom_id').in('id', ids),
    // Row-level security returns open future times for this family's school/classroom, plus their own bookings.
    supabase.from('conference_slots').select('id, school_id, classroom_id, starts_at, minutes, location, child_id, family_questions').order('starts_at').limit(300),
  ]);
  if (slots.error) return (<div className="mx-auto max-w-2xl"><PageHeader title="Conferences" /><Notice tone="amber">Conference booking isn’t switched on at your school yet.</Notice></div>);
  const roomOf = new Map((rooms ?? []).map((r) => [r.id, r.classroom_id as string | null]));
  const mine = (slots.data ?? []).filter((s) => s.child_id && ids.includes(s.child_id));
  const { data: sums } = mine.length
    ? await supabase.from('conference_summaries').select('slot_id, summary, next_steps').in('slot_id', mine.map((s) => s.id))
    : { data: [] as { slot_id: string; summary: string; next_steps: string }[] };
  const now = Date.now();
  const tzOf = (schoolId: string) => kids.find((k) => k.school_id === schoolId)?.timezone ?? 'UTC';
  const when = (s: { starts_at: string; school_id: string; minutes: number }) => {
    const tz = tzOf(s.school_id);
    return `${formatDate(dayIn(tz, new Date(s.starts_at)))} at ${formatTime(s.starts_at, tz)} (${s.minutes} min)`;
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader title="Conferences" subtitle="Meet your child’s teacher to talk about their growth" />
      {kids.map((k) => {
        const booking = mine.find((s) => s.child_id === k.id && new Date(s.starts_at).getTime() > now);
        const open = (slots.data ?? []).filter((s) => !s.child_id && s.school_id === k.school_id && new Date(s.starts_at).getTime() > now
          && (!s.classroom_id || s.classroom_id === roomOf.get(k.id)));
        const done = mine.filter((s) => s.child_id === k.id && new Date(s.starts_at).getTime() <= now).reverse();
        return (
          <section key={k.id} className="card space-y-3">
            <h2 className="h2">{k.first_name}</h2>
            {booking ? (
              <div className="space-y-2 rounded-lg bg-brand-light/50 p-3">
                <p className="font-medium">Booked: {when(booking)}{booking.location ? ` · ${booking.location}` : ''}</p>
                <ActionForm action={updateQuestions} className="space-y-2">
                  <input type="hidden" name="slot_id" value={booking.id} />
                  <Field label="Questions or topics for the teacher"><textarea name="questions" rows={3} maxLength={2000} defaultValue={booking.family_questions ?? ''} className="input" /></Field>
                  <SubmitButton className="btn-secondary btn-sm">Save questions</SubmitButton>
                </ActionForm>
                <form action={cancelBooking}><input type="hidden" name="slot_id" value={booking.id} /><button className="text-sm text-muted underline">Cancel this booking</button></form>
              </div>
            ) : open.length === 0 ? <p className="muted text-sm">No conference times are open right now. The school will add some before conference week.</p> : (
              <ActionForm action={bookSlot} className="space-y-3">
                <input type="hidden" name="child_id" value={k.id} />
                <fieldset className="grid gap-2 sm:grid-cols-2">
                  <legend className="label">Choose a time</legend>
                  {open.slice(0, 40).map((s, i) => (
                    <label key={s.id} className="flex items-center gap-2 rounded-lg border border-rule p-2 text-sm">
                      <input type="radio" name="slot_id" value={s.id} required defaultChecked={i === 0} /> {when(s)}{s.location ? ` · ${s.location}` : ''}
                    </label>
                  ))}
                </fieldset>
                <Field label="Anything you’d like to talk about? (optional)"><textarea name="questions" rows={2} maxLength={2000} className="input" /></Field>
                <SubmitButton pendingText="Booking…">Book this time</SubmitButton>
              </ActionForm>
            )}
            {done.map((s) => {
              const sum = (sums ?? []).find((x) => x.slot_id === s.id);
              return (
                <div key={s.id} className="border-t border-rule pt-3 text-sm">
                  <div className="font-medium">Conference on {when(s)}</div>
                  {sum ? (<>
                    {sum.summary && <p className="mt-1 whitespace-pre-line">{sum.summary}</p>}
                    {sum.next_steps && <><div className="label mt-2">Next steps</div><p className="whitespace-pre-line">{sum.next_steps}</p></>}
                  </>) : <p className="muted">The teacher hasn’t shared a summary yet.</p>}
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
