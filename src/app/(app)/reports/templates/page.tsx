import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireMontessori } from '@/lib/montessori/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { isMissingSchema } from '@/lib/montessori/data.ts';
import { REPORTS_NOTE, loadTemplates, areaNames, type Template } from '@/lib/montessori/reports.ts';
import { PROGRAM_LEVELS, type ProgramLevel } from '@/lib/domain/montessori.ts';
import { defaultSections, templateWarnings, type TemplateSection } from '@/lib/domain/reports.ts';
import { PageHeader, Notice, Badge, Field } from '@/components/ui.tsx';
import { ActionForm } from '@/components/ActionForm.tsx';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { saveTemplate, archiveTemplate } from '../actions.ts';

export const metadata = { title: 'Report templates' };

function SectionRows({ sections, areas }: { sections: TemplateSection[]; areas: string[] }) {
  const rows: TemplateSection[] = [...sections, ...Array.from({ length: 2 }, (): TemplateSection => ({ key: '', title: '', kind: 'text' }))];
  return (
    <div className="space-y-2">
      <div className="hidden grid-cols-12 gap-2 text-xs font-medium text-muted sm:grid">
        <span className="col-span-3">Section title</span><span className="col-span-2">Kind</span><span className="col-span-3">Curriculum area (for lesson lists)</span><span className="col-span-4">Guidance for the writer</span>
      </div>
      {rows.map((s, i) => (
        <div key={i} className="grid gap-2 sm:grid-cols-12">
          <input name="s_title" defaultValue={s.title} maxLength={80} placeholder={i >= sections.length ? 'Add a section' : ''} className="input sm:col-span-3" aria-label="Section title" />
          <select name="s_kind" defaultValue={s.kind} className="input sm:col-span-2" aria-label="Kind">
            <option value="area">Area + lessons</option><option value="text">Text only</option>
          </select>
          <select name="s_area" defaultValue={s.area ?? ''} className="input sm:col-span-3" aria-label="Curriculum area">
            <option value="">—</option>{areas.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
          <input name="s_prompt" defaultValue={s.prompt ?? ''} maxLength={300} className="input sm:col-span-4" aria-label="Guidance" />
        </div>
      ))}
      <p className="muted text-xs">Clear a title to remove a section. “Area + lessons” sections list what was presented, practiced and mastered in that area.</p>
    </div>
  );
}

function TemplateForm({ t, level, areas }: { t?: Template; level: ProgramLevel; areas: string[] }) {
  return (
    <ActionForm action={saveTemplate} className="space-y-3">
      {t && <input type="hidden" name="id" value={t.id} />}
      <input type="hidden" name="program_level" value={level} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Template name"><input name="name" required maxLength={120} defaultValue={t?.name ?? 'Progress report'} className="input" /></Field>
        <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="family_note" defaultChecked={t?.family_note ?? true} /> Include a note for the family</label>
      </div>
      <SectionRows sections={t?.sections ?? defaultSections(areas)} areas={areas} />
      <SubmitButton>{t ? 'Save template' : 'Create template'}</SubmitButton>
    </ActionForm>
  );
}

export default async function TemplatesPage() {
  const ctx = await requireMontessori();
  if (!ctx.isAdmin) redirect('/reports');
  const supabase = await supabaseServer();
  const { templates, error } = await loadTemplates(supabase, ctx.school.org_id);
  if (error) return (<div><PageHeader title="Report templates" /><Notice tone="amber">{isMissingSchema(error) ? REPORTS_NOTE : error.message}</Notice></div>);
  const { data: rooms } = await supabase.from('classrooms').select('*').eq('school_id', ctx.school.id);
  const used = new Set((rooms ?? []).map((r: any) => r.program_level).filter(Boolean));
  const levels = PROGRAM_LEVELS.filter((l) => used.has(l.key) || templates.some((t) => t.program_level === l.key));
  const shown = levels.length ? levels : PROGRAM_LEVELS.filter((l) => l.key === 'primary');
  const areasBy = new Map(await Promise.all(shown.map(async (l) => [l.key, await areaNames(supabase, ctx.school.org_id, l.key)] as const)));

  return (
    <div className="space-y-5">
      <PageHeader title="Report templates" subtitle="Shared by every school in your organization. Reports describe each child’s work in words; there are no grades or rating scales."
        actions={<Link href="/reports" className="btn-secondary btn-sm">Progress reports</Link>} />
      {shown.map((l) => {
        const list = templates.filter((t) => t.program_level === l.key);
        const areas = areasBy.get(l.key) ?? [];
        return (
          <section key={l.key} className="space-y-3">
            <h2 className="h2">{l.label}</h2>
            {list.map((t) => (
              <details key={t.id} className="card" open={list.length === 1 && !t.archived}>
                <summary className="flex cursor-pointer flex-wrap items-center gap-2 font-medium">
                  {t.name} {t.archived && <Badge>Archived</Badge>}<span className="muted text-sm">· {t.sections.length} sections</span>
                </summary>
                <div className="mt-3 space-y-3">
                  {templateWarnings(t.sections).map((w) => <Notice key={w} tone="amber">{w}</Notice>)}
                  <TemplateForm t={t} level={l.key} areas={areas} />
                  <form action={archiveTemplate}>
                    <input type="hidden" name="id" value={t.id} /><input type="hidden" name="archived" value={String(t.archived)} />
                    <SubmitButton className="btn-secondary btn-sm" pendingText="…">{t.archived ? 'Restore' : 'Archive'}</SubmitButton>
                  </form>
                </div>
              </details>
            ))}
            <details className="card" open={list.length === 0}>
              <summary className="cursor-pointer font-medium">{list.length ? 'Add another template' : 'Create the template'}</summary>
              <div className="mt-3"><TemplateForm level={l.key} areas={areas} /></div>
            </details>
          </section>
        );
      })}
    </div>
  );
}
