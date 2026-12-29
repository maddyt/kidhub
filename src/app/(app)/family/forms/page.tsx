import { requireFamily } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { loadFamilyChildren } from '@/lib/data/family.ts';
import { OPS_FAMILY_NOTE } from '@/lib/ops/common.ts';
import { parseFields, requestState, REQUEST_LABEL, REQUEST_TONE, type FormField } from '@/lib/domain/forms.ts';
import { dayIn, formatDate, formatDateTime } from '@/lib/domain/time.ts';
import { PageHeader, Empty, Notice, Badge, Field } from '@/components/ui.tsx';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { SignaturePad } from '@/components/ops/SignaturePad.tsx';
import { submitForm } from './actions.ts';

export const metadata = { title: 'Forms' };

function Question({ f }: { f: FormField }) {
  const name = `a_${f.key}`, label = `${f.label}${f.required ? ' *' : ''}`;
  if (f.type === 'checkbox') return <label className="flex items-start gap-2 text-sm"><input type="checkbox" name={name} required={f.required} className="mt-1" /> <span>{label}</span></label>;
  if (f.type === 'yes_no') return (
    <fieldset><legend className="label">{label}</legend><div className="flex gap-4 text-sm">
      <label className="flex items-center gap-1.5"><input type="radio" name={name} value="yes" required={f.required} /> Yes</label>
      <label className="flex items-center gap-1.5"><input type="radio" name={name} value="no" /> No</label>
    </div></fieldset>
  );
  if (f.type === 'choice') return <Field label={label}><select name={name} required={f.required} className="input"><option value="">Choose…</option>{(f.options ?? []).map((o) => <option key={o}>{o}</option>)}</select></Field>;
  if (f.type === 'long') return <Field label={label}><textarea name={name} rows={3} maxLength={4000} required={f.required} className="input" /></Field>;
  if (f.type === 'date') return <Field label={label}><input type="date" name={name} required={f.required} className="input" /></Field>;
  return <Field label={label}><input name={name} maxLength={4000} required={f.required} className="input" /></Field>;
}

/** Forms the school asked this family to fill in and sign (PRD F11), and copies of the ones already signed. */
export default async function FamilyFormsPage() {
  const ctx = await requireFamily();
  const supabase = await supabaseServer();
  const kids = (await loadFamilyChildren(supabase, ctx)).filter((k) => k.access === 'full');
  const ids = kids.length ? kids.map((k) => k.id) : ['00000000-0000-0000-0000-000000000000'];
  const { data, error } = await supabase.from('form_requests')
    .select('id, child_id, due_on, created_at, form:form_templates(title, intro, fields, requires_signature, archived), form_responses(id, signed_at, signer_name)')
    .in('child_id', ids).order('created_at', { ascending: false });
  const tz = kids[0]?.timezone ?? 'UTC';
  const today = dayIn(tz);
  const one = (x: any) => (Array.isArray(x) ? x[0] : x);
  const rows = ((data ?? []) as any[]).map((r) => {
    const resp = one(r.form_responses);
    return { ...r, form: one(r.form), resp, state: requestState({ due_on: r.due_on, signed_at: resp?.signed_at }, today) };
  });
  const open = rows.filter((r) => !r.resp && !r.form?.archived), done = rows.filter((r) => r.resp);
  const childName = (id: string) => kids.find((k) => k.id === id)?.first_name ?? '';

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader title="Forms" subtitle="Forms from your child’s school. Once signed, a form can’t be changed; you can always download a copy." />
      {error ? <Notice tone="amber">{OPS_FAMILY_NOTE}</Notice> : kids.length === 0 ? <Empty>No children linked to your account.</Empty> : (
        <>
          {open.length === 0 ? <Empty>Nothing to fill in. Thank you!</Empty> : open.map((r) => (
            <section key={r.id} id={r.id} className="card space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="h2">{r.form.title} <span className="muted text-sm font-normal">· {childName(r.child_id)}</span></h2>
                <span className="flex items-center gap-2"><Badge tone={REQUEST_TONE[r.state as keyof typeof REQUEST_TONE]}>{REQUEST_LABEL[r.state as keyof typeof REQUEST_LABEL]}</Badge>{r.due_on && <span className="text-xs text-muted">due {formatDate(r.due_on)}</span>}</span>
              </div>
              {r.form.intro && <p className="muted whitespace-pre-line text-sm">{r.form.intro}</p>}
              <ActionForm action={submitForm} className="grid gap-3">
                <input type="hidden" name="request_id" value={r.id} />
                {parseFields(r.form.fields).map((f) => <Question key={f.key} f={f} />)}
                {r.form.requires_signature && (
                  <div className="grid gap-2 border-t border-rule pt-3">
                    <Field label="Your full name"><input name="signature_name" required minLength={2} maxLength={120} defaultValue={ctx.fullName} className="input" autoComplete="name" /></Field>
                    <div><div className="label">Signature</div><SignaturePad /></div>
                  </div>
                )}
                <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="confirm" required className="mt-1" /> <span>I am {childName(r.child_id)}’s parent or guardian and the answers above are correct{r.form.requires_signature ? '. I agree my typed name and drawing are my signature' : ''}.</span></label>
                <div><SubmitButton pendingText="Signing…">{r.form.requires_signature ? 'Sign and send' : 'Send'}</SubmitButton></div>
              </ActionForm>
            </section>
          ))}
          {done.length > 0 && (
            <section className="card">
              <h2 className="h2 mb-2">Signed</h2>
              <ul className="divide-y divide-rule text-sm">{done.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>{r.form?.title ?? 'Form'} <span className="text-muted">· {childName(r.child_id)}</span></span>
                  <span className="text-xs text-muted">{r.resp.signer_name}, {formatDateTime(r.resp.signed_at, tz)} · <a href={`/api/forms/${r.resp.id}/pdf`} className="text-brand underline">Download PDF</a></span>
                </li>
              ))}</ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
