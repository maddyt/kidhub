import Link from 'next/link';
import { requireFamily } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { loadFamilyChildren } from '@/lib/data/family.ts';
import { isCheckinCode } from '@/lib/ops/kiosk.ts';
import { dayIn, formatTime } from '@/lib/domain/time.ts';
import { PageHeader, Notice, Badge } from '@/components/ui.tsx';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { phoneCheck } from './actions.ts';

export const metadata = { title: 'Check in' };

/** Opened by scanning the QR code at the school's front door (PRD F12.2). */
export default async function PhoneCheckinPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requireFamily();
  const sp = await searchParams;
  const school = /^[0-9a-f-]{36}$/i.test(sp.s ?? '') ? sp.s! : '', code = sp.c ?? '';
  const supabase = await supabaseServer();
  const { data: qs, error } = school && isCheckinCode(code) ? await supabase.rpc('phone_checkin_questions', { p_school: school, p_code: code }) : { data: null, error: null };
  const kids = (await loadFamilyChildren(supabase, ctx)).filter((k) => k.access === 'full' && k.school_id === school);
  if (error || qs === null || !kids.length) return (
    <div className="mx-auto max-w-md space-y-4">
      <PageHeader title="Check in" />
      <Notice tone="amber">This check-in code isn’t valid any more. Scan the code at the front door again{kids.length ? '' : ', or ask the school to link your account to your child'}.</Notice>
      <Link href="/family" className="text-brand underline">Go to Home</Link>
    </div>
  );
  const questions = (qs ?? []) as string[];
  const tz = kids[0].timezone;
  const { data: att } = await supabase.from('attendance').select('child_id, check_in_at, check_out_at').in('child_id', kids.map((k) => k.id)).eq('day', dayIn(tz));

  return (
    <div className="mx-auto max-w-md space-y-4">
      <PageHeader title="Check in" subtitle={kids[0].school_name} />
      {kids.map((k) => {
        const a = (att ?? []).find((x) => x.child_id === k.id);
        const state = !a ? 'out' : a.check_out_at ? 'done' : 'in';
        return (
          <section key={k.id} className="card space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="h2">{k.first_name}</h2>
              {state === 'in' ? <Badge tone="green">Checked in {formatTime(a!.check_in_at, tz)}</Badge> : state === 'done' ? <Badge>Picked up {formatTime(a!.check_out_at, tz)}</Badge> : <Badge>Not here yet</Badge>}
            </div>
            {state === 'out' && (
              <ActionForm action={phoneCheck} className="space-y-3">
                <input type="hidden" name="school_id" value={school} /><input type="hidden" name="code" value={code} />
                <input type="hidden" name="child_id" value={k.id} /><input type="hidden" name="action" value="in" />
                {questions.map((q, i) => (
                  <fieldset key={i} className="rounded-lg bg-canvas p-2 text-sm">
                    <legend className="sr-only">{q}</legend>
                    <div>{q}</div>
                    <div className="mt-1 flex gap-4">
                      <label className="flex items-center gap-1.5"><input type="radio" name={`q${i}`} value="no" required /> No</label>
                      <label className="flex items-center gap-1.5"><input type="radio" name={`q${i}`} value="yes" /> Yes</label>
                    </div>
                  </fieldset>
                ))}
                <SubmitButton className="btn-primary w-full py-3" pendingText="Checking in…">Check in {k.first_name}</SubmitButton>
              </ActionForm>
            )}
            {state === 'in' && (
              <ActionForm action={phoneCheck}>
                <input type="hidden" name="school_id" value={school} /><input type="hidden" name="code" value={code} />
                <input type="hidden" name="child_id" value={k.id} /><input type="hidden" name="action" value="out" />
                <SubmitButton className="btn-primary w-full py-3" pendingText="Checking out…">Check out {k.first_name}</SubmitButton>
              </ActionForm>
            )}
          </section>
        );
      })}
    </div>
  );
}
