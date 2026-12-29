'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdmin, requireStaff } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { isMissingSchema } from '@/lib/montessori/data.ts';
import { OPS_NOTE } from '@/lib/ops/common.ts';
import { buildFields, isFormKind, STARTER_FORMS } from '@/lib/domain/forms.ts';
import { formatDate } from '@/lib/domain/time.ts';
import { allow, TOO_MANY } from '@/lib/security/rate-limit.ts';
import type { ActionResult } from '@/components/ActionForm.tsx';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const fail = (error: { code?: string; message?: string }) => ({ error: isMissingSchema(error) ? OPS_NOTE : error.message ?? 'Something went wrong.' });

/** Adds the ready-made forms (enrollment, field trip, medication, photo consent) the school doesn't have yet. */
export async function addStarterForms(_: ActionResult, _f: FormData): Promise<ActionResult> {
  const ctx = await requireAdmin();
  const supabase = await supabaseServer();
  const { data, error } = await supabase.from('form_templates').select('title').eq('school_id', ctx.school.id);
  if (error) return fail(error);
  const have = new Set((data ?? []).map((t) => t.title));
  const rows = STARTER_FORMS.filter((f) => !have.has(f.title)).map((f) => ({ school_id: ctx.school.id, ...f }));
  if (!rows.length) return { message: 'You already have all the ready-made forms.' };
  const { error: e2 } = await supabase.from('form_templates').insert(rows);
  if (e2) return fail(e2);
  revalidatePath('/forms');
  return { ok: true, message: `Added ${rows.length} form${rows.length > 1 ? 's' : ''}. Edit them to fit your school before sending.` };
}

/** Create or edit a form. Questions come from parallel inputs, one row per question. */
export async function saveForm(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireAdmin();
  const id = str(form, 'id');
  const title = str(form, 'title').slice(0, 120);
  if (!title) return { error: 'Give the form a title.' };
  const kind = str(form, 'kind');
  const labels = form.getAll('f_label').map(String), types = form.getAll('f_type').map(String);
  const options = form.getAll('f_options').map(String), required = form.getAll('f_required').map(String), keys = form.getAll('f_key').map(String);
  const { fields, error } = buildFields(labels.map((label, i) => ({ label, type: types[i] ?? 'text', options: options[i] ?? '', required: required[i] === 'yes', key: keys[i] })));
  if (error) return { error };
  if (kind === 'photo_consent' && !fields.some((f) => f.key === 'consent' && f.type === 'yes_no')) {
    return { error: 'A photo-consent form needs its Yes / No consent question (keep the first question as it is).' };
  }
  const row = {
    school_id: ctx.school.id, title, kind: isFormKind(kind) ? kind : 'general', fields,
    intro: str(form, 'intro').slice(0, 4000) || null, requires_signature: form.get('requires_signature') === 'on',
  };
  const supabase = await supabaseServer();
  const res = id
    ? await supabase.from('form_templates').update(row).eq('id', id).eq('school_id', ctx.school.id).select('id').single()
    : await supabase.from('form_templates').insert(row).select('id').single();
  if (res.error) return res.error.code === '23505' ? { error: 'There is already a form with that title.' } : fail(res.error);
  revalidatePath('/forms');
  if (!id) redirect(`/forms/${res.data.id}`);
  revalidatePath(`/forms/${id}`);
  return { ok: true, message: 'Saved. Families who already signed keep the version they signed.' };
}

export async function archiveForm(form: FormData) {
  const ctx = await requireAdmin();
  const supabase = await supabaseServer();
  await supabase.from('form_templates').update({ archived: form.get('archived') === 'true' }).eq('id', str(form, 'id')).eq('school_id', ctx.school.id);
  revalidatePath('/forms'); revalidatePath(`/forms/${str(form, 'id')}`);
}

