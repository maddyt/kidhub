import { requireAdmin } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { isMissingSchema } from '@/lib/montessori/data.ts';
import { OPS_NOTE } from '@/lib/ops/common.ts';
import { formatDateTime } from '@/lib/domain/time.ts';
import { PageHeader, Notice } from '@/components/ui.tsx';
import { ImportWizard } from './ImportWizard.tsx';
import { undoImport } from './actions.ts';

export const metadata = { title: 'Import' };

/** Bring lesson history and observations over from Transparent Classroom, a spreadsheet or another app (PRD F15). */
export default async function ImportPage() {
  const ctx = await requireAdmin();
  const supabase = await supabaseServer();
  const { data: batches, error } = await supabase.from('import_batches').select('id, kind, file_name, rows, created_at').eq('school_id', ctx.school.id).order('created_at', { ascending: false }).limit(20);
  return (
    <div className="space-y-5">
      <PageHeader title="Import records" subtitle="Bring lesson history and observations from another system or a spreadsheet. Export a CSV there, then check it here before anything is saved." />
      {error ? <Notice tone="amber">{isMissingSchema(error) ? OPS_NOTE : error.message}</Notice> : (
        <>
          <Notice tone="brand">Add your children first (Children page). Names are matched by first and last name; lessons by name. Imported observations stay private to staff.</Notice>
          <section className="card"><ImportWizard /></section>
          {(batches ?? []).length > 0 && (
            <section className="card">
              <h2 className="h2 mb-2">Past imports</h2>
              <ul className="divide-y divide-rule text-sm">{(batches ?? []).map((b) => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>{b.file_name ?? 'Import'} · {b.rows} {b.kind === 'lessons' ? 'lesson records' : 'observations'} <span className="text-muted">· {formatDateTime(b.created_at, ctx.school.timezone)}</span></span>
                  <form action={undoImport}><input type="hidden" name="id" value={b.id} /><button className="text-danger underline">Undo</button></form>
                </li>
              ))}</ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
