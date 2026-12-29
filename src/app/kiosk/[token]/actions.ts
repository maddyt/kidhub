'use server';
import { createHash } from 'node:crypto';
import { supabaseAnon } from '@/lib/supabase/anon.ts';
import { isKioskToken, isPin, healthOk } from '@/lib/ops/kiosk.ts';
import { allow, clientIp, TOO_MANY } from '@/lib/security/rate-limit.ts';

export interface KioskChild { child_id: string; first_name: string; last_name: string; classroom: string | null; state: 'out' | 'in' | 'done'; guardian_name: string }
export type LookupResult = { ok: true; children: KioskChild[] } | { ok: false; error: string };

const tokenKey = (t: string) => createHash('sha256').update(t).digest('hex').slice(0, 16);

/** The children a family member's PIN covers. The database counts wrong PINs and locks the kiosk after 10. */
export async function kioskLookup(token: string, pin: string): Promise<LookupResult> {
  if (!isKioskToken(token)) return { ok: false, error: 'This kiosk link is not valid.' };
  if (!isPin(pin)) return { ok: false, error: 'Enter your 6-digit PIN.' };
  if (!(await allow(`kiosk:${tokenKey(token)}:${await clientIp()}`, [60, 10 * 60]))) return { ok: false, error: TOO_MANY };
  const { data, error } = await supabaseAnon().rpc('kiosk_children', { p_token: token, p_pin: pin });
  if (error) return { ok: false, error: 'Check-in isn’t available right now. Please see a staff member.' };
  if (!data?.length) return { ok: false, error: 'That PIN wasn’t recognised. Try again, or see a staff member.' };
  return { ok: true, children: data as KioskChild[] };
}

/** Check one child in or out. Health answers must all be "no" to check in. */
export async function kioskAct(token: string, pin: string, childId: string, action: 'in' | 'out', questions: string[], answers: (string | null)[]): Promise<{ ok: boolean; message: string }> {
  if (!isKioskToken(token) || !isPin(pin) || !/^[0-9a-f-]{36}$/i.test(childId) || (action !== 'in' && action !== 'out')) return { ok: false, message: 'Please start again.' };
  if (!(await allow(`kiosk:${tokenKey(token)}:${await clientIp()}`, [60, 10 * 60]))) return { ok: false, message: TOO_MANY };
  const ok = action === 'in' ? healthOk(questions, answers) : true;
  if (ok === null) return { ok: false, message: 'Please answer each question.' };
  const { data, error } = await supabaseAnon().rpc('kiosk_check', { p_token: token, p_pin: pin, p_child: childId, p_action: action, p_health_ok: ok });
  if (error) return { ok: false, message: error.message === 'not allowed' ? 'Please see a staff member.' : error.message };
  if (!data) return { ok: false, message: 'That PIN wasn’t recognised. Please start again.' };
  return { ok: true, message: String(data) };
}
