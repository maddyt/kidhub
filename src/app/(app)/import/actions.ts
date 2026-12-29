'use server';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { isMissingSchema, schoolLevels } from '@/lib/montessori/data.ts';
import { OPS_NOTE } from '@/lib/ops/common.ts';
import { COLUMNS, type ImportKind, type Mapping } from '@/lib/ops/importer.ts';
import { planImport, type ImportPlan } from '@/lib/ops/import-run.ts';
import { localToUtc } from '@/lib/domain/time.ts';

export type ImportState = { error?: string; message?: string; kind?: ImportKind; fileName?: string; csv?: string; plan?: Omit<ImportPlan, 'rows'> } | null;
const MAX_BYTES = 2 * 1024 * 1024;

function readMapping(kind: ImportKind, form: FormData): Mapping | undefined {
  if (form.get('mapped') !== 'yes') return undefined;
  const m: Mapping = {};
  for (const c of COLUMNS[kind]) { const v = String(form.get(`col_${c.key}`) ?? ''); m[c.key] = v === '' ? null : Number(v); }
  return m;
}

/** Step 1 and 2: read the file (or the CSV from the previous step) and show what would be imported. */
export async function importStep(prev: ImportState, form: FormData): Promise<ImportState> {
  const ctx = await requireAdmin();
  const kind: ImportKind = form.get('kind') === 'observations' ? 'observations' : 'lessons';
  let csv = String(form.get('csv') ?? ''), fileName = String(form.get('file_name') ?? '');
  const file = form.get('file');
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_BYTES) return { error: 'Files must be under 2 MB. Split it into smaller files.' };
    csv = await file.text(); fileName = file.name.slice(0, 200);
  }
  if (!csv.trim()) return { error: 'Choose a CSV file. In a spreadsheet, use File → Download → CSV.' };
  const supabase = await supabaseServer();
  const mapping = form.get('kind_changed') === 'yes' ? undefined : readMapping(kind, form);
  const plan = await planImport(supabase, ctx.school, kind, csv, mapping);
  const { rows, ...rest } = plan;

  if (form.get('go') !== 'yes') return { kind, fileName, csv, plan: rest };
  if (plan.problem) return { kind, fileName, csv, plan: rest, error: plan.problem };

  // Step 3: write it, all under one import batch so it can be undone.
  const createMissing = form.get('create_missing') === 'on';
  let usable = rows.filter((r) => kind !== 'lessons' || r.lesson_id || createMissing);
  if (!usable.length) return { kind, fileName, csv, plan: rest, error: 'Nothing to import yet. Check the problems listed above.' };
  const { data: batch, error } = await supabase.from('import_batches').insert({ school_id: ctx.school.id, kind, file_name: fileName || null, rows: 0 }).select('id').single();
  if (error) return { error: isMissingSchema(error) ? OPS_NOTE : error.message };
  const fail = async (msg: string) => { await supabase.from('import_batches').delete().eq('id', batch.id); return { kind, fileName, csv, plan: rest, error: msg }; };

  let written = 0;
  if (kind === 'lessons') {
    if (createMissing && usable.some((r) => !r.lesson_id)) {
      const level = (await schoolLevels(supabase, ctx.school.id))[0];
      let { data: area } = await supabase.from('curriculum_areas').select('id').eq('org_id', ctx.school.org_id).eq('program_level', level).eq('name', 'Imported').maybeSingle();
      if (!area) area = (await supabase.from('curriculum_areas').insert({ org_id: ctx.school.org_id, program_level: level, name: 'Imported', sort: 999 }).select('id').single()).data;
      if (!area) return fail('Could not add the “Imported” area. Only owners can change the curriculum.');
      const names = [...new Set(usable.filter((r) => !r.lesson_id).map((r) => r.lesson_name!))];
      const { data: made, error: e } = await supabase.from('lessons').upsert(names.map((name, i) => ({ org_id: ctx.school.org_id, area_id: area!.id, name, sort: (i + 1) * 10 })), { onConflict: 'area_id,name' }).select('id, name');
      if (e) return fail(e.message.includes('row-level') ? 'Only the organization’s owners can add lessons. Ask them, or leave out unmatched lessons.' : e.message);
      const byName = new Map((made ?? []).map((l) => [l.name, l.id]));
      usable = usable.map((r) => (r.lesson_id ? r : { ...r, lesson_id: byName.get(r.lesson_name!) }));
    }
    const records = usable.flatMap((r) => r.child_ids.map((child_id) => ({
      school_id: ctx.school.id, child_id, lesson_id: r.lesson_id!, status: r.status, recorded_on: r.date, note: r.note, guide_id: null, import_batch: batch.id,
    })));
    for (let i = 0; i < records.length; i += 500) {
      const { error: e } = await supabase.from('lesson_records').insert(records.slice(i, i + 500));
      if (e) return fail(e.message);
    }
    written = records.length;
  } else {
    for (const r of usable) {
      const { data: o, error: e } = await supabase.from('observations').insert({
        school_id: ctx.school.id, author_id: ctx.userId, observed_at: localToUtc(r.date, '12:00', ctx.school.timezone).toISOString(),
        body: r.body!, tags: r.tags ?? [], shared_with_family: false, import_batch: batch.id,
      }).select('id').single();
      if (e) return fail(e.message);
      const { error: e2 } = await supabase.from('observation_children').insert(r.child_ids.map((child_id) => ({ observation_id: o.id, child_id })));
      if (e2) return fail(e2.message);
      written++;
    }
  }
  await supabase.from('import_batches').update({ rows: written }).eq('id', batch.id);
  revalidatePath('/import'); revalidatePath('/lessons'); revalidatePath('/observations');
  return { message: `Imported ${written} ${kind === 'lessons' ? 'lesson records' : 'observations'}. You can undo this below.` };
}

export async function undoImport(form: FormData) {
  await requireAdmin();
  const supabase = await supabaseServer();
  await supabase.from('import_batches').delete().eq('id', String(form.get('id') ?? ''));
  revalidatePath('/import'); revalidatePath('/lessons'); revalidatePath('/observations');
}
