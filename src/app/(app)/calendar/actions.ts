'use server';
import { revalidatePath } from 'next/cache';
import { requireAdmin, requireUser } from '@/lib/context.ts';
import { supabaseServer } from '@/lib/supabase/server.ts';
import { isMissingSchema } from '@/lib/montessori/data.ts';
import { REPORTS_NOTE } from '@/lib/montessori/reports.ts';
import { isEventKind } from '@/lib/domain/calendar.ts';
import type { ActionResult } from '@/components/ActionForm.tsx';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const isTime = (v: string) => /^\d{2}:\d{2}$/.test(v);
function refresh() { revalidatePath('/calendar'); revalidatePath('/family/calendar'); }

/** Add an event, closure, conference period or deadline (PRD F10.1). Owners and directors only. */
export async function addEvent(_: ActionResult, form: FormData): Promise<ActionResult> {
  const ctx = await requireAdmin();
  const title = str(form, 'title').slice(0, 120), kind = str(form, 'kind');
  const starts = str(form, 'starts_on'), ends = str(form, 'ends_on') || starts;
  const st = str(form, 'start_time'), et = str(form, 'end_time');
  if (!title) return { error: 'Give the event a title.' };
  if (!isEventKind(kind)) return { error: 'Choose a kind.' };
  if (!isDay(starts) || !isDay(ends) || ends < starts) return { error: 'Check the dates: the end can’t be before the start.' };
  if ((st && !isTime(st)) || (et && !isTime(et)) || (et && !st)) return { error: 'Check the times.' };
  if (st && et && starts === ends && et <= st) return { error: 'The end time must be after the start time.' };
  const supabase = await supabaseServer();
  const { error } = await supabase.from('calendar_events').insert({
    school_id: ctx.school.id, classroom_id: str(form, 'classroom_id') || null, kind, title, starts_on: starts, ends_on: ends,
    start_time: st || null, end_time: et || null, notes: str(form, 'notes').slice(0, 2000) || null,
  });
  if (error) return { error: isMissingSchema(error) ? REPORTS_NOTE : error.message };
  refresh();
  return { ok: true, message: 'Added. Families see it in the app and in their subscribed calendars.' };
}

export async function deleteEvent(form: FormData) {
  await requireAdmin();
  const supabase = await supabaseServer();
  await supabase.from('calendar_events').delete().eq('id', str(form, 'id'));
  refresh();
}

/** Create, or replace, this person's private calendar-feed link. Replacing stops the old link working. */
export async function resetFeedLink(form: FormData) {
  const ctx = await requireUser();
  const supabase = await supabaseServer();
  await supabase.from('calendar_tokens').delete().eq('profile_id', ctx.userId);
  await supabase.from('calendar_tokens').insert({ profile_id: ctx.userId });
  revalidatePath(String(form.get('back') ?? '/calendar') === '/family/calendar' ? '/family/calendar' : '/calendar');
}
