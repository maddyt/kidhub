import Link from 'next/link';
import { requireAdmin } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { isMissingSchema } from '@/lib/montessori/data.ts';
import { OPS_NOTE } from '@/lib/ops/common.ts';
import { OPEN_STAGES, STAGES, STAGE_LABEL, STAGE_TONE, waitlistOrder, isStage, type Stage } from '@/lib/ops/admissions.ts';
import { appOrigin } from '@/lib/origin.ts';
import { addDays, dayIn, formatDate, formatDateTime, ageLabel } from '@/lib/domain/time.ts';
import { PageHeader, Notice, Badge, Field, Empty } from '@/components/ui.tsx';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { CopyField } from '@/components/CopyField.tsx';
import { saveAdmissionsSettings, addApplicant, addTourSlots, deleteTourSlot, moveOnWaitlist } from './actions.ts';

export const metadata = { title: 'Admissions' };

/** Inquiries, tours, waitlist and enrolment (PRD F18). Directors only. */
export default async function AdmissionsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requireAdmin();
  const sp = await searchParams;
  const supabase = await supabaseServer();
  const today = dayIn(ctx.school.timezone);
  const [{ data: school, error }, { data: apps }, { data: slots }, { data: rooms }, { data: kids }] = await Promise.all([
    supabase.from('schools').select('admissions_open, admissions_intro').eq('id', ctx.school.id).single(),
    supabase.from('applicants').select('id, stage, child_first, child_last, birth_date, desired_start, program, parent_name, waitlist_rank, created_at, tour_bookings(slot:tour_slots(starts_at))')
      .eq('school_id', ctx.school.id).order('created_at', { ascending: false }),
    supabase.from('tour_slots').select('id, starts_at, minutes, capacity, tour_bookings(applicant:applicants(child_first, child_last))')
      .eq('school_id', ctx.school.id).gte('starts_at', new Date(Date.now() - 864e5).toISOString()).order('starts_at'),
    supabase.from('classrooms').select('id, name, capacity').eq('school_id', ctx.school.id).order('name'),
    supabase.from('children').select('classroom_id').eq('school_id', ctx.school.id).eq('status', 'enrolled'),
  ]);
  if (error) return (<div><PageHeader title="Admissions" /><Notice tone="amber">{isMissingSchema(error) ? OPS_NOTE : error.message}</Notice></div>);
  const one = (x: any) => (Array.isArray(x) ? x[0] : x);
  const all = (apps ?? []) as any[];
  const stage: Stage | 'open' = sp.stage && isStage(sp.stage) ? sp.stage : 'open';
  const shown = stage === 'waitlist' ? waitlistOrder(all.filter((a) => a.stage === 'waitlist'))
    : all.filter((a) => (stage === 'open' ? OPEN_STAGES.includes(a.stage) : a.stage === stage));
  const count = (s: Stage) => all.filter((a) => a.stage === s).length;
  const link = `${await appOrigin()}/apply/${ctx.school.id}`;
  const enrolledIn = (room: string) => (kids ?? []).filter((k) => k.classroom_id === room).length;

  return (
    <div className="space-y-5">
      <PageHeader title="Admissions" subtitle="Inquiries from your website, tours, the waiting list and enrolment." />

      <div className="flex flex-wrap gap-2 text-sm">
        <Link href="/admissions" className={`rounded-full border px-3 py-1 ${stage === 'open' ? 'border-brand bg-brand text-white' : 'border-rule'}`}>In progress · {all.filter((a) => OPEN_STAGES.includes(a.stage)).length}</Link>
        {STAGES.map((s) => (
          <Link key={s} href={`/admissions?stage=${s}`} className={`rounded-full border px-3 py-1 ${stage === s ? 'border-brand bg-brand text-white' : 'border-rule'}`}>{STAGE_LABEL[s]} · {count(s)}</Link>
        ))}
      </div>

      <section className="card">
        {shown.length === 0 ? <Empty>{all.length ? 'No one here.' : school?.admissions_open ? 'No inquiries yet. Share your inquiry link below.' : 'Switch on online inquiries below, then add the link to your website.'}</Empty> : (
          <ul className="divide-y divide-rule">{shown.map((a, i) => {
            const tour = one(one(a.tour_bookings)?.slot)?.starts_at;
            return (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <Link href={`/admissions/${a.id}`} className="font-medium hover:underline">{a.child_first} {a.child_last}</Link>
                  <span className="ml-2"><Badge tone={STAGE_TONE[a.stage as Stage]}>{STAGE_LABEL[a.stage as Stage]}</Badge></span>
                  <span className="block text-xs text-muted">{[a.parent_name, a.birth_date && ageLabel(a.birth_date, today), a.program, a.desired_start && `start ${formatDate(a.desired_start)}`, tour && `tour ${formatDateTime(tour, ctx.school.timezone)}`].filter(Boolean).join(' · ')}</span>
                </span>
                {stage === 'waitlist' ? (
                  <span className="flex items-center gap-1 text-xs">
                    <span className="mr-2 text-muted">#{i + 1}</span>
                    <form action={moveOnWaitlist}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="dir" value="up" /><button disabled={i === 0} className="btn-secondary btn-sm disabled:opacity-30" aria-label="Move up">↑</button></form>
                    <form action={moveOnWaitlist}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="dir" value="down" /><button disabled={i === shown.length - 1} className="btn-secondary btn-sm disabled:opacity-30" aria-label="Move down">↓</button></form>
                  </span>
                ) : <span className="text-xs text-muted">{formatDate(a.created_at.slice(0, 10))}</span>}
              </li>
            );
          })}</ul>
        )}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card space-y-3">
          <h2 className="h2">Tour times</h2>
          <p className="muted text-sm">Families book these from the page they see after sending an inquiry.</p>
          <ActionForm action={addTourSlots} className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:items-end" resetOnSuccess>
            <Field label="Day"><input type="date" name="day" min={today} defaultValue={addDays(today, 7)} className="input" /></Field>
            <Field label="Times"><input name="times" placeholder="9:30, 10:30" className="input" /></Field>
            <Field label="Minutes"><input name="minutes" type="number" min={10} max={180} defaultValue={30} className="input" /></Field>
            <Field label="Families each"><input name="capacity" type="number" min={1} max={30} defaultValue={3} className="input" /></Field>
            <div className="col-span-2 sm:col-span-4"><SubmitButton className="btn-secondary btn-sm">Add tour times</SubmitButton></div>
          </ActionForm>
          {(slots ?? []).length === 0 ? <p className="muted text-sm">No upcoming tours.</p> : (
            <ul className="divide-y divide-rule text-sm">{(slots ?? []).map((s: any) => {
              const booked = (s.tour_bookings ?? []).map((b: any) => one(b.applicant)).filter(Boolean);
              return (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                  <span><b>{formatDateTime(s.starts_at, ctx.school.timezone)}</b> · {booked.length}/{s.capacity}
                    {booked.length > 0 && <span className="block text-xs text-muted">{booked.map((a: any) => `${a.child_first} ${a.child_last}`).join(', ')}</span>}</span>
                  <form action={deleteTourSlot}><input type="hidden" name="id" value={s.id} /><button className="text-xs text-muted underline">Remove</button></form>
                </li>
              );
            })}</ul>
          )}
        </section>

        <section className="card space-y-3">
          <h2 className="h2">Places</h2>
          {(rooms ?? []).length === 0 ? <p className="muted text-sm">No classrooms yet.</p> : (
            <ul className="space-y-1 text-sm">{(rooms ?? []).map((r) => {
              const n = enrolledIn(r.id), left = r.capacity ? r.capacity - n : null;
              return <li key={r.id} className="flex justify-between"><span>{r.name}</span><span className={left !== null && left <= 0 ? 'text-danger' : 'text-muted'}>{n} enrolled{r.capacity ? ` of ${r.capacity} · ${Math.max(0, left!)} open` : ''}</span></li>;
            })}</ul>
          )}
          <p className="muted text-xs">Set each classroom’s capacity in Settings.</p>
        </section>
      </div>

      <section className="card space-y-3">
        <h2 className="h2">Online inquiries</h2>
        <ActionForm action={saveAdmissionsSettings} className="space-y-3">
          <label className="flex items-center gap-2"><input type="checkbox" name="open" defaultChecked={!!school?.admissions_open} /> Take inquiries online</label>
          <Field label="Welcome text on the inquiry page (optional)"><textarea name="intro" rows={3} maxLength={2000} defaultValue={school?.admissions_intro ?? ''} className="input" placeholder="Thank you for your interest in our school! Tell us a little about your family and we’ll be in touch." /></Field>
          <SubmitButton className="btn-secondary btn-sm">Save</SubmitButton>
        </ActionForm>
        {school?.admissions_open && (
          <div className="space-y-2 text-sm">
            <div className="label">Link for your website or social media</div>
            <CopyField value={link} />
            <div className="label">Or embed the form in your website</div>
            <CopyField value={`<iframe src="${link}" style="width:100%;height:900px;border:0" title="Inquiry form"></iframe>`} />
          </div>
        )}
      </section>

      <details className="card">
        <summary className="cursor-pointer font-medium">Add an inquiry by hand (phone call, walk-in)</summary>
        <ActionForm action={addApplicant} resetOnSuccess className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Child’s first name"><input name="child_first" required className="input" /></Field>
          <Field label="Child’s last name"><input name="child_last" required className="input" /></Field>
          <Field label="Date of birth"><input name="birth_date" type="date" className="input" /></Field>
          <Field label="Hoping to start"><input name="desired_start" type="date" className="input" /></Field>
          <Field label="Parent’s name"><input name="parent_name" required className="input" /></Field>
          <Field label="Email"><input name="email" type="email" required className="input" /></Field>
          <Field label="Phone"><input name="phone" className="input" /></Field>
          <div className="sm:col-span-2"><SubmitButton className="btn-secondary btn-sm">Add</SubmitButton></div>
        </ActionForm>
      </details>
    </div>
  );
}
