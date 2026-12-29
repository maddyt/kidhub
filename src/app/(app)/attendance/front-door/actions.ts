'use server';
import { createHash, randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { requireAdmin, requireFamily } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { isMissingSchema } from '@/lib/montessori/data.ts';
import { OPS_NOTE, OPS_FAMILY_NOTE } from '@/lib/ops/common.ts';
import { parseQuestions } from '@/lib/ops/kiosk.ts';
import { appOrigin } from '@/lib/origin.ts';
import { allow, TOO_MANY } from '@/lib/security/rate-limit.ts';
import type { ActionResult } from '@/components/ActionForm.tsx';

/** A new kiosk link for a front-door tablet. Only its hash is stored, so the link is shown once. */
export async function createKiosk(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireAdmin();
  const name = String(form.get('name') ?? '').trim().slice(0, 60) || 'Front door';
  const token = randomBytes(32).toString('hex');
  const supabase = await supabaseServer();
  const { error } = await supabase.from('kiosk_devices').insert({
    school_id: ctx.school.id, name, token_hash: createHash('sha256').update(token).digest('hex'), created_by: ctx.userId,
  });
  if (error) return { error: isMissingSchema(error) ? OPS_NOTE : error.message };
  revalidatePath('/attendance/front-door');
  return { ok: true, message: 'Open this link on the tablet now. It won’t be shown again.', secret: `${await appOrigin()}/kiosk/${token}` };
}

export async function revokeKiosk(form: FormData) {
  await requireAdmin();
  const supabase = await supabaseServer();
  await supabase.from('kiosk_devices').update({ revoked_at: new Date().toISOString() }).eq('id', String(form.get('id') ?? ''));
  revalidatePath('/attendance/front-door');
}

export async function saveQuestions(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireAdmin();
  const supabase = await supabaseServer();
  const { error } = await supabase.from('schools').update({ checkin_questions: parseQuestions(String(form.get('questions') ?? '')) }).eq('id', ctx.school.id);
  if (error) return { error: isMissingSchema(error) ? OPS_NOTE : error.message };
  revalidatePath('/attendance/front-door');
  return { ok: true, message: 'Saved.' };
}

/** A new QR code for phones (the old one stops working at once), e.g. if a photo of it was shared. */
export async function newCheckinCode() {
  const ctx = await requireAdmin();
  const supabase = await supabaseServer();
  await supabase.rpc('reset_checkin_code', { p_school: ctx.school.id });
  revalidatePath('/attendance/front-door');
}

/** A family member's new 6-digit kiosk PIN. Shown once; the database keeps only a hash. */
export async function resetPin(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireFamily();
  if (!(await allow(`pin:${ctx.userId}`, [10, 60 * 60]))) return { error: TOO_MANY };
  const supabase = await supabaseServer();
  const { data, error } = await supabase.rpc('reset_family_pin', { p_school: String(form.get('school_id') ?? '') });
  if (error) return { error: isMissingSchema(error) ? OPS_FAMILY_NOTE : 'You can’t set a PIN for this school.' };
  return { ok: true, message: 'Your new PIN (write it down; it won’t be shown again):', secret: String(data) };
}
