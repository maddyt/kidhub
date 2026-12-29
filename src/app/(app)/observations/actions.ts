'use server';
import { revalidatePath } from 'next/cache';
import { requireMontessori } from '@/lib/montessori/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { isMissingSchema, MIGRATION_NOTE } from '@/lib/montessori/data.ts';
import { parseTags } from '@/lib/domain/montessori.ts';
import type { ActionResult } from '@/components/ActionForm.tsx';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

function refresh() {
  revalidatePath('/observations');
  revalidatePath('/children/[id]', 'page');
  revalidatePath('/family/milestones');
}

/** Write an observation about one or more children. Private to staff unless shared (PRD F4.1–F4.3). */
export async function addObservation(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireMontessori();
  const body = str(form, 'body');
  const children = form.getAll('child_id').map(String).filter(Boolean);
  if (!body) return { error: 'Write what you observed.' };
  if (body.length > 5000) return { error: 'Keep it under 5,000 characters.' };
  if (!children.length) return { error: 'Choose at least one child.' };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from('observations').insert({
    school_id: ctx.school.id, author_id: ctx.userId, body, tags: parseTags(str(form, 'tags')),
    lesson_id: str(form, 'lesson_id') || null, shared_with_family: form.get('share') === 'on',
  }).select('id').single();
  if (error) return { error: isMissingSchema(error) ? MIGRATION_NOTE : error.message };
  const link = await supabase.from('observation_children').insert(children.map((child_id) => ({ observation_id: data.id, child_id })));
  if (link.error) {
    await supabase.from('observations').delete().eq('id', data.id);
    return { error: link.error.message };
  }
  refresh();
  return { ok: true, message: form.get('share') === 'on' ? 'Saved and shared with the family.' : 'Saved. Only staff can see it.' };
}

export async function setShared(form: FormData) {
  await requireMontessori();
  const supabase = await supabaseServer();
  await supabase.from('observations').update({ shared_with_family: form.get('shared') !== 'true' }).eq('id', str(form, 'id'));
  refresh();
}

export async function deleteObservation(form: FormData) {
  await requireMontessori();
  const supabase = await supabaseServer();
  const { data } = await supabase.from('observations').delete().eq('id', str(form, 'id')).select('media_path');
  if (data?.[0]?.media_path) await supabase.storage.from('media').remove([data[0].media_path]);
  refresh();
}
