'use server';
import { revalidatePath } from 'next/cache';
import { requireMontessori } from '@/lib/montessori/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { installStarter, isMissingSchema, MIGRATION_NOTE } from '@/lib/montessori/data.ts';
import { isProgramLevel } from '@/lib/domain/montessori.ts';
import type { ActionResult } from '@/components/ActionForm.tsx';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const fail = (e: { code?: string; message: string }): ActionResult => ({ error: isMissingSchema(e) ? MIGRATION_NOTE : e.message });

async function admin() {
  const ctx = await requireMontessori();
  if (!ctx.isAdmin) throw new Error('Only owners and directors can change the curriculum.');
  return ctx;
}

export async function loadStarter(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await admin();
  const level = str(form, 'level');
  if (!isProgramLevel(level)) return { error: 'Choose a level.' };
  const r = await installStarter(await supabaseServer(), ctx.school.org_id, level);
  if (r.error) return { error: r.error };
  revalidatePath('/curriculum');
  return { ok: true, message: `Added ${r.lessons} lessons in ${r.areas} areas. Edit, hide or add lessons to match your albums.` };
}

export async function addArea(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await admin();
  const level = str(form, 'level'), name = str(form, 'name');
  if (!isProgramLevel(level) || !name) return { error: 'Name the area.' };
  const supabase = await supabaseServer();
  const { data: last } = await supabase.from('curriculum_areas').select('sort').eq('org_id', ctx.school.org_id).eq('program_level', level).order('sort', { ascending: false }).limit(1);
  const { error } = await supabase.from('curriculum_areas').insert({ org_id: ctx.school.org_id, program_level: level, name, sort: (last?.[0]?.sort ?? 0) + 10 });
  if (error) return error.code === '23505' ? { error: 'That area already exists.' } : fail(error);
  revalidatePath('/curriculum');
  return { ok: true, message: 'Area added.' };
}

export async function saveLesson(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await admin();
  const supabase = await supabaseServer();
  const id = str(form, 'id');
  const row: Record<string, unknown> = {
    name: str(form, 'name'), subarea: str(form, 'subarea') || null,
    family_description: str(form, 'family_description') || null, staff_notes: str(form, 'staff_notes') || null,
  };
  if (!row.name) return { error: 'Name the lesson.' };
  const sort = parseInt(str(form, 'sort'), 10);
  if (Number.isFinite(sort)) row.sort = sort;
  if (id) {
    const { error } = await supabase.from('lessons').update(row).eq('id', id);
    if (error) return error.code === '23505' ? { error: 'There is already a lesson with that name in this area.' } : fail(error);
  } else {
    const area_id = str(form, 'area_id');
    if (!area_id) return { error: 'Choose an area.' };
    if (!Number.isFinite(sort)) {
      const { data: last } = await supabase.from('lessons').select('sort').eq('area_id', area_id).order('sort', { ascending: false }).limit(1);
      row.sort = (last?.[0]?.sort ?? 0) + 10;
    }
    const { error } = await supabase.from('lessons').insert({ ...row, area_id, org_id: ctx.school.org_id });
    if (error) return error.code === '23505' ? { error: 'There is already a lesson with that name in this area.' } : fail(error);
  }
  revalidatePath('/curriculum');
  revalidatePath('/lessons');
  return { ok: true, message: id ? 'Saved.' : 'Lesson added.' };
}

/** Hide or show a lesson. Hidden lessons keep their history but drop out of the matrix and pickers. */
export async function toggleLesson(form: FormData) {
  await admin();
  const supabase = await supabaseServer();
  await supabase.from('lessons').update({ archived: form.get('archived') !== 'true' }).eq('id', str(form, 'id'));
  revalidatePath('/curriculum');
  revalidatePath('/lessons');
}
