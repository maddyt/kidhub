import { FIELD_TYPES, FIELD_TYPE_LABEL, FORM_KINDS, FORM_KIND_LABEL, type FormField, type FormKind } from '@/lib/domain/forms.ts';
import { Field } from '@/components/ui.tsx';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { saveForm } from './actions.ts';

/** The form builder: one row per question, plus a few blank rows to add more (save to get more blank rows). */
export function FormEditor({ form }: { form?: { id: string; title: string; kind: FormKind; intro: string | null; requires_signature: boolean; fields: FormField[] } }) {
  const rows: (FormField | null)[] = [...(form?.fields ?? []), null, null, null, ...(form ? [] : [null, null])];
  return (
    <ActionForm action={saveForm} className="grid gap-3">
      {form && <input type="hidden" name="id" value={form.id} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Title" className="sm:col-span-2"><input name="title" required maxLength={120} defaultValue={form?.title} className="input" placeholder="Field trip permission" /></Field>
        <Field label="Kind"><select name="kind" defaultValue={form?.kind ?? 'general'} className="input">{FORM_KINDS.map((k) => <option key={k} value={k}>{FORM_KIND_LABEL[k]}</option>)}</select></Field>
      </div>
      <Field label="Introduction for families (optional)"><textarea name="intro" rows={2} maxLength={4000} defaultValue={form?.intro ?? ''} className="input" /></Field>
      <div>
        <div className="label">Questions</div>
        <div className="space-y-2">
          {rows.map((f, i) => (
            <div key={i} className="grid gap-2 rounded-lg border border-rule p-2 sm:grid-cols-[1fr_10rem_12rem_7rem]">
              <input type="hidden" name="f_key" value={f?.key ?? ''} />
              <input name="f_label" defaultValue={f?.label ?? ''} maxLength={300} className="input" placeholder={f ? '' : 'New question (leave blank to skip)'} aria-label={`Question ${i + 1}`} />
              <select name="f_type" defaultValue={f?.type ?? 'text'} className="input" aria-label={`Question ${i + 1} type`}>
                {FIELD_TYPES.map((t) => <option key={t} value={t}>{FIELD_TYPE_LABEL[t]}</option>)}
              </select>
              <input name="f_options" defaultValue={f?.options?.join(', ') ?? ''} className="input" placeholder="Choices, comma-separated" aria-label={`Question ${i + 1} choices`} />
              <select name="f_required" defaultValue={f?.required ? 'yes' : 'no'} className="input" aria-label={`Question ${i + 1} required`}>
                <option value="no">Optional</option><option value="yes">Required</option>
              </select>
            </div>
          ))}
        </div>
        <p className="muted mt-1 text-xs">To remove a question, clear its text. Save to get more blank rows. “Choose one” needs its choices.</p>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="requires_signature" defaultChecked={form?.requires_signature ?? true} /> Families sign it (typed name and a drawn signature)</label>
      <div><SubmitButton>{form ? 'Save form' : 'Create form'}</SubmitButton></div>
    </ActionForm>
  );
}
