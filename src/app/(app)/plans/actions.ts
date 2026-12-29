'use server';
import { revalidatePath } from 'next/cache';
import { requireMontessori } from '@/lib/montessori/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { isMissingSchema } from '@/lib/montessori/data.ts';
import { REPORTS_NOTE } from '@/lib/montessori/reports.ts';
import { addDays, mondayOf } from '@/lib/domain/time.ts';
import type { ActionResult } from '@/components/ActionForm.tsx';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const week = (f: FormData) => { const w = str(f, 'week'); return /^\d{4}-\d{2}-\d{2}$/.test(w) ? mondayOf(w) : null; };
function refresh() { revalidatePath('/plans'); revalidatePath('/lessons/quick'); }

/** Plan a lesson for a child this week (PRD F5). Staff-only; families never see plans. */
export async function addPlan(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireMontessori();
  const w = week(form), lesson = str(form, 'lesson_id'), child = str(form, 'child_id');
  if (!w || !lesson || !child) return { error: 'Choose a lesson.' };
  const supabase = await supabaseServer();
  const { error } = await supabase.from('lesson_plans').insert({ school_id: ctx.school.id, child_id: child, lesson_id: lesson, week_start: w });
  if (error && error.code !== '23505') return { error: isMissingSchema(error) ? REPORTS_NOTE : error.message };
  refresh();
  return { ok: true };
}

export async function removePlan(form: FormData) {
  await requireMontessori();
  const supabase = await supabaseServer();
  await supabase.from('lesson_plans').delete().eq('id', str(form, 'id'));
  refresh();
}

/**
 * Copy last week's plans that weren't recorded since, into this week, for every child in a classroom.
 * A plan counts as done when the lesson was recorded (any status) on or after last week's Monday.
 */
export async function carryOver(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireMontessori();
  const w = week(form);
  if (!w) return { error: 'Choose a week.' };
  const supabase = await supabaseServer();
  const prev = addDays(w, -7);
  let q = supabase.from('lesson_plans').select('child_id, lesson_id, child:children!inner(classroom_id)').eq('school_id', ctx.school.id).eq('week_start', prev);
  const room = str(form, 'classroom_id');
  if (room) q = q.eq('child.classroom_id', room);
  const { data: old, error } = await q;
  if (error) return { error: isMissingSchema(error) ? REPORTS_NOTE : error.message };
  if (!old?.length) return { ok: true, message: 'Nothing was planned last week.' };
  const { data: recs } = await supabase.from('lesson_records').select('child_id, lesson_id')
    .in('child_id', [...new Set(old.map((p) => p.child_id))]).gte('recorded_on', prev).neq('status', 'planned');
  const done = new Set((recs ?? []).map((r) => `${r.child_id}:${r.lesson_id}`));
  const rows = old.filter((p) => !done.has(`${p.child_id}:${p.lesson_id}`))
    .map((p) => ({ school_id: ctx.school.id, child_id: p.child_id, lesson_id: p.lesson_id, week_start: w }));
  if (!rows.length) return { ok: true, message: 'Everything planned last week was given. Nothing to carry over.' };
  const { error: e2 } = await supabase.from('lesson_plans').upsert(rows, { onConflict: 'child_id,lesson_id,week_start', ignoreDuplicates: true });
  if (e2) return { error: e2.message };
  refresh();
  return { ok: true, message: `Carried over ${rows.length} lesson${rows.length === 1 ? '' : 's'}.` };
}
