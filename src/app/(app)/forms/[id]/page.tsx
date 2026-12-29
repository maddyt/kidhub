import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireStaff } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { isMissingSchema } from '@/lib/montessori/data.ts';
import { OPS_NOTE } from '@/lib/ops/common.ts';
import { FORM_KIND_LABEL, parseFields, requestState, REQUEST_LABEL, REQUEST_TONE, type FormKind } from '@/lib/domain/forms.ts';
import { addDays, dayIn, formatDate, formatDateTime } from '@/lib/domain/time.ts';
import { PageHeader, Notice, Badge, Field, Empty } from '@/components/ui.tsx';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { FormEditor } from '../FormEditor.tsx';
import { archiveForm, assignForm, deleteForm, remindFamilies, unassign } from '../actions.ts';

export const metadata = { title: 'Form' };

export default async function FormPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireStaff();
  const supabase = await supabaseServer();
  const today = dayIn(ctx.school.timezone);
  const { data: form, error } = await supabase.from('form_templates').select('id, title, kind, intro, fields, requires_signature, archived')
    .eq('id', id).eq('school_id', ctx.school.id).maybeSingle();
  if (error) return (<div><PageHeader title="Form" /><Notice tone="amber">{isMissingSchema(error) ? OPS_NOTE : error.message}</Notice></div>);
  if (!form) notFound();
  const [{ data: reqs }, { data: rooms }] = await Promise.all([
    supabase.from('form_requests').select('id, child_id, due_on, created_at, child:children(first_name, last_name, classroom_id), form_responses(id, signed_at, signer_name)')
      .eq('form_id', id).order('created_at'),
    supabase.from('classrooms').select('id, name').eq('school_id', ctx.school.id).order('name'),
  ]);
  const one = (x: any) => (Array.isArray(x) ? x[0] : x);
  const rows = ((reqs ?? []) as any[]).map((r) => {
    const resp = one(r.form_responses);
    return { ...r, child: one(r.child), resp, state: requestState({ due_on: r.due_on, signed_at: resp?.signed_at }, today) };
  }).sort((a, b) => (a.state === 'signed' ? 1 : 0) - (b.state === 'signed' ? 1 : 0) || (a.child?.first_name ?? '').localeCompare(b.child?.first_name ?? ''));
  const signed = rows.filter((r) => r.resp).length;
  const fields = parseFields(form.fields);

  return (
    <div className="space-y-5">
      <PageHeader title={form.title}
        subtitle={<span className="flex flex-wrap items-center gap-2"><Badge>{FORM_KIND_LABEL[form.kind as FormKind]}</Badge>{form.archived && <Badge>Archived</Badge>}<span>{rows.length ? `${signed} of ${rows.length} signed` : 'Not sent yet'}</span></span>}
        actions={<Link href="/forms" className="btn-secondary btn-sm">All forms</Link>} />

      {ctx.isAdmin && !form.archived && (
        <section className="card">
          <h2 className="h2 mb-2">Send to families</h2>
          <ActionForm action={assignForm} className="grid gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
            <input type="hidden" name="form_id" value={form.id} />
            <Field label="Who"><select name="classroom_id" className="input"><option value="">Every enrolled child</option>{(rooms ?? []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
            <Field label="Due (optional)"><input type="date" name="due_on" min={today} defaultValue={addDays(today, 14)} className="input" /></Field>
            <SubmitButton pendingText="Sending…">Send</SubmitButton>
          </ActionForm>
        </section>
      )}

      <section className="card">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="h2">Families</h2>
          {rows.some((r) => !r.resp) && (
            <ActionForm action={remindFamilies}><input type="hidden" name="form_id" value={form.id} /><SubmitButton className="btn-secondary btn-sm" pendingText="Sending…">Remind everyone who hasn’t signed</SubmitButton></ActionForm>
          )}
        </div>
        {rows.length === 0 ? <Empty>Not sent to anyone yet.</Empty> : (
          <ul className="divide-y divide-rule">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="flex items-center gap-2">
                  <Link href={`/children/${r.child_id}`} className="font-medium hover:underline">{r.child?.first_name} {r.child?.last_name}</Link>
                  <Badge tone={REQUEST_TONE[r.state as keyof typeof REQUEST_TONE]}>{REQUEST_LABEL[r.state as keyof typeof REQUEST_LABEL]}</Badge>
                  {!r.resp && r.due_on && <span className="text-xs text-muted">due {formatDate(r.due_on)}</span>}
                </span>
                {r.resp ? (
                  <span className="flex items-center gap-3 text-sm">
                    <span className="text-muted">{r.resp.signer_name}, {formatDateTime(r.resp.signed_at, ctx.school.timezone)}</span>
                    <a href={`/api/forms/${r.resp.id}/pdf`} className="text-brand underline">PDF</a>
                  </span>
                ) : (
                  <span className="flex items-center gap-3">
                    <ActionForm action={remindFamilies}><input type="hidden" name="form_id" value={form.id} /><input type="hidden" name="request_id" value={r.id} /><SubmitButton className="text-xs text-brand underline" pendingText="…">Remind</SubmitButton></ActionForm>
                    {ctx.isAdmin && <form action={unassign}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="form_id" value={form.id} /><button className="text-xs text-muted underline">Remove</button></form>}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2 className="h2 mb-2">Questions</h2>
        {form.intro && <p className="muted mb-2 whitespace-pre-line">{form.intro}</p>}
        <ol className="list-decimal space-y-1 pl-5 text-sm">{fields.map((f) => <li key={f.key}>{f.label}{f.required && <span className="text-danger"> *</span>}</li>)}</ol>
        {form.requires_signature && <p className="muted mt-2 text-sm">Signed with a typed name and a drawn signature.</p>}
      </section>

      {ctx.isAdmin && (
        <>
          <details className="card">
            <summary className="cursor-pointer font-medium">Edit form</summary>
            <div className="mt-3">
              <FormEditor form={{ id: form.id, title: form.title, kind: form.kind as FormKind, intro: form.intro, requires_signature: form.requires_signature, fields }} />
            </div>
          </details>
          <div className="flex flex-wrap gap-3">
            <form action={archiveForm}><input type="hidden" name="id" value={form.id} /><input type="hidden" name="archived" value={form.archived ? 'false' : 'true'} />
              <button className="btn-secondary btn-sm">{form.archived ? 'Restore form' : 'Archive form'}</button></form>
            {signed === 0 && <form action={deleteForm}><input type="hidden" name="id" value={form.id} /><button className="btn-secondary btn-sm text-danger">Delete form</button></form>}
          </div>
        </>
      )}
    </div>
  );
}
