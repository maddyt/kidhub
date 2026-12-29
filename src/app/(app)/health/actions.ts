'use server';
import { revalidatePath } from 'next/cache';
import { requireUser } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { isMissingSchema } from '@/lib/montessori/data.ts';
import { OPS_NOTE } from '@/lib/ops/common.ts';
import { uploadHealthDoc } from '@/lib/ops/health.ts';
import { isHealthKind } from '@/lib/domain/forms.ts';
import { allow, TOO_MANY } from '@/lib/security/rate-limit.ts';
import type { ActionResult } from '@/components/ActionForm.tsx';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const date = (f: FormData, k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(str(f, k)) ? str(f, k) : null);

/**
 * Add a health record (immunizations, physical, allergy plan…) with an optional document. Used by staff on the
 * child page and by families on their Health page; row-level security decides who may add for which child.
 */
export async function addHealthRecord(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireUser();
  const childId = str(form, 'child_id'), kind = str(form, 'kind');
  if (!isHealthKind(kind)) return { error: 'Choose what kind of record this is.' };
  const issued = date(form, 'issued_on'), expires = date(form, 'expires_on');
  if (issued && expires && expires < issued) return { error: 'The expiry date is before the issue date.' };
  if (!(await allow(`health:${ctx.userId}`, [40, 60 * 60]))) return { error: TOO_MANY };
  const supabase = await supabaseServer();
  const { data: child } = await supabase.from('children').select('school_id').eq('id', childId).maybeSingle();
  if (!child) return { error: 'Choose a child.' };
  const file = form.get('file');
  let file_path: string | null = null;
  if (file instanceof File && file.size > 0) {
    try { file_path = await uploadHealthDoc(supabase, child.school_id, childId, file); }
    catch (e) { return { error: e instanceof Error ? e.message : 'Upload failed.' }; }
  }
  const title = str(form, 'title').slice(0, 120) || form.get('kind_label')?.toString() || kind;
  const { error } = await supabase.from('health_records').insert({
    school_id: child.school_id, child_id: childId, kind, title, issued_on: issued, expires_on: expires,
    notes: str(form, 'notes').slice(0, 2000) || null, file_path, added_by: ctx.userId,
  });
  if (error) {
    if (file_path) await supabase.storage.from('media').remove([file_path]);
    return { error: isMissingSchema(error) ? OPS_NOTE : error.message.includes('row-level') ? 'You can’t add records for this child.' : error.message };
  }
  revalidatePath(`/children/${childId}`); revalidatePath('/health'); revalidatePath('/family/health'); revalidatePath('/dashboard');
  return { ok: true, message: 'Saved.' };
}

export async function deleteHealthRecord(form: FormData) {
  await requireUser();
  const supabase = await supabaseServer();
  const id = str(form, 'id');
  const { data: rec } = await supabase.from('health_records').select('file_path, child_id').eq('id', id).maybeSingle();
  if (!rec) return;
  // Remove the document first (a family may only delete files their own record points to), then the record.
  if (rec.file_path) await supabase.storage.from('media').remove([rec.file_path]);
  await supabase.from('health_records').delete().eq('id', id);
  revalidatePath(`/children/${rec.child_id}`); revalidatePath('/health'); revalidatePath('/family/health'); revalidatePath('/dashboard');
}