export async function deleteForm(form: FormData) {
  const ctx = await requireAdmin();
  const supabase = await supabaseServer();
  // Row-level security keeps any form someone has signed.
  const { data } = await supabase.from('form_templates').delete().eq('id', str(form, 'id')).eq('school_id', ctx.school.id).select('id');
  revalidatePath('/forms');
  if (data?.length) redirect('/forms');
}

/** Send a form to every enrolled child (or one classroom). Children who already have it are skipped. */
export async function assignForm(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireAdmin();
  const formId = str(form, 'form_id'), room = str(form, 'classroom_id'), due = str(form, 'due_on');
  if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) return { error: 'Choose a due date.' };
  const supabase = await supabaseServer();
  let q = supabase.from('children').select('id').eq('school_id', ctx.school.id).eq('status', 'enrolled');
  if (room) q = q.eq('classroom_id', room);
  const only = str(form, 'child_id');
  if (only) q = q.eq('id', only);
  const { data: kids } = await q;
  if (!kids?.length) return { error: 'No enrolled children to send it to.' };
  const { data, error } = await supabase.from('form_requests')
    .upsert(kids.map((k) => ({ school_id: ctx.school.id, form_id: formId, child_id: k.id, due_on: due || null })), { onConflict: 'form_id,child_id', ignoreDuplicates: true })
    .select('id');
  if (error) return fail(error);
  revalidatePath(`/forms/${formId}`); revalidatePath('/forms');
  const n = data?.length ?? 0;
  return { ok: true, message: n ? `Sent to ${n} famil${n > 1 ? 'ies' : 'y'}. They’ll see it on their home page.` : 'Every child chosen already has this form.' };
}

export async function unassign(form: FormData) {
  const ctx = await requireAdmin();
  const supabase = await supabaseServer();
  await supabase.from('form_requests').delete().eq('id', str(form, 'id')).eq('school_id', ctx.school.id);
  revalidatePath(`/forms/${str(form, 'form_id')}`);
}

/** A reminder in each family's message thread for every unsigned request of this form. */
export async function remindFamilies(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireStaff();
  const formId = str(form, 'form_id');
  if (!(await allow(`form-remind:${ctx.userId}`, [20, 60 * 60]))) return { error: TOO_MANY };
  const supabase = await supabaseServer();
  const [{ data: tpl }, { data: reqs, error }] = await Promise.all([
    supabase.from('form_templates').select('title').eq('id', formId).single(),
    supabase.from('form_requests').select('id, child_id, due_on, form_responses(id)').eq('form_id', formId).eq('school_id', ctx.school.id),
  ]);
  if (error || !tpl) return fail(error ?? { message: 'Form not found.' });
  const only = str(form, 'request_id');
  const open = (reqs ?? []).filter((r: any) => !(Array.isArray(r.form_responses) ? r.form_responses.length : r.form_responses) && (!only || r.id === only));
  if (!open.length) return { message: 'Everyone has signed it.' };
  const { error: e2 } = await supabase.from('messages').insert(open.map((r) => ({
    school_id: ctx.school.id, child_id: r.child_id, sender_id: ctx.userId,
    body: `Reminder: please complete the “${tpl.title}” form${r.due_on ? ` by ${formatDate(r.due_on)}` : ''}. You’ll find it under Forms in KidHub. Thank you!`,
  })));
  if (e2) return { error: e2.message };
  revalidatePath('/messages');
  return { ok: true, message: `Sent ${open.length} reminder${open.length > 1 ? 's' : ''} in the families’ message threads.` };
}

// ───────────────────────── Health records (staff) ─────────────────────────

export async function setRequiredHealth(form: FormData) {
  const ctx = await requireAdmin();
  const supabase = await supabaseServer();
  const kinds = form.getAll('required').map(String).filter((k) => ['immunization', 'physical', 'allergy_plan', 'medication'].includes(k));
  await supabase.from('schools').update({ required_health: kinds }).eq('id', ctx.school.id);
  revalidatePath('/health'); revalidatePath('/dashboard');
}

