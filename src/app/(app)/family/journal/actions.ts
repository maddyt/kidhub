'use server';
import { revalidatePath } from 'next/cache';
import { requireFamily } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { isMissingSchema } from '@/lib/montessori/data.ts';
import { uploadHomePhoto, FAMILY_PHOTO_TYPES } from '@/lib/data/media.ts';
import { allow, TOO_MANY } from '@/lib/security/rate-limit.ts';
import type { ActionResult } from '@/components/ActionForm.tsx';

/** A family shares something from home (PRD F9): text and an optional photo, seen by the child's teachers. */
export async function addHomeNote(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireFamily();
  const childId = String(form.get('child_id') ?? '');
  const body = String(form.get('body') ?? '').trim().slice(0, 2000);
  if (!body) return { error: 'Write a few words about what happened.' };
  if (!ctx.guardianOf.some((g) => g.child_id === childId && g.access === 'full')) return { error: 'Choose your child.' };
  if (!(await allow(`home-note:${ctx.userId}`, [30, 60 * 60]))) return { error: TOO_MANY };
  const file = form.get('photo');
  const hasPhoto = file instanceof File && file.size > 0;
  if (hasPhoto && file.size > 7 * 1024 * 1024) return { error: 'Photos must be under 7 MB.' };
  if (hasPhoto && !FAMILY_PHOTO_TYPES.includes(file.type)) return { error: 'Choose a JPEG, PNG, WebP, HEIC or GIF photo.' };
  const supabase = await supabaseServer();
  const { data: child } = await supabase.from('children').select('school_id').eq('id', childId).single();
  if (!child) return { error: 'Choose your child.' };
  let media_path: string | null = null;
  if (hasPhoto) {
    try { media_path = await uploadHomePhoto(supabase, child.school_id, childId, file); }
    catch (e) { return { error: e instanceof Error ? e.message : 'Photo upload failed.' }; }
  }
  const { error } = await supabase.from('home_notes').insert({ school_id: child.school_id, child_id: childId, body, media_path });
  if (error) {
    if (media_path) await supabase.storage.from('media').remove([media_path]);
    return { error: isMissingSchema(error) ? 'The home journal isn’t switched on at your school yet.' : error.message };
  }
  revalidatePath('/family/journal');
  revalidatePath('/dashboard');
  return { ok: true, message: 'Shared with the teachers.' };
}

export async function deleteHomeNote(form: FormData) {
  const ctx = await requireFamily();
  const supabase = await supabaseServer();
  const id = String(form.get('id') ?? '');
  const { data: note } = await supabase.from('home_notes').select('media_path').eq('id', id).eq('author_id', ctx.userId).maybeSingle();
  if (!note) return;
  // Photo first: storage lets a family delete a home photo only while their own entry still points to it.
  if (note.media_path) await supabase.storage.from('media').remove([note.media_path]);
  await supabase.from('home_notes').delete().eq('id', id).eq('author_id', ctx.userId);
  revalidatePath('/family/journal');
  revalidatePath('/dashboard');
}
