import Link from 'next/link';
import { requireStaff } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { isMissingSchema } from '@/lib/montessori/data.ts';
import { OPS_NOTE } from '@/lib/ops/common.ts';
import { FORM_KIND_LABEL, type FormKind } from '@/lib/domain/forms.ts';
import { dayIn } from '@/lib/domain/time.ts';
import { PageHeader, Notice, Badge, Empty } from '@/components/ui.tsx';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { FormEditor } from './FormEditor.tsx';
import { addStarterForms } from './actions.ts';

export const metadata = { title: 'Forms' };

/** Forms families sign (PRD F11): enrollment, permissions, medication, photo consent. */
export default async function FormsPage() {
  const ctx = await requireStaff();
  const supabase = await supabaseServer();
  const today = dayIn(ctx.school.timezone);
  const [{ data: forms, error }, { data: reqs }] = await Promise.all([
    supabase.from('form_templates').select('id, title, kind, archived, created_at').eq('school_id', ctx.school.id).order('archived').order('title'),
    supabase.from('form_requests').select('form_id, due_on, form_responses(id)').eq('school_id', ctx.school.id).limit(10000),
  ]);
  if (error) return (<div><PageHeader title="Forms" /><Notice tone="amber">{isMissingSchema(error) ? OPS_NOTE : error.message}</Notice></div>);
  const stats = new Map<string, { sent: number; signed: number; overdue: number }>();
  for (const r of (reqs ?? []) as any[]) {
    const s = stats.get(r.form_id) ?? { sent: 0, signed: 0, overdue: 0 };
    const signed = Array.isArray(r.form_responses) ? r.form_responses.length > 0 : !!r.form_responses;
    s.sent++; if (signed) s.signed++; else if (r.due_on && r.due_on < today) s.overdue++;
    stats.set(r.form_id, s);
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Forms" subtitle="Families fill in and sign forms in KidHub. Signed forms are kept as they were signed and can be downloaded as PDFs."
        actions={<Link href="/health" className="btn-secondary btn-sm">Health records</Link>} />
      {(forms ?? []).length === 0 ? <Empty>No forms yet. {ctx.isAdmin ? 'Start with the ready-made ones or create your own.' : 'A director adds them.'}</Empty> : (
        <ul className="card divide-y divide-rule p-0">
          {(forms ?? []).map((f) => {
            const s = stats.get(f.id) ?? { sent: 0, signed: 0, overdue: 0 };
            return (
              <li key={f.id}>
                <Link href={`/forms/${f.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-canvas">
                  <span className="flex items-center gap-2">
                    <span className="font-medium">{f.title}</span>
                    <Badge>{FORM_KIND_LABEL[f.kind as FormKind] ?? f.kind}</Badge>
                    {f.archived && <Badge>Archived</Badge>}
                  </span>
                  <span className="flex items-center gap-2 text-sm text-muted">
                    {s.sent ? <>{s.signed} of {s.sent} signed</> : 'Not sent yet'}
                    {s.overdue > 0 && <Badge tone="red">{s.overdue} overdue</Badge>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {ctx.isAdmin && (
        <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
          <details className="card" open={(forms ?? []).length === 0}>
            <summary className="cursor-pointer font-medium">Create a form</summary>
            <div className="mt-3"><FormEditor /></div>
          </details>
          <div className="card h-fit space-y-2">
            <div className="font-medium">Ready-made forms</div>
            <p className="muted max-w-xs text-sm">Enrollment information, field trip permission, medication authorization and photo consent. Review the wording with your school’s policies before sending.</p>
            <ActionForm action={addStarterForms}><SubmitButton className="btn-secondary btn-sm">Add ready-made forms</SubmitButton></ActionForm>
          </div>
        </div>
      )}
    </div>
  );
}
