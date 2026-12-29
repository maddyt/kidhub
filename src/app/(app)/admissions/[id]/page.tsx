import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { STAGES, STAGE_LABEL, STAGE_TONE, type Stage } from '@/lib/ops/admissions.ts';
import { appOrigin } from '@/lib/origin.ts';
import { ageLabel, dayIn, formatDate, formatDateTime } from '@/lib/domain/time.ts';
import { PageHeader, Badge, Field } from '@/components/ui.tsx';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { CopyField } from '@/components/CopyField.tsx';
import { addNote, setStage, enrollApplicant } from '../actions.ts';

export const metadata = { title: 'Applicant' };

export default async function ApplicantPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireAdmin();
  const supabase = await supabaseServer();
  const { data: a } = await supabase.from('applicants').select('*, tour_bookings(slot:tour_slots(starts_at, minutes))').eq('id', id).eq('school_id', ctx.school.id).maybeSingle();
  if (!a) notFound();
  const [{ data: notes }, { data: rooms }, { data: invites }] = await Promise.all([
    supabase.from('applicant_notes').select('id, body, created_at, author:profiles(full_name)').eq('applicant_id', id).order('created_at', { ascending: false }),
    supabase.from('classrooms').select('id, name').eq('school_id', ctx.school.id).order('name'),
    a.child_id ? supabase.from('invitations').select('token, email').eq('child_id', a.child_id).is('accepted_at', null) : Promise.resolve({ data: [] as any[] }),
  ]);
  const origin = await appOrigin();
  const one = (x: any) => (Array.isArray(x) ? x[0] : x);
  const tour = one(one(a.tour_bookings)?.slot);
  const tz = ctx.school.timezone, today = dayIn(tz);

  return (
    <div className="space-y-5">
      <Link href="/admissions" className="muted hover:underline">← Admissions</Link>
      <PageHeader title={`${a.child_first} ${a.child_last}`} subtitle={<Badge tone={STAGE_TONE[a.stage as Stage]}>{STAGE_LABEL[a.stage as Stage]}</Badge>}
        actions={a.child_id ? <Link href={`/children/${a.child_id}`} className="btn-secondary btn-sm">Child’s page</Link> : undefined} />

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card space-y-1 text-sm">
          <h2 className="h2 mb-2">Details</h2>
          {a.birth_date && <div>Born {formatDate(a.birth_date)} ({ageLabel(a.birth_date, today)})</div>}
          {a.desired_start && <div>Hoping to start {formatDate(a.desired_start)}</div>}
          {a.program && <div>Program: {a.program}</div>}
          <div className="pt-2 font-medium">{a.parent_name}</div>
          <div><a href={`mailto:${a.email}`} className="text-brand underline">{a.email}</a>{a.phone ? ` · ${a.phone}` : ''}</div>
          {a.message && <p className="whitespace-pre-line rounded-lg bg-canvas p-2">{a.message}</p>}
          <div className="pt-2 text-muted">Inquiry {formatDateTime(a.created_at, tz)}{tour ? ` · Tour ${formatDateTime(tour.starts_at, tz)}` : ''}</div>
          <div className="pt-2"><div className="label">Family’s status page (to book or change a tour)</div><CopyField value={`${origin}/apply/status/${a.public_token}`} /></div>
        </section>

        <section className="card space-y-3">
          <h2 className="h2">Next step</h2>
          {a.stage !== 'enrolled' && (
            <div className="flex flex-wrap gap-2">{STAGES.filter((s) => s !== a.stage && s !== 'enrolled').map((s) => (
              <form key={s} action={setStage}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="stage" value={s} /><button className="btn-secondary btn-sm">{STAGE_LABEL[s]}</button></form>
            ))}</div>
          )}
          {a.child_id && (invites ?? []).length > 0 && (
            <div className="space-y-1 border-t border-rule pt-3 text-sm">
              <div className="font-medium">Enrolled. Send this link to {a.parent_name} so they can join KidHub:</div>
              {(invites ?? []).map((i: any) => <CopyField key={i.token} value={`${origin}/join/${i.token}`} />)}
            </div>
          )}
          {!a.child_id && a.stage !== 'declined' && (
            <ActionForm action={enrollApplicant} className="grid gap-3 border-t border-rule pt-3 sm:grid-cols-2">
              <input type="hidden" name="applicant_id" value={a.id} />
              <Field label="Classroom"><select name="classroom_id" className="input"><option value="">Choose later</option>{(rooms ?? []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
              <Field label="Start date"><input type="date" name="start" defaultValue={a.desired_start ?? ''} className="input" /></Field>
              <div className="sm:col-span-2"><SubmitButton pendingText="Enrolling…">Enroll {a.child_first}</SubmitButton>
                <p className="muted mt-1 text-xs">Adds {a.child_first} to Children and makes a join link for {a.parent_name}.</p></div>
            </ActionForm>
          )}
        </section>
      </div>

      <section className="card space-y-3">
        <h2 className="h2">Notes</h2>
        <ActionForm action={addNote} resetOnSuccess className="space-y-2">
          <input type="hidden" name="applicant_id" value={a.id} />
          <textarea name="body" rows={2} maxLength={4000} className="input" placeholder="Called, left a message…" />
          <SubmitButton className="btn-secondary btn-sm">Add note</SubmitButton>
        </ActionForm>
        <ul className="space-y-2 text-sm">{(notes ?? []).map((n: any) => (
          <li key={n.id}><div className="text-xs text-muted">{one(n.author)?.full_name ?? 'Someone'} · {formatDateTime(n.created_at, tz)}</div><p className="whitespace-pre-line">{n.body}</p></li>
        ))}</ul>
      </section>
    </div>
  );
}
