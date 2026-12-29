'use server';
import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { requireMontessori } from '@/lib/montessori/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { isMissingSchema, MIGRATION_NOTE } from '@/lib/montessori/data.ts';
import { activeStatuses, isLessonStatus } from '@/lib/domain/montessori.ts';
import { dayIn } from '@/lib/domain/time.ts';
import type { ActionResult } from '@/components/ActionForm.tsx';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

function refresh() {
  revalidatePath('/lessons');
  revalidatePath('/lessons/quick');
  revalidatePath('/children/[id]', 'page');
  revalidatePath('/dashboard');
}

/** Record one lesson for one or more children at once (PRD F3.1, F3.3). */
export async function recordLesson(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireMontessori();
  const lesson_id = str(form, 'lesson_id'), status = str(form, 'status');
  const children = form.getAll('child_id').map(String).filter(Boolean);
  const today = dayIn(ctx.school.timezone);
  const recorded_on = isDay(str(form, 'recorded_on')) ? str(form, 'recorded_on') : today;
  if (!lesson_id) return { error: 'Choose a lesson.' };
  if (!children.length) return { error: 'Choose at least one child.' };
  if (!isLessonStatus(status) || !activeStatuses(ctx.m).includes(status)) return { error: 'Choose a status.' };
  if (recorded_on > today) return { error: 'The date can’t be in the future.' };
  const note = str(form, 'note').slice(0, 2000) || null;
  const batch_id = children.length > 1 ? randomUUID() : null;
  const supabase = await supabaseServer();
  const { error } = await supabase.from('lesson_records').insert(children.map((child_id) => ({
    school_id: ctx.school.id, child_id, lesson_id, status, recorded_on, note, batch_id, guide_id: ctx.userId,
  })));
  if (error) return { error: isMissingSchema(error) ? MIGRATION_NOTE : error.message };
  refresh();
  return { ok: true, message: `Recorded for ${children.length} ${children.length === 1 ? 'child' : 'children'}.` };
}

/** Correct a recorded entry, for every child in it (PRD F3.10). */
export async function updateEntry(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireMontessori();
  const status = str(form, 'status'), recorded_on = str(form, 'recorded_on');
  if (!isLessonStatus(status) || !isDay(recorded_on)) return { error: 'Check the status and date.' };
  if (recorded_on > dayIn(ctx.school.timezone)) return { error: 'The date can’t be in the future.' };
  const supabase = await supabaseServer();
  const q = supabase.from('lesson_records').update({ status, recorded_on, note: str(form, 'note').slice(0, 2000) || null });
  const batch = str(form, 'batch_id');
  const { error } = batch ? await q.eq('batch_id', batch) : await q.eq('id', str(form, 'id'));
  if (error) return { error: error.message };
  refresh();
  return { ok: true, message: 'Updated.' };
}

/** Remove one child from an entry, or the whole entry. */
export async function deleteRecords(form: FormData) {
  await requireMontessori();
  const supabase = await supabaseServer();
  const batch = str(form, 'batch_id'), id = str(form, 'id');
  if (id) await supabase.from('lesson_records').delete().eq('id', id);
  else if (batch) await supabase.from('lesson_records').delete().eq('batch_id', batch);
  refresh();
}
