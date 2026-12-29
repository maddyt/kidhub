import { headers } from 'next/headers';
import { supabaseAnon } from '@/lib/supabase/anon.ts';
import { Field } from '@/components/ui.tsx';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { submitInquiry } from '../actions.ts';

export const metadata = { title: 'Enquire', robots: { index: false } };
export const dynamic = 'force-dynamic';

/**
 * A school's public inquiry form (PRD F18.1). Works on its own or embedded in the school's website
 * (<iframe src=".../apply/<school>">): this is the one page that may be framed.
 */
export default async function ApplyPage({ params }: { params: Promise<{ school: string }> }) {
  await headers();
  const { school } = await params;
  const { data } = /^[0-9a-f-]{36}$/i.test(school) ? await supabaseAnon().rpc('admissions_page', { p_school: school }) : { data: null };
  const page = (data ?? [])[0] as { school_name: string; address: string | null; intro: string | null; programs: string[] } | undefined;
  if (!page) return (
    <main className="mx-auto max-w-lg p-6"><div className="card"><h1 className="h1">Inquiries are closed</h1><p className="muted mt-2">This school isn’t taking inquiries online right now. Please contact the school directly.</p></div></main>
  );
  return (
    <main className="mx-auto max-w-lg space-y-4 p-4 sm:p-6">
      <header>
        <h1 className="h1">{page.school_name}</h1>
        {page.address && <p className="muted text-sm">{page.address}</p>}
      </header>
      {page.intro && <p className="whitespace-pre-line">{page.intro}</p>}
      <ActionForm action={submitInquiry} className="card grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="school_id" value={school} />
        {/* Bots fill this in; people never see it. */}
        <div aria-hidden="true" className="absolute -left-[9999px]"><label>Website <input name="website" tabIndex={-1} autoComplete="off" /></label></div>
        <Field label="Child’s first name"><input name="child_first" required maxLength={60} className="input" /></Field>
        <Field label="Child’s last name"><input name="child_last" required maxLength={60} className="input" /></Field>
        <Field label="Date of birth"><input name="birth_date" type="date" className="input" /></Field>
        <Field label="Hoping to start"><input name="desired_start" type="date" className="input" /></Field>
        {page.programs.length > 0 && (
          <Field label="Program (optional)" className="sm:col-span-2"><select name="program" className="input"><option value="">Not sure yet</option>{page.programs.map((p) => <option key={p}>{p}</option>)}</select></Field>
        )}
        <Field label="Your name" className="sm:col-span-2"><input name="parent_name" required maxLength={120} autoComplete="name" className="input" /></Field>
        <Field label="Email"><input name="email" type="email" required maxLength={200} autoComplete="email" className="input" /></Field>
        <Field label="Phone (optional)"><input name="phone" type="tel" maxLength={40} autoComplete="tel" className="input" /></Field>
        <Field label="Anything you’d like us to know? (optional)" className="sm:col-span-2"><textarea name="message" rows={3} maxLength={2000} className="input" /></Field>
        <p className="muted text-xs sm:col-span-2">The school uses these details only to reply to you about a place for your child.</p>
        <div className="sm:col-span-2"><SubmitButton pendingText="Sending…">Send inquiry</SubmitButton></div>
      </ActionForm>
    </main>
  );
}
