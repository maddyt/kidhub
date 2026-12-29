import Link from 'next/link';
import { requireStaff } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { isMissingSchema } from '@/lib/montessori/data.ts';
import { OPS_NOTE } from '@/lib/ops/common.ts';
import { qrDataUrl } from '@/lib/ops/qr.ts';
import { appOrigin } from '@/lib/origin.ts';
import { formatDateTime } from '@/lib/domain/time.ts';
import { PageHeader, Notice, Badge, Field, Empty } from '@/components/ui.tsx';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { createKiosk, revokeKiosk, saveQuestions, newCheckinCode } from './actions.ts';

export const metadata = { title: 'Front-door check-in' };

/** Set up family self check-in (PRD F12): kiosk tablets, today's phone QR code and health questions. */
export default async function FrontDoorPage() {
  const ctx = await requireStaff();
  const supabase = await supabaseServer();
  const [{ data: school, error }, { data: devices }, code] = await Promise.all([
    supabase.from('schools').select('checkin_questions').eq('id', ctx.school.id).single(),
    ctx.isAdmin ? supabase.from('kiosk_devices').select('id, name, created_at, last_used_at, revoked_at').eq('school_id', ctx.school.id).order('created_at', { ascending: false })
      : Promise.resolve({ data: [] as any[] }),
    supabase.rpc('staff_checkin_code', { p_school: ctx.school.id }),
  ]);
  if (error) return (<div><PageHeader title="Front-door check-in" /><Notice tone="amber">{isMissingSchema(error) ? OPS_NOTE : error.message}</Notice></div>);
  const phoneUrl = code.data ? `${await appOrigin()}/checkin?s=${ctx.school.id}&c=${code.data}` : null;
  const qr = phoneUrl ? await qrDataUrl(phoneUrl) : null;

  return (
    <div className="space-y-5">
      <PageHeader title="Front-door check-in" subtitle="Families check their children in and out themselves, on a tablet by the door or on their own phone. Arrivals show up on Attendance straight away."
        actions={<Link href="/attendance" className="btn-secondary btn-sm">Attendance</Link>} />
      <Notice tone="brand">Each family member gets their own 6-digit PIN under <b>Account</b> in their app (or on the Home page). Only full-access guardians can check children in or out, and pickup is recorded under their name.</Notice>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card space-y-3">
          <h2 className="h2">Phone check-in</h2>
          <p className="muted text-sm">Print this or show it on the kiosk. Families scan it with their phone camera and sign in. It changes every day, so a photo of it stops working tomorrow.</p>
          {qr && <img src={qr} alt="Today’s check-in QR code" className="w-48 rounded-lg border border-rule" />}
          {ctx.isAdmin && <form action={newCheckinCode}><button className="btn-secondary btn-sm">Make a new code now</button></form>}
        </section>

        <section className="card space-y-3">
          <h2 className="h2">Health questions at check-in</h2>
          <p className="muted text-sm">Asked before each check-in. Any “yes” stops the check-in and asks the family to speak to a staff member. One question per line, up to 6. Leave empty for none.</p>
          {ctx.isAdmin ? (
            <ActionForm action={saveQuestions} className="space-y-2">
              <textarea name="questions" rows={4} className="input" defaultValue={(school?.checkin_questions ?? []).join('\n')}
                placeholder={'Has your child had a fever in the last 24 hours?\nHas your child vomited or had diarrhea in the last 24 hours?'} />
              <SubmitButton className="btn-secondary btn-sm">Save questions</SubmitButton>
            </ActionForm>
          ) : (school?.checkin_questions ?? []).length ? <ul className="list-disc pl-5 text-sm">{school!.checkin_questions.map((q: string) => <li key={q}>{q}</li>)}</ul> : <p className="text-sm">None.</p>}
        </section>
      </div>

      {ctx.isAdmin && (
        <section className="card space-y-3">
          <h2 className="h2">Kiosk tablets</h2>
          <p className="muted text-sm">Open the link on the tablet at your front door and add it to its home screen. No one signs in on the tablet. Anyone with the link can see the PIN pad, so keep it on school devices and remove it if a tablet is lost.</p>
          <ActionForm action={createKiosk} className="flex flex-wrap items-end gap-3">
            <Field label="Name"><input name="name" className="input" placeholder="Front door" maxLength={60} /></Field>
            <SubmitButton>Create kiosk link</SubmitButton>
          </ActionForm>
          {(devices ?? []).length === 0 ? <Empty>No kiosks yet.</Empty> : (
            <ul className="divide-y divide-rule text-sm">{(devices ?? []).map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="flex items-center gap-2"><b>{d.name}</b> {d.revoked_at ? <Badge>Removed</Badge> : <Badge tone="green">Active</Badge>}</span>
                <span className="flex items-center gap-3 text-xs text-muted">
                  {d.last_used_at ? `last used ${formatDateTime(d.last_used_at, ctx.school.timezone)}` : 'not used yet'}
                  {!d.revoked_at && <form action={revokeKiosk}><input type="hidden" name="id" value={d.id} /><button className="text-danger underline">Remove</button></form>}
                </span>
              </li>
            ))}</ul>
          )}
        </section>
      )}
    </div>
  );
}
