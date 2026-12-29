'use server';
import { revalidatePath } from 'next/cache';
import { requireFamily } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { healthOk, isCheckinCode } from '@/lib/ops/kiosk.ts';
import { allow, TOO_MANY } from '@/lib/security/rate-limit.ts';
import type { ActionResult } from '@/components/ActionForm.tsx';

/** Check a child in or out from the family's own phone after scanning the code at the door (PRD F12.2). */
export async function phoneCheck(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireFamily();
  const school = String(form.get('school_id') ?? ''), code = String(form.get('code') ?? ''), child = String(form.get('child_id') ?? '');
  const action = form.get('action') === 'out' ? 'out' : 'in';
  if (!isCheckinCode(code)) return { error: 'Scan the code at the front door again.' };
  if (!(await allow(`phone-checkin:${ctx.userId}`, [30, 10 * 60]))) return { error: TOO_MANY };
  const supabase = await supabaseServer();
  let ok: boolean | null = true;
  if (action === 'in') {
    const { data: qs } = await supabase.rpc('phone_checkin_questions', { p_school: school, p_code: code });
    const questions = (qs ?? []) as string[];
    ok = healthOk(questions, questions.map((_, i) => form.get(`q${i}`)?.toString() ?? null));
    if (ok === null) return { error: 'Please answer each question.' };
  }
  const { data, error } = await supabase.rpc('phone_check', { p_school: school, p_code: code, p_child: child, p_action: action, p_health_ok: ok });
  if (error) return { error: error.message === 'not allowed' ? 'You can’t check this child in or out.' : error.message };
  revalidatePath('/checkin'); revalidatePath('/family');
  return { ok: true, message: String(data) };
}
