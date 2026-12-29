'use server';
import { revalidatePath } from 'next/cache';
import { requireFamily } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { isMissingSchema } from '@/lib/montessori/data.ts';
import { OPS_FAMILY_NOTE } from '@/lib/ops/common.ts';
import { collectAnswers, parseFields } from '@/lib/domain/forms.ts';
import { allow, TOO_MANY } from '@/lib/security/rate-limit.ts';
import type { ActionResult } from '@/components/ActionForm.tsx';

/** A family member signs a form. The database checks it again (submit_form) and keeps it unchangeable. */
export async function submitForm(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireFamily();
  const requestId = String(form.get('request_id') ?? '');
  if (!(await allow(`form-sign:${ctx.userId}`, [30, 60 * 60]))) return { error: TOO_MANY };
  const supabase = await supabaseServer();
  const { data: req, error } = await supabase.from('form_requests').select('id, form:form_templates(fields, requires_signature)').eq('id', requestId).maybeSingle();
  if (error) return { error: isMissingSchema(error) ? OPS_FAMILY_NOTE : error.message };
  const tpl: any = Array.isArray(req?.form) ? req?.form[0] : req?.form;
  if (!req || !tpl) return { error: 'This form isn’t available.' };
  const { answers, error: invalid } = collectAnswers(parseFields(tpl.fields), (k) => form.get(`a_${k}`)?.toString() ?? null);
  if (invalid) return { error: invalid };
  const sigName = String(form.get('signature_name') ?? '').trim().slice(0, 120);
  const sig = String(form.get('signature_image') ?? '');
  if (tpl.requires_signature) {
    if (sigName.length < 2) return { error: 'Type your full name.' };
    if (!/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(sig)) return { error: 'Please sign in the box.' };
    if (sig.length > 300000) return { error: 'The signature is too large. Clear it and sign again.' };
  }
  if (form.get('confirm') !== 'on') return { error: 'Tick the box to confirm.' };
  const { error: e2 } = await supabase.rpc('submit_form', {
    p_request: requestId, p_answers: answers, p_signature_name: tpl.requires_signature ? sigName : null, p_signature_image: tpl.requires_signature ? sig : null,
  });
  if (e2) return { error: e2.message === 'not allowed' ? 'This form isn’t available.' : e2.message || 'Could not save the form.' };
  revalidatePath('/family/forms'); revalidatePath('/family');
  return { ok: true, message: 'Signed. The school has your form, and you can download a copy below.' };
}
