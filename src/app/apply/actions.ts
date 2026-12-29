'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { supabaseAnon } from '@/lib/supabase/anon.ts';
import { allow, clientIp, TOO_MANY } from '@/lib/security/rate-limit.ts';
import type { ActionResult } from '@/components/ActionForm.tsx';

const str = (f: FormData, k: string, max: number) => String(f.get(k) ?? '').trim().slice(0, max);
const date = (f: FormData, k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(str(f, k, 10)) ? str(f, k, 10) : null);
const isToken = (t: string) => /^[0-9a-f]{64}$/.test(t);

/** A family's inquiry from the public admissions page (PRD F18.1). Anyone can send one, so it is rate-limited by IP. */
export async function submitInquiry(_: ActionResult, form: FormData): Promise<ActionResult> {
  const school = str(form, 'school_id', 36);
  if (str(form, 'website', 200)) return { ok: true, message: 'Thank you!' }; // honeypot: bots fill every field
  const ip = await clientIp();
  if (!(await allow(`inquiry:${ip}`, [5, 60 * 60])) || !(await allow(`inquiry-school:${school}`, [100, 24 * 60 * 60]))) return { error: TOO_MANY };
  const email = str(form, 'email', 200);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Enter a valid email address.' };
  const childFirst = str(form, 'child_first', 60), childLast = str(form, 'child_last', 60), parent = str(form, 'parent_name', 120);
  if (!childFirst || !childLast || !parent) return { error: 'Fill in your name and your child’s name.' };
  const { data, error } = await supabaseAnon().rpc('submit_inquiry', {
    p_school: school, p_child_first: childFirst, p_child_last: childLast, p_birth_date: date(form, 'birth_date'),
    p_desired_start: date(form, 'desired_start'), p_program: str(form, 'program', 60) || null, p_parent_name: parent,
    p_email: email, p_phone: str(form, 'phone', 40) || null, p_message: str(form, 'message', 2000) || null,
  });
  if (error || !data) return { error: error?.message.startsWith('Please') ? error.message : 'This school isn’t taking inquiries online right now.' };
  redirect(`/apply/status/${data}`);
}

export async function bookTour(_: ActionResult, form: FormData): Promise<ActionResult> {
  const token = str(form, 'token', 64), slot = str(form, 'slot_id', 36);
  if (!isToken(token)) return { error: 'This link isn’t valid.' };
  if (!(await allow(`tour:${await clientIp()}`, [20, 60 * 60]))) return { error: TOO_MANY };
  const { error } = await supabaseAnon().rpc('book_tour', { p_token: token, p_slot: slot });
  if (error) return { error: error.message.startsWith('That tour') ? error.message : 'Could not book that time.' };
  revalidatePath(`/apply/status/${token}`);
  return { ok: true, message: 'Booked! See you then.' };
}

export async function cancelTour(form: FormData) {
  const token = str(form, 'token', 64);
  if (!isToken(token) || !(await allow(`tour:${await clientIp()}`, [20, 60 * 60]))) return;
  await supabaseAnon().rpc('cancel_tour', { p_token: token });
  revalidatePath(`/apply/status/${token}`);
}
