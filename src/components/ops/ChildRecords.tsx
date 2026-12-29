import Link from 'next/link';
import type { SupabaseClient } from '@supabase/supabase-js';
import { signPhotos } from '@/lib/data/media.ts';
import { HEALTH_KINDS, HEALTH_LABEL, HEALTH_STATE_LABEL, HEALTH_STATE_TONE, REQUEST_LABEL, REQUEST_TONE, healthState, requestState, type HealthKind } from '@/lib/domain/forms.ts';
import { formatDate, formatDateTime } from '@/lib/domain/time.ts';
import { Badge, Field } from '@/components/ui.tsx';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { addHealthRecord, deleteHealthRecord } from '@/app/(app)/health/actions.ts';

/** The add-a-record form, for staff on the child page and for families on their Health page. */
export function HealthRecordForm({ childId, kids }: { childId?: string; kids?: { id: string; first_name: string }[] }) {
  return (
    <ActionForm action={addHealthRecord} resetOnSuccess className="grid gap-3 sm:grid-cols-2">
      {childId ? <input type="hidden" name="child_id" value={childId} /> : (kids?.length ?? 0) > 1 ? (
        <Field label="Child"><select name="child_id" className="input">{kids!.map((k) => <option key={k.id} value={k.id}>{k.first_name}</option>)}</select></Field>
      ) : <input type="hidden" name="child_id" value={kids?.[0]?.id ?? ''} />}
      <Field label="Kind"><select name="kind" className="input">{HEALTH_KINDS.map((k) => <option key={k} value={k}>{HEALTH_LABEL[k]}</option>)}</select></Field>
      <Field label="Title (optional)"><input name="title" maxLength={120} className="input" placeholder="e.g. 4-year well-child visit" /></Field>
      <Field label="Date of record (optional)"><input name="issued_on" type="date" className="input" /></Field>
      <Field label="Expires (optional)"><input name="expires_on" type="date" className="input" /></Field>
      <Field label="Document (optional: PDF or photo)"><input name="file" type="file" accept="application/pdf,image/jpeg,image/png,image/heic,image/webp" className="input py-1.5" /></Field>
      <Field label="Notes (optional)" className="sm:col-span-2"><input name="notes" maxLength={2000} className="input" /></Field>
      <div className="sm:col-span-2"><SubmitButton>Add record</SubmitButton></div>
    </ActionForm>
  );
}

/**
 * A child's forms and health records (PRD F11): what's been signed (with PDFs), what's outstanding, and health
 * records with their expiry. Renders a short note before 0007_operations.sql is run.
 */
export async function ChildRecords({ supabase, childId, today, tz, viewerId, canAdd, family = false }: {
  supabase: SupabaseClient; childId: string; today: string; tz: string; viewerId: string; canAdd: boolean; family?: boolean;
}) {
  const [{ data: reqs, error }, { data: recs }, { data: child }] = await Promise.all([
    supabase.from('form_requests').select('id, due_on, form:form_templates(title), form_responses(id, signed_at, signer_name)').eq('child_id', childId).order('created_at', { ascending: false }),
    supabase.from('health_records').select('id, kind, title, issued_on, expires_on, file_path, notes, added_by, created_at').eq('child_id', childId).order('created_at', { ascending: false }),
    supabase.from('children').select('school_id, photo_consent, school:schools(required_health)').eq('id', childId).maybeSingle(),
  ]);
  if (error) return null;
  const one = (x: any) => (Array.isArray(x) ? x[0] : x);
  const required = (one(child?.school)?.required_health ?? []) as HealthKind[];
  const urls = await signPhotos(supabase, (recs ?? []).map((r) => r.file_path));
  const forms = ((reqs ?? []) as any[]).map((r) => {
    const resp = one(r.form_responses);
    return { id: r.id, title: one(r.form)?.title ?? 'Form', due_on: r.due_on, resp, state: requestState({ due_on: r.due_on, signed_at: resp?.signed_at }, today) };
  });

  return (
    <section id="health" className="card space-y-4">
      <div>
        <h2 className="h2 mb-2 flex flex-wrap items-center gap-2">Forms {child?.photo_consent === false && <Badge tone="red">No photos: family declined photo consent</Badge>}</h2>
        {forms.length === 0 ? <p className="muted text-sm">No forms sent yet.</p> : (
          <ul className="divide-y divide-rule text-sm">{forms.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
              <span className="flex items-center gap-2">{f.title} <Badge tone={REQUEST_TONE[f.state]}>{REQUEST_LABEL[f.state]}</Badge>
                {!f.resp && f.due_on && <span className="text-xs text-muted">due {formatDate(f.due_on)}</span>}</span>
              {f.resp ? <span className="text-xs text-muted">{f.resp.signer_name}, {formatDateTime(f.resp.signed_at, tz)} · <a href={`/api/forms/${f.resp.id}/pdf`} className="text-brand underline">PDF</a></span>
                : family ? <Link href={`/family/forms#${f.id}`} className="text-xs text-brand underline">Fill in</Link> : null}
            </li>
          ))}</ul>
        )}
      </div>
      <div>
        <h2 className="h2 mb-2">Health records</h2>
        {required.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2 text-sm">{required.map((k) => {
            const s = healthState(recs ?? [], k, today);
            return <Badge key={k} tone={HEALTH_STATE_TONE[s.state]}>{HEALTH_LABEL[k]}: {HEALTH_STATE_LABEL[s.state]}{s.expires_on ? ` (${formatDate(s.expires_on)})` : ''}</Badge>;
          })}</div>
        )}
        {(recs ?? []).length === 0 ? <p className="muted text-sm">No health records yet.</p> : (
          <ul className="divide-y divide-rule text-sm">{(recs ?? []).map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
              <span>
                <span className="font-medium">{r.title}</span> <span className="text-xs text-muted">{HEALTH_LABEL[r.kind as HealthKind]}</span>
                <span className="block text-xs text-muted">{[r.issued_on && `dated ${formatDate(r.issued_on)}`, r.expires_on && `expires ${formatDate(r.expires_on)}`, r.notes].filter(Boolean).join(' · ')}</span>
              </span>
              <span className="flex items-center gap-3 text-xs">
                {r.file_path && urls.get(r.file_path) && <a href={urls.get(r.file_path)} target="_blank" rel="noreferrer" className="text-brand underline">Document</a>}
                {(!family || r.added_by === viewerId) && <form action={deleteHealthRecord}><input type="hidden" name="id" value={r.id} /><button className="text-muted underline">Delete</button></form>}
              </span>
            </li>
          ))}</ul>
        )}
        {canAdd && (
          <details className="mt-3">
            <summary className="cursor-pointer text-sm font-medium text-brand">Add a health record</summary>
            <div className="mt-2"><HealthRecordForm childId={childId} /></div>
          </details>
        )}
      </div>
    </section>
  );
}
