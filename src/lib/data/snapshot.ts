import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Snapshot } from '../domain/alerts.ts';
import { dayIn, dayBounds, addDays } from '../domain/time.ts';
import type { School } from '../context.ts';
import { resolveSettings } from '../domain/montessori.ts';
import { healthSummary } from '../domain/forms.ts';

/** Load everything the alert rules need for `schools`, as the current user (RLS applies). */
export async function loadSnapshot(supabase: SupabaseClient, schools: School[], now = new Date()): Promise<Snapshot> {
  const ids = schools.map((s) => s.id);
  if (!ids.length) {
    return { now, schools: [], classrooms: [], children: [], openAttendance: [], activitiesToday: [], openShifts: [],
      openInvoices: [], certifications: [], pendingPhotos: [], pendingVideoApprovals: [] };
  }
  // Earliest start of "today" across the schools' timezones, so one query covers them all.
  const since = schools.map((s) => dayBounds(dayIn(s.timezone, now), s.timezone).start).sort((a, b) => +a - +b)[0];

  const [classrooms, children, attendance, activities, shifts, invoices, certs, photos, guardians] = await Promise.all([
    supabase.from('classrooms').select('id, school_id, name, ratio, diaper_interval_min, bottle_interval_min').in('school_id', ids),
    supabase.from('children').select('id, school_id, classroom_id, first_name, last_name').in('school_id', ids).eq('status', 'enrolled'),
    supabase.from('attendance').select('child_id, school_id, day, check_in_at').in('school_id', ids).is('check_out_at', null)
      .gte('day', addDays(dayIn('UTC', now), -7)),
    supabase.from('activities').select('child_id, type, occurred_at').in('school_id', ids).gte('occurred_at', since.toISOString())
      .in('type', ['diaper', 'potty', 'bottle']),
    supabase.from('shifts').select('profile_id, school_id, classroom_id').in('school_id', ids).is('clock_out_at', null),
    supabase.from('invoices').select('id, school_id, child_id, amount_cents, due_on').in('school_id', ids).eq('status', 'open'),
    supabase.from('certifications').select('id, school_id, name, expires_on, profile:profiles(full_name)').in('school_id', ids),
    supabase.from('activities').select('school_id').in('school_id', ids).eq('approved', false),
    supabase.from('guardians').select('child_id, video_approved, profile:profiles(full_name), child:children!inner(school_id)')
      .eq('video_approved', false).in('child.school_id', ids),
  ]);

  const [lessons, ops] = await Promise.all([loadLessonCoverage(supabase, schools, now), loadOperations(supabase, schools, now)]);
  // Observation photos waiting for approval count with the others (none before 0004_montessori.sql).
  const obsPending = await supabase.from('observations').select('school_id').in('school_id', ids).eq('approved', false);

  const photoCounts = new Map<string, number>();
  for (const p of [...(photos.data ?? []), ...(obsPending.error ? [] : obsPending.data ?? [])]) photoCounts.set(p.school_id, (photoCounts.get(p.school_id) ?? 0) + 1);
  const one = <T,>(x: T | T[] | null | undefined): T | undefined => (Array.isArray(x) ? x[0] : x ?? undefined);

  return {
    now,
    schools: schools.map((s) => ({ id: s.id, name: s.name, timezone: s.timezone, closes_at: s.closes_at })),
    classrooms: classrooms.data ?? [],
    children: children.data ?? [],
    openAttendance: attendance.data ?? [],
    activitiesToday: activities.data ?? [],
    openShifts: shifts.data ?? [],
    openInvoices: invoices.data ?? [],
    certifications: (certs.data ?? []).map((c: any) => ({
      id: c.id, school_id: c.school_id, name: c.name, expires_on: c.expires_on, staff_name: one<any>(c.profile)?.full_name || 'Staff member',
    })),
    pendingPhotos: [...photoCounts].map(([school_id, count]) => ({ school_id, count })),
    pendingVideoApprovals: (guardians.data ?? []).map((g: any) => ({
      school_id: one<any>(g.child)?.school_id, child_id: g.child_id, guardian_name: one<any>(g.profile)?.full_name || 'A family member',
    })),
    ...(lessons ? { lessons } : {}),
    ...(ops && children.data ? { health: healthSummary(children.data, ops.records, ops.required, ops.today), overdueForms: ops.overdueForms } : {}),
  };
}

/** Health records and overdue forms for the alert rules. Undefined before 0007_operations.sql is run. */
async function loadOperations(supabase: SupabaseClient, schools: School[], now: Date) {
  const ids = schools.map((s) => s.id);
  const today = dayIn(schools[0]?.timezone ?? 'UTC', now);
  const [req, recs, reqs] = await Promise.all([
    supabase.from('schools').select('id, required_health').in('id', ids),
    supabase.from('health_records').select('child_id, kind, expires_on').in('school_id', ids).limit(20000),
    supabase.from('form_requests').select('school_id, due_on, form_responses(id)').in('school_id', ids).lt('due_on', today).limit(5000),
  ]);
  if (req.error || recs.error) return undefined;
  const overdue = new Map<string, number>();
  for (const r of (reqs.data ?? []) as any[]) {
    const signed = Array.isArray(r.form_responses) ? r.form_responses.length > 0 : !!r.form_responses;
    if (!signed) overdue.set(r.school_id, (overdue.get(r.school_id) ?? 0) + 1);
  }
  return {
    today,
    required: new Map((req.data ?? []).map((s: any) => [s.id as string, (s.required_health ?? []) as string[]])),
    records: recs.data ?? [],
    overdueForms: [...overdue].map(([school_id, count]) => ({ school_id, count })),
  };
}

/** Days of lesson history the coverage check looks back over, and how recent a record must be to count as "in use". */
const LOOKBACK_DAYS = 90, IN_USE_DAYS = 14;

/** Presentation dates for Montessori schools. Undefined when there are none, or before 0004_montessori.sql is run. */
async function loadLessonCoverage(supabase: SupabaseClient, schools: School[], now: Date): Promise<Snapshot['lessons']> {
  const m = schools.map((s) => ({ s, cfg: resolveSettings(s.program_type, s.montessori) })).filter((x) => x.cfg.enabled);
  if (!m.length) return undefined;
  const since = addDays(dayIn('UTC', now), -LOOKBACK_DAYS), recent = addDays(dayIn('UTC', now), -IN_USE_DAYS);
  const { data, error } = await supabase.from('lesson_records').select('child_id, school_id, status, recorded_on')
    .in('school_id', m.map((x) => x.s.id)).gte('recorded_on', since).limit(20000);
  if (error) return undefined;
  const last = new Map<string, string>(), inUse = new Set<string>(), recentKids = new Set<string>();
  for (const r of data ?? []) {
    if (r.recorded_on >= recent) { inUse.add(r.school_id); recentKids.add(r.child_id); }
    if ((r.status === 'presented' || r.status === 'represent') && (last.get(r.child_id) ?? '') < r.recorded_on) last.set(r.child_id, r.recorded_on);
  }
  return {
    schools: m.map((x) => ({ id: x.s.id, coverageDays: x.cfg.coverageDays, inUse: inUse.has(x.s.id) })),
    lastPresented: [...last].map(([child_id, day]) => ({ child_id, day })),
    recentlyRecorded: [...recentKids],
  };
}
