'use server';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { isMissingSchema } from '@/lib/montessori/data.ts';
import { OPS_NOTE } from '@/lib/ops/common.ts';
import { isStage, rankBetween, waitlistOrder } from '@/lib/ops/admissions.ts';
import { localToUtc } from '@/lib/domain/time.ts';
import { appOrigin } from '@/lib/origin.ts';
import type { ActionResult } from '@/components/ActionForm.tsx';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const fail = (e: { message: string; code?: string }) => ({ error: isMissingSchema(e) ? OPS_NOTE : e.message });
const done = (id?: string) => { revalidatePath('/admissions'); if (id) revalidatePath(`/admissions/${id}`); };

export async function saveAdmissionsSettings(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireAdmin();
  const supabase = await supabaseServer();
  const { error } = await supabase.from('schools').update({
    admissions_open: form.get('open') === 'on', admissions_intro: str(form, 'intro').slice(0, 2000) || null,
  }).eq('id', ctx.school.id);
  if (error) return fail(error);
  done();
  return { ok: true, message: 'Saved.' };
}

/** Add an inquiry by hand (a phone call or a walk-in). */
export async function addApplicant(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireAdmin();
  const supabase = await supabaseServer();
  const row = {
    school_id: ctx.school.id, child_first: str(form, 'child_first').slice(0, 60), child_last: str(form, 'child_last').slice(0, 60),
    parent_name: str(form, 'parent_name').slice(0, 120), email: str(form, 'email').slice(0, 200), phone: str(form, 'phone').slice(0, 40) || null,
    birth_date: /^\d{4}-\d{2}-\d{2}$/.test(str(form, 'birth_date')) ? str(form, 'birth_date') : null,
    desired_start: /^\d{4}-\d{2}-\d{2}$/.test(str(form, 'desired_start')) ? str(form, 'desired_start') : null,
  };
  if (!row.child_first || !row.child_last || !row.parent_name || !row.email.includes('@')) return { error: 'Fill in both names and an email address.' };
  const { error } = await supabase.from('applicants').insert(row);
  if (error) return fail(error);
  done();
  return { ok: true, message: 'Added.' };
}

export async function setStage(form: FormData) {
  await requireAdmin();
  const id = str(form, 'id'), stage = str(form, 'stage');
  if (!isStage(stage) || stage === 'enrolled') return;
  const supabase = await supabaseServer();
  const patch: Record<string, unknown> = { stage, updated_at: new Date().toISOString() };
  if (stage === 'waitlist') {
    // Join the end of the waitlist.
    const { data: a } = await supabase.from('applicants').select('school_id, waitlist_rank').eq('id', id).single();
    if (a && a.waitlist_rank === null) {
      const { data: last } = await supabase.from('applicants').select('waitlist_rank').eq('school_id', a.school_id).eq('stage', 'waitlist')
        .not('waitlist_rank', 'is', null).order('waitlist_rank', { ascending: false }).limit(1);
      patch.waitlist_rank = rankBetween(last?.[0]?.waitlist_rank ?? null, null);
    }
  }
  await supabase.from('applicants').update(patch).eq('id', id);
  done(id);
}

/** Move one applicant up or down the waitlist. */
export async function moveOnWaitlist(form: FormData) {
  const ctx = await requireAdmin();
  const id = str(form, 'id'), dir = str(form, 'dir') === 'up' ? -1 : 1;
  const supabase = await supabaseServer();
  const { data } = await supabase.from('applicants').select('id, waitlist_rank, created_at').eq('school_id', ctx.school.id).eq('stage', 'waitlist');
  const list = waitlistOrder(data ?? []);
  const i = list.findIndex((r) => r.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  // Renumber 1000, 2000, … and write only the rows whose rank changed.
  for (const [k, r] of list.entries()) if (r.waitlist_rank !== (k + 1) * 1000) await supabase.from('applicants').update({ waitlist_rank: (k + 1) * 1000 }).eq('id', r.id);
  done();
}

export async function addNote(_: ActionResult, form: FormData): Promise<ActionResult> {
  await requireAdmin();
  const id = str(form, 'applicant_id'), body = str(form, 'body').slice(0, 4000);
  if (!body) return { error: 'Write a note.' };
  const supabase = await supabaseServer();
  const { error } = await supabase.from('applicant_notes').insert({ applicant_id: id, body });
  if (error) return fail(error);
  done(id);
  return { ok: true };
}

export async function addTourSlots(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireAdmin();
  const day = str(form, 'day'), times = str(form, 'times').split(/[\s,]+/).filter(Boolean);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !times.length || times.some((t) => !/^\d{1,2}:\d{2}$/.test(t))) return { error: 'Choose a day and times like 9:30, 10:30.' };
  const minutes = Math.min(180, Math.max(10, Number(str(form, 'minutes')) || 30)), capacity = Math.min(30, Math.max(1, Number(str(form, 'capacity')) || 3));
  const rows = times.slice(0, 12).map((t) => ({ school_id: ctx.school.id, starts_at: localToUtc(day, t.padStart(5, '0'), ctx.school.timezone).toISOString(), minutes, capacity }));
  if (rows.some((r) => new Date(r.starts_at) <= new Date())) return { error: 'Tour times must be in the future.' };
  const supabase = await supabaseServer();
  const { error } = await supabase.from('tour_slots').insert(rows);
  if (error) return fail(error);
  done();
  return { ok: true, message: `Added ${rows.length} tour time${rows.length > 1 ? 's' : ''}.` };
}

export async function deleteTourSlot(form: FormData) {
  await requireAdmin();
  const supabase = await supabaseServer();
  await supabase.from('tour_slots').delete().eq('id', str(form, 'id'));
  done();
}

/** Enrol: creates the child and a guardian invitation for the parent (PRD F18.4). */
export async function enrollApplicant(_: ActionResult, form: FormData): Promise<ActionResult> {
  await requireAdmin();
  const id = str(form, 'applicant_id');
  const supabase = await supabaseServer();
  const { data, error } = await supabase.rpc('enroll_applicant', {
    p_applicant: id, p_classroom: str(form, 'classroom_id') || null, p_start: /^\d{4}-\d{2}-\d{2}$/.test(str(form, 'start')) ? str(form, 'start') : null,
  });
  if (error) return fail(error);
  const row = (data ?? [])[0] as { child_id: string; invite_token: string } | undefined;
  done(id); revalidatePath('/children');
  return { ok: true, message: 'Enrolled. Send this link to the family so they can join:', secret: row ? `${await appOrigin()}/join/${row.invite_token}` : undefined };
}
