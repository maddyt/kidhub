'use server';
import { revalidatePath } from 'next/cache';
import { noPhotoChildren, noPhotoMessage } from '@/lib/ops/common.ts';
import { isOwnVideoPath } from '@/lib/domain/media-kind.ts';
import { requireMontessori } from '@/lib/montessori/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { isMissingSchema, MIGRATION_NOTE } from '@/lib/montessori/data.ts';
import { parseTags } from '@/lib/domain/montessori.ts';
import { uploadObservationPhoto } from '@/lib/data/media.ts';
import type { ActionResult } from '@/components/ActionForm.tsx';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

function refresh() {
  revalidatePath('/observations');
  revalidatePath('/children/[id]', 'page');
  revalidatePath('/lessons/quick');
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
  const file = form.get('photo');
  const hasPhoto = file instanceof File && file.size > 0;
  if (hasPhoto && file.size > 7 * 1024 * 1024) return { error: 'Photos must be under 7 MB.' };
  if (hasPhoto && !/^image\//.test(file.type || 'image/')) return { error: 'Choose a photo.' };
  // A video clip was already uploaded by the browser (VideoPicker); only accept this school's own clip paths.
  const video = str(form, 'video_path');
  if (video && !isOwnVideoPath(video, ctx.school.id)) return { error: 'Please choose the video again.' };
  if (video && hasPhoto) return { error: 'Add a photo or a video, not both.' };
  // A shared photo waits for a director when the school requires photo approval.
  const needsApproval = (hasPhoto || !!video) && ctx.school.require_photo_approval && !ctx.isAdmin;
  const supabase = await supabaseServer();
  if (hasPhoto || video) {
    const no = await noPhotoChildren(supabase, children);
    if (no.length) { if (video) await supabase.storage.from('media').remove([video]); return { error: noPhotoMessage(no) }; }
  }
  let media_path: string | null = video || null;
  if (hasPhoto) {
    try { media_path = await uploadObservationPhoto(supabase, ctx.school.id, file as File); }
    catch (e) { return { error: e instanceof Error ? e.message : 'Photo upload failed.' }; }
  }
  const { data, error } = await supabase.from('observations').insert({
    school_id: ctx.school.id, author_id: ctx.userId, body, tags: parseTags(str(form, 'tags')),
    lesson_id: str(form, 'lesson_id') || null, shared_with_family: form.get('share') === 'on', media_path, approved: !needsApproval,
  }).select('id').single();
  if (error) {
    if (media_path) await supabase.storage.from('media').remove([media_path]);
    return { error: isMissingSchema(error) ? MIGRATION_NOTE : error.message };
  }
  const link = await supabase.from('observation_children').insert(children.map((child_id) => ({ observation_id: data.id, child_id })));
  if (link.error) {
    await supabase.from('observations').delete().eq('id', data.id);
    if (media_path) await supabase.storage.from('media').remove([media_path]);
    return { error: link.error.message };
  }
  refresh();
  const shared = form.get('share') === 'on';
  return { ok: true, message: !shared ? 'Saved. Only staff can see it.'
    : needsApproval ? 'Saved. The family will see it once a director approves the photo.' : 'Saved and shared with the family.' };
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
