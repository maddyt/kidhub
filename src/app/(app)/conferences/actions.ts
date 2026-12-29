'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireStaff, requireFamily } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { isMissingSchema } from '@/lib/montessori/data.ts';
import { REPORTS_NOTE } from '@/lib/montessori/reports.ts';
import { localToUtc } from '@/lib/domain/time.ts';
import type { ActionResult } from '@/components/ActionForm.tsx';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
function refresh(id?: string) {
  revalidatePath('/conferences');
  if (id) revalidatePath(`/conferences/${id}`);
  revalidatePath('/family/conferences');
}
/** Database errors from the booking functions are written for families; anything else is shown generically. */
function friendly(e: { message: string; code?: string }): string {
  if (isMissingSchema(e)) return 'Conference booking isn’t switched on at your school yet.';
  return /taken|already have|not available/i.test(e.message) ? e.message : 'That didn’t work. Please refresh and try again.';
}

// ───────────── Staff (PRD F8.1, F8.3) ─────────────

/** Create a run of back-to-back slots on one day, e.g. 3:00, 3:20, 3:40 … */
export async function createSlots(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireStaff();
  const day = str(form, 'day'), start = str(form, 'start'), count = Number(str(form, 'count')), minutes = Number(str(form, 'minutes')), gap = Number(str(form, 'gap') || '0');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}:\d{2}$/.test(start)) return { error: 'Choose a day and a start time.' };
  if (!Number.isInteger(count) || count < 1 || count > 30) return { error: 'Make between 1 and 30 slots at a time.' };
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 120) return { error: 'Each conference is 5 to 120 minutes.' };
  if (!Number.isInteger(gap) || gap < 0 || gap > 60) return { error: 'The break between conferences is 0 to 60 minutes.' };
  const first = localToUtc(day, start, ctx.school.timezone);
  if (first.getTime() < Date.now()) return { error: 'That time has already passed.' };
  const guide = str(form, 'guide_id') || ctx.userId;
  const rows = Array.from({ length: count }, (_, i) => ({
    school_id: ctx.school.id, classroom_id: str(form, 'classroom_id') || null, guide_id: guide,
    starts_at: new Date(first.getTime() + i * (minutes + gap) * 60000).toISOString(), minutes, location: str(form, 'location').slice(0, 300) || null,
  }));
  const supabase = await supabaseServer();
  const { error } = await supabase.from('conference_slots').insert(rows);
  if (error) return { error: isMissingSchema(error) ? REPORTS_NOTE : error.message };
  refresh();
  return { ok: true, message: `Added ${count} time${count === 1 ? '' : 's'}. Families can book them now.` };
}

export async function deleteSlot(form: FormData) {
  await requireStaff();
  const supabase = await supabaseServer();
  // Only open slots; a booked one must be cancelled by the family or released first.
  await supabase.from('conference_slots').delete().eq('id', str(form, 'id')).is('child_id', null);
  refresh();
}

/** Staff release a booking (e.g. the family called to cancel). */
export async function releaseSlot(form: FormData) {
  await requireStaff();
  const id = str(form, 'id');
  const supabase = await supabaseServer();
  await supabase.from('conference_slots').update({ child_id: null, booked_by: null, booked_at: null, family_questions: null }).eq('id', id);
  refresh(id);
  redirect('/conferences');
}

export async function saveNotes(_: ActionResult, form: FormData): Promise<ActionResult> {
  await requireStaff();
  const id = str(form, 'id');
  const supabase = await supabaseServer();
  const { error } = await supabase.from('conference_notes').upsert({ slot_id: id, notes: str(form, 'notes').slice(0, 10000), updated_at: new Date().toISOString() });
  if (error) return { error: error.message };
  refresh(id);
  return { ok: true, message: 'Private notes saved.' };
}

export async function saveSummary(_: ActionResult, form: FormData): Promise<ActionResult> {
  await requireStaff();
  const id = str(form, 'id');
  const shared = form.get('shared') === 'on';
  const supabase = await supabaseServer();
  const { error } = await supabase.from('conference_summaries').upsert({
    slot_id: id, summary: str(form, 'summary').slice(0, 5000), next_steps: str(form, 'next_steps').slice(0, 3000), shared, updated_at: new Date().toISOString(),
  });
  if (error) return { error: error.message };
  refresh(id);
  return { ok: true, message: shared ? 'Saved and shared with the family.' : 'Saved. Not shared with the family yet.' };
}

// ───────────── Families (PRD F8.2) ─────────────

export async function bookSlot(_: ActionResult, form: FormData): Promise<ActionResult> {
  await requireFamily();
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc('book_conference', { p_slot: str(form, 'slot_id'), p_child: str(form, 'child_id'), p_questions: str(form, 'questions') || null });
  if (error) return { error: friendly(error) };
  refresh();
  return { ok: true, message: 'Booked. The teacher will see your questions before you meet.' };
}

export async function updateQuestions(_: ActionResult, form: FormData): Promise<ActionResult> {
  await requireFamily();
  const supabase = await supabaseServer();
  const { error } = await supabase.rpc('set_conference_questions', { p_slot: str(form, 'slot_id'), p_questions: str(form, 'questions') });
  if (error) return { error: friendly(error) };
  refresh();
  return { ok: true, message: 'Saved. The teacher will see your questions.' };
}

export async function cancelBooking(form: FormData) {
  await requireFamily();
  const supabase = await supabaseServer();
  await supabase.rpc('cancel_conference', { p_slot: str(form, 'slot_id') });
  refresh();
}
